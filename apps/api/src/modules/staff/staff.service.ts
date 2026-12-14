import type {
  AssignStaffInput,
  UpdateStaffMembershipInput,
  UserRole,
} from '../../../../../packages/shared/src/index.ts';
import { AppError } from '../../utils/api-response.ts';
import { AuditService } from '../audit/audit.service.ts';
import { StaffRepository } from './staff.repository.ts';

const FORBIDDEN_STAFF_ROLES: ReadonlySet<UserRole> = new Set(['SUPER_ADMIN', 'CUSTOMER']);

export class StaffService {
  private readonly repository: StaffRepository;
  private readonly auditService: AuditService;

  constructor(repository = new StaffRepository(), auditService = new AuditService()) {
    this.repository = repository;
    this.auditService = auditService;
  }

  async listStaff(restaurantId: string) {
    return this.repository.listByRestaurant(restaurantId);
  }

  async assignStaff(
    restaurantId: string,
    actorUserId: string,
    actorRole: UserRole,
    input: AssignStaffInput
  ) {
    if (actorRole !== 'OWNER' && input.role === 'OWNER') {
      throw new AppError(403, 'FORBIDDEN', 'Only a restaurant OWNER can assign the OWNER role');
    }

    if (FORBIDDEN_STAFF_ROLES.has(input.role)) {
      throw new AppError(403, 'FORBIDDEN', 'This role cannot be assigned through staff management');
    }

    const assigned = await this.repository.assignStaffMember(restaurantId, actorUserId, input);
    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'STAFF_ROLE_ASSIGNED',
      entityType: 'RESTAURANT_MEMBERSHIP',
      entityId: assigned.membershipId,
      metadata: { targetEmail: assigned.email, role: assigned.role },
    });

    return assigned;
  }

  async updateStaffMembership(
    restaurantId: string,
    actorUserId: string,
    actorRole: UserRole,
    membershipId: string,
    input: UpdateStaffMembershipInput
  ) {
    const existing = await this.repository.findByMembershipIdAndRestaurant(
      membershipId,
      restaurantId
    );
    if (!existing) {
      throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Staff membership not found');
    }

    if (actorRole !== 'OWNER' && (existing.role === 'OWNER' || input.role === 'OWNER')) {
      throw new AppError(403, 'FORBIDDEN', 'Only an OWNER can modify OWNER memberships');
    }

    if (input.role && FORBIDDEN_STAFF_ROLES.has(input.role)) {
      throw new AppError(403, 'FORBIDDEN', 'This role cannot be assigned through staff management');
    }

    if (existing.userId === actorUserId && input.isActive === false) {
      throw new AppError(400, 'CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own access');
    }

    const demotingOwner =
      existing.role === 'OWNER' &&
      existing.isActive &&
      ((input.role !== undefined && input.role !== 'OWNER') || input.isActive === false);
    if (demotingOwner) {
      const ownerCount = await this.repository.countActiveOwners(restaurantId);
      if (ownerCount <= 1) {
        throw new AppError(
          400,
          'LAST_OWNER_REQUIRED',
          'Cannot demote or deactivate the last active restaurant OWNER'
        );
      }
    }

    const updated = await this.repository.updateMembershipScoped(membershipId, restaurantId, input);
    if (!updated) {
      throw new AppError(404, 'MEMBERSHIP_NOT_FOUND', 'Staff membership not found');
    }

    await this.auditService.recordSafe({
      restaurantId,
      actorUserId,
      action: 'STAFF_MEMBERSHIP_UPDATED',
      entityType: 'RESTAURANT_MEMBERSHIP',
      entityId: updated.id,
      metadata: { role: updated.role, isActive: updated.isActive },
    });

    return updated;
  }
}
