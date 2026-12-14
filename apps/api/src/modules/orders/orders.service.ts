import {
  calculateOrderTotals,
  type OrderItemCustomizationSnapshotDto,
} from '../../../../../packages/shared/src/index.ts';
import { getSocketServer, getTenantRoom } from '../../socket/index.ts';
import { AppError } from '../../utils/api-response.ts';
import { AuditService } from '../audit/audit.service.ts';
import type { AuthenticatedMembershipDto, DbUserRecord } from '../auth/auth.types.ts';
import { OrdersRepository } from './orders.repository.ts';
import type {
  CreateOrderInput,
  CreateOrderResultDto,
  OrderDto,
  PersistedOrderItemInput,
  TableSessionOrdersDto,
} from './orders.types.ts';

export class OrdersService {
  private readonly repository: OrdersRepository;
  private readonly auditService: AuditService;

  constructor(repository = new OrdersRepository(), auditService = new AuditService()) {
    this.repository = repository;
    this.auditService = auditService;
  }

  async createOrder(
    idempotencyKey: string,
    input: CreateOrderInput,
    actorUserId: string | null
  ): Promise<CreateOrderResultDto> {
    const cleanKey = idempotencyKey.trim();
    if (cleanKey.length < 4 || cleanKey.length > 128) {
      throw new AppError(
        400,
        'IDEMPOTENCY_KEY_REQUIRED',
        'A valid Idempotency-Key header (4-128 characters) is required'
      );
    }

    const restaurant = await this.repository.findActiveRestaurantBySlug(input.restaurantSlug);
    if (!restaurant) {
      throw new AppError(
        404,
        'RESTAURANT_NOT_FOUND',
        `Restaurant '${input.restaurantSlug}' not found`
      );
    }

    const table = await this.repository.findActiveTableByQrToken(restaurant.id, input.tableToken);
    if (!table) {
      throw new AppError(
        404,
        'INVALID_TABLE_TOKEN',
        'Invalid, inactive, or revoked table QR code'
      );
    }

    const existingOrder = await this.repository.findOrderByIdempotencyKey(restaurant.id, cleanKey);
    if (existingOrder) {
      return {
        order: existingOrder.order,
        sessionToken: existingOrder.tableSessionToken ?? input.sessionToken ?? '',
        idempotentReplay: true,
      };
    }

    const session = await this.repository.findSessionForTableOrder(
      restaurant.id,
      table.id,
      input.sessionToken,
      input.guestCount ?? Math.min(2, table.capacity)
    );

    const uniqueItemIds = Array.from(new Set(input.items.map((item) => item.menuItemId)));
    const dbItems = await this.repository.findMenuItemsForTenant(restaurant.id, uniqueItemIds);
    const dbItemMap = new Map(dbItems.map((item) => [item.id, item]));

    const persistedItems: PersistedOrderItemInput[] = [];
    let subtotalPaise = 0;

    for (const line of input.items) {
      const dbItem = dbItemMap.get(line.menuItemId);
      if (!dbItem || dbItem.isArchived || !dbItem.categoryIsActive) {
        throw new AppError(
          404,
          'MENU_ITEM_NOT_FOUND',
          'One or more selected menu items do not exist for this restaurant'
        );
      }

      if (!dbItem.isAvailable) {
        throw new AppError(
          409,
          'MENU_ITEM_UNAVAILABLE',
          `${dbItem.name} is currently sold out. Please remove it from your cart.`
        );
      }

      const selectedByGroup = new Map<string, string[]>();
      for (const selection of line.selectedCustomizations) {
        selectedByGroup.set(selection.groupName, Array.from(new Set(selection.optionIds)));
      }

      const snapshots: OrderItemCustomizationSnapshotDto[] = [];
      let customizationDeltaPaise = 0;

      for (const group of dbItem.customizations) {
        const chosenIds = selectedByGroup.get(group.name) ?? [];
        if (group.required && chosenIds.length === 0) {
          throw new AppError(
            400,
            'REQUIRED_CUSTOMIZATION_MISSING',
            `Please select an option for '${group.name}' on ${dbItem.name}`
          );
        }
        if (chosenIds.length > group.maxSelect) {
          throw new AppError(
            400,
            'CUSTOMIZATION_LIMIT_EXCEEDED',
            `You may select at most ${group.maxSelect} option(s) for '${group.name}' on ${dbItem.name}`
          );
        }

        const optionMap = new Map(group.options.map((o) => [o.id, o]));
        for (const optId of chosenIds) {
          const matchedOption = optionMap.get(optId);
          if (!matchedOption) {
            throw new AppError(
              400,
              'INVALID_CUSTOMIZATION_OPTION',
              `Invalid customization option '${optId}' for ${dbItem.name}`
            );
          }
          customizationDeltaPaise += matchedOption.priceDeltaPaise;
          snapshots.push({
            groupName: group.name,
            optionLabel: matchedOption.label,
            priceDeltaPaise: matchedOption.priceDeltaPaise,
          });
        }
      }

      // Reject unknown customization groups supplied by client
      const validGroupNames = new Set(dbItem.customizations.map((g) => g.name));
      for (const groupName of selectedByGroup.keys()) {
        if (!validGroupNames.has(groupName)) {
          throw new AppError(
            400,
            'INVALID_CUSTOMIZATION_GROUP',
            `Unknown customization group '${groupName}' for ${dbItem.name}`
          );
        }
      }

      const unitPricePaise = dbItem.pricePaise + customizationDeltaPaise;
      const lineTotalPaise = unitPricePaise * line.quantity;
      subtotalPaise += lineTotalPaise;

      persistedItems.push({
        menuItemId: dbItem.id,
        itemNameSnapshot: dbItem.name,
        unitPricePaise,
        quantity: line.quantity,
        lineTotalPaise,
        customizationsSnapshot: snapshots,
        specialInstructions: line.specialInstructions?.trim() || null,
      });
    }

    const totals = calculateOrderTotals(
      subtotalPaise,
      restaurant.taxRateBps,
      restaurant.serviceChargeBps,
      input.tipPaise
    );

    const { order, idempotentReplay } = await this.repository.persistOrderAtomically({
      restaurantId: restaurant.id,
      tableId: table.id,
      tableSessionId: session.id,
      customerUserId: actorUserId,
      idempotencyKey: cleanKey,
      subtotalPaise: totals.subtotalPaise,
      taxPaise: totals.taxPaise,
      serviceChargePaise: totals.serviceChargePaise,
      tipPaise: totals.tipPaise,
      totalPaise: totals.totalPaise,
      specialInstructions: input.specialInstructions?.trim() || null,
      items: persistedItems,
    });

    if (!idempotentReplay) {
      await this.auditService.recordSafe({
        restaurantId: restaurant.id,
        actorUserId,
        action: 'ORDER_CREATED',
        entityType: 'ORDER',
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          tableNumber: table.tableNumber,
          totalPaise: order.totalPaise,
        },
      });

      const io = getSocketServer();
      if (io) {
        io.to(getTenantRoom(restaurant.id, 'manager'))
          .to(getTenantRoom(restaurant.id, 'kitchen'))
          .to(getTenantRoom(restaurant.id, 'table', session.id))
          .emit('order:created', order);
      }
    }

    return {
      order,
      sessionToken: session.sessionToken,
      idempotentReplay,
    };
  }

  async getOrderForViewer(
    orderId: string,
    viewer: {
      sessionToken?: string;
      authUser?: DbUserRecord;
      memberships?: AuthenticatedMembershipDto[];
    }
  ): Promise<OrderDto> {
    const found = await this.repository.findOrderById(orderId);
    if (!found) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    }

    const hasValidSessionToken =
      Boolean(viewer.sessionToken) &&
      Boolean(found.tableSessionToken) &&
      viewer.sessionToken === found.tableSessionToken;

    const isSuperAdmin = Boolean(viewer.authUser?.isPlatformSuperAdmin);
    const hasRestaurantMembership = Boolean(
      viewer.memberships?.some((m) => m.restaurantId === found.order.restaurantId && m.isActive)
    );

    if (!hasValidSessionToken && !isSuperAdmin && !hasRestaurantMembership) {
      throw new AppError(
        403,
        'ORDER_ACCESS_DENIED',
        'Valid table session token or staff authorization is required to track this order'
      );
    }

    return found.order;
  }

  async getOrdersBySessionToken(sessionToken: string): Promise<TableSessionOrdersDto> {
    const cleanToken = sessionToken.trim();
    if (cleanToken.length < 8 || cleanToken.length > 128) {
      throw new AppError(404, 'INVALID_SESSION_TOKEN', 'Table session not found');
    }

    const data = await this.repository.findSessionWithOrdersByToken(cleanToken);
    if (!data) {
      throw new AppError(404, 'INVALID_SESSION_TOKEN', 'Table session not found');
    }

    return data;
  }
}
