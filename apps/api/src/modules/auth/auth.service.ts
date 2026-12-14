import { AppError } from '../../utils/api-response.ts';
import { AuditService } from '../audit/audit.service.ts';
import { AuthRepository } from './auth.repository.ts';
import type {
  AuthSessionDto,
  AuthenticatedContext,
  SyncFirebaseUserInput,
} from './auth.types.ts';

export class AuthService {
  private readonly repository: AuthRepository;
  private readonly auditService: AuditService;

  constructor(repository = new AuthRepository(), auditService = new AuditService()) {
    this.repository = repository;
    this.auditService = auditService;
  }

  async authenticateAndSync(input: SyncFirebaseUserInput): Promise<AuthenticatedContext> {
    const user = await this.repository.upsertFirebaseUser(input);
    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Your user account has been deactivated');
    }

    const memberships = await this.repository.findActiveMembershipsByUserId(user.id);
    return { user, memberships };
  }

  buildSessionDto(ctx: AuthenticatedContext): AuthSessionDto {
    return {
      user: {
        id: ctx.user.id,
        uid: ctx.user.uid,
        email: ctx.user.email,
        displayName: ctx.user.displayName,
        avatarUrl: ctx.user.avatarUrl,
        isPlatformSuperAdmin: ctx.user.isPlatformSuperAdmin,
      },
      memberships: ctx.memberships,
    };
  }

  async recordLoginAudit(
    ctx: AuthenticatedContext,
    ipAddress?: string | null,
    userAgent?: string | null
  ): Promise<void> {
    await this.auditService.recordSafe({
      restaurantId: ctx.memberships[0]?.restaurantId ?? null,
      actorUserId: ctx.user.id,
      action: 'AUTH_SESSION_SYNCED',
      entityType: 'USER',
      entityId: ctx.user.id,
      metadata: {
        email: ctx.user.email,
        membershipCount: ctx.memberships.length,
      },
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ?? null,
    });
  }

  async updateProfile(userId: string, displayName: string, phone?: string) {
    const updated = await this.repository.updateProfile(userId, displayName, phone);
    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found');
    }
    return {
      id: updated.id,
      uid: updated.uid,
      email: updated.email,
      displayName: updated.displayName,
      phone: updated.phone,
      avatarUrl: updated.avatarUrl,
      isPlatformSuperAdmin: updated.isPlatformSuperAdmin,
    };
  }
}
