import type {
  ConfirmTableBookingInput,
  CreateDiningTableInput,
  UpdateDiningTableInput,
} from '../../../../../packages/shared/src/index.ts';
import { getSocketServer, getTenantRoom } from '../../socket/index.ts';
import { AppError } from '../../utils/api-response.ts';
import { AuditService } from '../audit/audit.service.ts';
import { TablesRepository } from './tables.repository.ts';
import type { AdminDiningTableDto, QrTableSessionResolutionDto } from './tables.types.ts';

export class TablesService {
  private readonly repository: TablesRepository;
  private readonly auditService: AuditService;

  constructor(repository = new TablesRepository(), auditService = new AuditService()) {
    this.repository = repository;
    this.auditService = auditService;
  }

  async resolveQrTable(slug: string, tableToken: string): Promise<QrTableSessionResolutionDto> {
    const cleanToken = tableToken.trim();
    if (cleanToken.length < 8 || cleanToken.length > 128) {
      throw new AppError(404, 'INVALID_TABLE_TOKEN', 'This table QR code is invalid or expired');
    }

    const restaurant = await this.repository.findActiveRestaurantBySlug(slug);
    if (!restaurant) {
      throw new AppError(404, 'RESTAURANT_NOT_FOUND', `Restaurant '${slug}' not found`);
    }

    const table = await this.repository.findActiveTableByQrToken(restaurant.id, cleanToken);
    if (!table) {
      throw new AppError(
        404,
        'INVALID_TABLE_TOKEN',
        'This table QR code is invalid, inactive, or has been revoked'
      );
    }

    const session = await this.repository.findOrCreateActiveSession(
      restaurant.id,
      table.id,
      Math.min(2, table.capacity)
    );

    const activeOrders = await this.repository.listOrdersForSession(
      restaurant,
      { tableNumber: table.tableNumber, label: table.label },
      session.id
    );

    return {
      restaurant,
      table: {
        tableNumber: table.tableNumber,
        label: table.label,
        capacity: table.capacity,
      },
      session,
      activeOrders,
    };
  }

  async confirmQrTableBooking(
    slug: string,
    tableToken: string,
    input: ConfirmTableBookingInput
  ): Promise<QrTableSessionResolutionDto> {
    const cleanToken = tableToken.trim();
    if (cleanToken.length < 8 || cleanToken.length > 128) {
      throw new AppError(404, 'INVALID_TABLE_TOKEN', 'This table QR code is invalid or expired');
    }

    const restaurant = await this.repository.findActiveRestaurantBySlug(slug);
    if (!restaurant) {
      throw new AppError(404, 'RESTAURANT_NOT_FOUND', `Restaurant '${slug}' not found`);
    }

    const table = await this.repository.findActiveTableByQrToken(restaurant.id, cleanToken);
    if (!table) {
      throw new AppError(
        404,
        'INVALID_TABLE_TOKEN',
        'This table QR code is invalid, inactive, or has been revoked'
      );
    }

    if (input.guestCount > table.capacity) {
      throw new AppError(
        400,
        'CAPACITY_EXCEEDED',
        `Table ${table.tableNumber} seats up to ${table.capacity} guests.`
      );
    }

    const session = await this.repository.confirmTableBookingSession(
      restaurant.id,
      table.id,
      input.guestCount
    );

    const activeOrders = await this.repository.listOrdersForSession(
      restaurant,
      { tableNumber: table.tableNumber, label: table.label },
      session.id
    );

    await this.auditService.recordSafe({
      restaurantId: restaurant.id,
      actorUserId: null,
      action: 'TABLE_BOOKING_CONFIRMED',
      entityType: 'TABLE_SESSION',
      entityId: session.id,
      metadata: {
        tableNumber: table.tableNumber,
        guestCount: session.guestCount,
        guestName: input.guestName?.trim() || null,
      },
    });

    const io = getSocketServer();
    if (io) {
      io.to(getTenantRoom(restaurant.id, 'manager'))
        .to(getTenantRoom(restaurant.id, 'kitchen'))
        .emit('table:booking-confirmed', {
          tableNumber: table.tableNumber,
          tableLabel: table.label,
          guestCount: session.guestCount,
          guestName: input.guestName?.trim() || null,
          sessionToken: session.sessionToken,
          confirmedAt: new Date().toISOString(),
        });
    }

    return {
      restaurant,
      table: {
        tableNumber: table.tableNumber,
        label: table.label,
        capacity: table.capacity,
      },
      session,
      activeOrders,
    };
  }

  async listAdminTables(restaurantId: string): Promise<AdminDiningTableDto[]> {
    return this.repository.listAdminTables(restaurantId);
  }

  async createAdminTable(
    restaurantId: string,
    actorUserId: string,
    input: CreateDiningTableInput
  ): Promise<AdminDiningTableDto> {
    const existing = await this.repository.findByTableNumber(restaurantId, input.tableNumber);
    if (existing) {
      throw new AppError(
        409,
        'TABLE_NUMBER_CONFLICT',
        `Table '${input.tableNumber.trim()}' already exists in this restaurant`
      );
    }

    const created = await this.repository.createAdminTable(restaurantId, input);
    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'TABLE_CREATED',
      entityType: 'DINING_TABLE',
      entityId: created.id,
      metadata: { tableNumber: created.tableNumber, capacity: created.capacity },
    });

    return created;
  }

  async updateAdminTable(
    restaurantId: string,
    actorUserId: string,
    tableId: string,
    input: UpdateDiningTableInput
  ): Promise<AdminDiningTableDto> {
    const updated = await this.repository.updateAdminTable(restaurantId, tableId, input);
    if (!updated) {
      throw new AppError(404, 'TABLE_NOT_FOUND', 'Dining table not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'TABLE_UPDATED',
      entityType: 'DINING_TABLE',
      entityId: updated.id,
      metadata: {
        tableNumber: updated.tableNumber,
        capacity: updated.capacity,
        isActive: updated.isActive,
      },
    });

    return updated;
  }

  async rotateTableQrToken(
    restaurantId: string,
    actorUserId: string,
    tableId: string
  ): Promise<AdminDiningTableDto> {
    const updated = await this.repository.rotateTableQrToken(restaurantId, tableId);
    if (!updated) {
      throw new AppError(404, 'TABLE_NOT_FOUND', 'Dining table not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'TABLE_QR_ROTATED',
      entityType: 'DINING_TABLE',
      entityId: updated.id,
      metadata: { tableNumber: updated.tableNumber },
    });

    return updated;
  }
}
