import { and, desc, eq, sql } from 'drizzle-orm';
import type {
  AssignStaffInput,
  UpdateStaffMembershipInput,
} from '../../../../../packages/shared/src/index.ts';
import { db } from '../../../../../src/db/index.ts';
import { restaurantMemberships, users } from '../../../../../src/db/schema.ts';
import type { StaffMembershipDto } from './staff.types.ts';

export class StaffRepository {
  async countActiveOwners(restaurantId: string): Promise<number> {
    try {
      const [row] = await db
        .select({
          total: sql<string>`COUNT(*)::bigint`,
        })
        .from(restaurantMemberships)
        .where(
          and(
            eq(restaurantMemberships.restaurantId, restaurantId),
            eq(restaurantMemberships.role, 'OWNER'),
            eq(restaurantMemberships.isActive, true)
          )
        );
      return Number(row?.total ?? 0);
    } catch (error) {
      console.error('Failed to count active restaurant owners:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async listByRestaurant(restaurantId: string): Promise<StaffMembershipDto[]> {
    try {
      return await db
        .select({
          membershipId: restaurantMemberships.id,
          restaurantId: restaurantMemberships.restaurantId,
          userId: users.id,
          email: users.email,
          displayName: users.displayName,
          role: restaurantMemberships.role,
          isActive: restaurantMemberships.isActive,
          createdAt: restaurantMemberships.createdAt,
        })
        .from(restaurantMemberships)
        .innerJoin(users, eq(restaurantMemberships.userId, users.id))
        .where(eq(restaurantMemberships.restaurantId, restaurantId))
        .orderBy(desc(restaurantMemberships.createdAt));
    } catch (error) {
      console.error('Failed to list restaurant staff:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async assignStaffMember(
    restaurantId: string,
    actorUserId: string,
    input: AssignStaffInput
  ): Promise<StaffMembershipDto> {
    const normalizedEmail = input.email.trim().toLowerCase();

    try {
      return await db.transaction(async (tx) => {
        const [targetUser] = await tx
          .insert(users)
          .values({
            email: normalizedEmail,
            displayName: input.displayName ?? null,
            isActive: true,
          })
          .onConflictDoUpdate({
            target: users.email,
            set: {
              ...(input.displayName ? { displayName: input.displayName } : {}),
              updatedAt: new Date(),
            },
          })
          .returning();

        const [membership] = await tx
          .insert(restaurantMemberships)
          .values({
            restaurantId,
            userId: targetUser.id,
            role: input.role,
            isActive: true,
            invitedByUserId: actorUserId,
          })
          .onConflictDoUpdate({
            target: [restaurantMemberships.restaurantId, restaurantMemberships.userId],
            set: {
              role: input.role,
              isActive: true,
              invitedByUserId: actorUserId,
              updatedAt: new Date(),
            },
          })
          .returning();

        return {
          membershipId: membership.id,
          restaurantId: membership.restaurantId,
          userId: targetUser.id,
          email: targetUser.email,
          displayName: targetUser.displayName,
          role: membership.role,
          isActive: membership.isActive,
          createdAt: membership.createdAt,
        };
      });
    } catch (error) {
      console.error('Failed to assign staff member:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findByMembershipIdAndRestaurant(membershipId: string, restaurantId: string) {
    try {
      const [row] = await db
        .select()
        .from(restaurantMemberships)
        .where(
          and(
            eq(restaurantMemberships.id, membershipId),
            eq(restaurantMemberships.restaurantId, restaurantId)
          )
        )
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to query staff membership:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async updateMembershipScoped(
    membershipId: string,
    restaurantId: string,
    input: UpdateStaffMembershipInput
  ) {
    try {
      const [updated] = await db
        .update(restaurantMemberships)
        .set({
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(restaurantMemberships.id, membershipId),
            eq(restaurantMemberships.restaurantId, restaurantId)
          )
        )
        .returning();

      return updated ?? null;
    } catch (error) {
      console.error('Failed to update staff membership:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
