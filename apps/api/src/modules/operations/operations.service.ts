import {
  ORDER_TRANSITIONS,
  ORDER_TRANSITION_ROLE_MATRIX,
  type UserRole,
} from '../../../../../packages/shared/src/index.ts';
import { getSocketServer, getTenantRoom } from '../../socket/index.ts';
import { AppError } from '../../utils/api-response.ts';
import { AuditService } from '../audit/audit.service.ts';
import { OperationsRepository } from './operations.repository.ts';
import type {
  ActiveTableSessionDto,
  AssignOrderStaffInput,
  OperationalOrderDto,
  OperationalStaffMemberDto,
  OperationsOrdersQueryInput,
  ReportMenuItemUnavailableInput,
  UpdateOrderStatusInput,
} from './operations.types.ts';

export class OperationsService {
  private readonly repository: OperationsRepository;
  private readonly auditService: AuditService;

  constructor(repository = new OperationsRepository(), auditService = new AuditService()) {
    this.repository = repository;
    this.auditService = auditService;
  }

  async listOrders(
    restaurantId: string,
    actorUserId: string,
    actorRole: UserRole,
    query: OperationsOrdersQueryInput
  ): Promise<OperationalOrderDto[]> {
    const waiterScoped = actorRole === 'WAITER' || actorRole === 'DELIVERY';
    return this.repository.listTenantOrders(restaurantId, {
      scope: query.scope,
      ...(waiterScoped ? { assignedToUserId: actorUserId } : {}),
    });
  }

  async updateOrderStatus(
    restaurantId: string,
    actorUserId: string,
    actorRole: UserRole,
    orderId: string,
    input: UpdateOrderStatusInput
  ): Promise<OperationalOrderDto> {
    const order = await this.repository.findOrderInTenant(orderId, restaurantId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found for this restaurant');
    }

    const allowedNext = ORDER_TRANSITIONS[order.status] ?? [];
    if (!allowedNext.includes(input.status)) {
      throw new AppError(
        400,
        'INVALID_ORDER_TRANSITION',
        `Cannot transition order from ${order.status} to ${input.status}`
      );
    }

    const permittedRoles = ORDER_TRANSITION_ROLE_MATRIX[input.status] ?? [];
    if (!permittedRoles.includes(actorRole)) {
      throw new AppError(
        403,
        'FORBIDDEN',
        `Role ${actorRole} is not permitted to transition orders to ${input.status}`
      );
    }

    if (actorRole === 'WAITER' || actorRole === 'DELIVERY') {
      const isAssignedToActor = order.assignments.some(
        (a) => a.staffUserId === actorUserId && a.status === 'ACTIVE'
      );
      if (!isAssignedToActor) {
        throw new AppError(
          403,
          'ORDER_NOT_ASSIGNED',
          'You may only update orders currently assigned to you'
        );
      }
    }

    const updated = await this.repository.updateOrderStatusScoped(
      orderId,
      restaurantId,
      input.status,
      input.cancellationReason
    );
    if (!updated) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'ORDER_STATUS_UPDATED',
      entityType: 'ORDER',
      entityId: updated.id,
      metadata: {
        fromStatus: order.status,
        toStatus: updated.status,
        cancellationReason: input.cancellationReason ?? null,
      },
    });

    this.broadcastOrderEvent(restaurantId, updated, 'order:status-updated');
    return updated;
  }

  async assignOrder(
    restaurantId: string,
    actorUserId: string,
    orderId: string,
    input: AssignOrderStaffInput
  ): Promise<OperationalOrderDto> {
    const order = await this.repository.findOrderInTenant(orderId, restaurantId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found for this restaurant');
    }

    if (order.status === 'CANCELLED' || order.status === 'COMPLETED') {
      throw new AppError(
        409,
        'ORDER_NOT_ASSIGNABLE',
        `Cannot assign staff to a ${order.status} order`
      );
    }

    const staffMember = await this.repository.findOperationalMemberInTenant(
      restaurantId,
      input.staffUserId
    );
    if (!staffMember) {
      throw new AppError(
        404,
        'STAFF_NOT_FOUND',
        'Selected staff member does not have active access to this restaurant'
      );
    }

    const validAssignRoles: UserRole[] = [input.assignmentRole, 'MANAGER', 'ADMIN', 'OWNER'];
    if (!validAssignRoles.includes(staffMember.role)) {
      throw new AppError(
        400,
        'INVALID_STAFF_ROLE',
        `Member with role ${staffMember.role} cannot take a ${input.assignmentRole} assignment`
      );
    }

    const updated = await this.repository.assignOrderStaffAtomically({
      restaurantId,
      orderId,
      staffUserId: staffMember.userId,
      assignedByUserId: actorUserId,
      assignmentRole: input.assignmentRole,
      advanceToAssigned: order.status === 'READY',
      notes: input.notes,
    });
    if (!updated) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'ORDER_STAFF_ASSIGNED',
      entityType: 'ORDER',
      entityId: updated.id,
      metadata: {
        staffUserId: staffMember.userId,
        assignmentRole: input.assignmentRole,
      },
    });

    this.broadcastOrderEvent(restaurantId, updated, 'order:assigned');
    return updated;
  }

  async listStaff(restaurantId: string): Promise<OperationalStaffMemberDto[]> {
    return this.repository.listOperationalStaff(restaurantId);
  }

  async listActiveSessions(restaurantId: string): Promise<ActiveTableSessionDto[]> {
    return this.repository.listActiveTableSessions(restaurantId);
  }

  async closeSession(
    restaurantId: string,
    actorUserId: string,
    sessionId: string
  ): Promise<{ id: string; status: 'CLOSED' }> {
    const closed = await this.repository.closeTableSessionScoped(restaurantId, sessionId);
    if (!closed) {
      throw new AppError(404, 'TABLE_SESSION_NOT_FOUND', 'Active table session not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'TABLE_SESSION_CLOSED',
      entityType: 'TABLE_SESSION',
      entityId: closed.id,
    });

    const io = getSocketServer();
    if (io) {
      io.to(getTenantRoom(restaurantId, 'manager'))
        .to(getTenantRoom(restaurantId, 'table', closed.id))
        .emit('table:session-closed', { sessionId: closed.id });
    }

    return { id: closed.id, status: 'CLOSED' };
  }

  async reportMenuItemUnavailable(
    restaurantId: string,
    actorUserId: string,
    input: ReportMenuItemUnavailableInput
  ): Promise<{ id: string; name: string; isAvailable: boolean }> {
    const updated = await this.repository.markMenuItemUnavailableScoped(
      restaurantId,
      input.menuItemId
    );
    if (!updated) {
      throw new AppError(404, 'MENU_ITEM_NOT_FOUND', 'Menu item not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'MENU_ITEM_MARKED_UNAVAILABLE',
      entityType: 'MENU_ITEM',
      entityId: updated.id,
      metadata: { reason: input.reason ?? 'Reported sold out during service' },
    });

    const io = getSocketServer();
    if (io) {
      io.to(getTenantRoom(restaurantId, 'manager'))
        .to(getTenantRoom(restaurantId, 'kitchen'))
        .emit('menu:availability-changed', updated);
    }

    return updated;
  }

  private broadcastOrderEvent(
    restaurantId: string,
    order: OperationalOrderDto,
    eventName: 'order:status-updated' | 'order:assigned'
  ): void {
    const io = getSocketServer();
    if (!io) return;

    let emitter = io
      .to(getTenantRoom(restaurantId, 'manager'))
      .to(getTenantRoom(restaurantId, 'kitchen'));

    if (order.tableSessionId) {
      emitter = emitter.to(getTenantRoom(restaurantId, 'table', order.tableSessionId));
    }

    for (const assignment of order.assignments) {
      if (assignment.status === 'ACTIVE') {
        emitter = emitter.to(
          getTenantRoom(restaurantId, 'waiter', assignment.staffUserId)
        );
      }
    }

    emitter.emit(eventName, order);
  }
}
