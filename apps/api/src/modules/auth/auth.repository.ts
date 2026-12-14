import { and, eq } from 'drizzle-orm';
import { db } from '../../../../../src/db/index.ts';
import { restaurantMemberships, restaurants, users } from '../../../../../src/db/schema.ts';
import type {
  AuthenticatedMembershipDto,
  DbUserRecord,
  SyncFirebaseUserInput,
} from './auth.types.ts';

export class AuthRepository {
  async upsertFirebaseUser(input: SyncFirebaseUserInput): Promise<DbUserRecord> {
    const normalizedEmail = input.email.trim().toLowerCase();

    try {
      // 1. Check by Firebase UID first
      const byUid = await db
        .select()
        .from(users)
        .where(eq(users.uid, input.uid))
        .limit(1);

      if (byUid[0]) {
        const [updated] = await db
          .update(users)
          .set({
            email: normalizedEmail,
            avatarUrl: input.avatarUrl ?? byUid[0].avatarUrl,
            displayName: byUid[0].displayName ?? input.displayName ?? null,
            lastLoginAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(users.id, byUid[0].id))
          .returning();
        return updated;
      }

      // 2. Link pre-invited user by email or insert atomically via onConflictDoUpdate
      const [upserted] = await db
        .insert(users)
        .values({
          uid: input.uid,
          email: normalizedEmail,
          displayName: input.displayName ?? null,
          avatarUrl: input.avatarUrl ?? null,
          lastLoginAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.email,
          set: {
            uid: input.uid,
            avatarUrl: input.avatarUrl ?? null,
            lastLoginAt: new Date(),
            updatedAt: new Date(),
          },
        })
        .returning();

      return upserted;
    } catch (error) {
      console.error('Failed to sync Firebase user:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findActiveMembershipsByUserId(userId: string): Promise<AuthenticatedMembershipDto[]> {
    try {
      const rows = await db
        .select({
          membershipId: restaurantMemberships.id,
          restaurantId: restaurants.id,
          restaurantSlug: restaurants.slug,
          restaurantName: restaurants.name,
          role: restaurantMemberships.role,
          isActive: restaurantMemberships.isActive,
        })
        .from(restaurantMemberships)
        .innerJoin(restaurants, eq(restaurantMemberships.restaurantId, restaurants.id))
        .where(
          and(
            eq(restaurantMemberships.userId, userId),
            eq(restaurantMemberships.isActive, true),
            eq(restaurants.isActive, true)
          )
        );

      return rows;
    } catch (error) {
      console.error('Failed to query user memberships:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async updateProfile(
    userId: string,
    displayName: string,
    phone?: string
  ): Promise<DbUserRecord | null> {
    try {
      const [updated] = await db
        .update(users)
        .set({
          displayName,
          ...(phone !== undefined ? { phone } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning();

      return updated ?? null;
    } catch (error) {
      console.error('Failed to update user profile:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
