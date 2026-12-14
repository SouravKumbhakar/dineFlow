import { count, desc, eq } from 'drizzle-orm';
import type {
  CreateRestaurantInput,
  UpdateRestaurantInput,
} from '../../../../../packages/shared/src/index.ts';
import { db } from '../../../../../src/db/index.ts';
import {
  restaurantMemberships,
  restaurants,
  users,
} from '../../../../../src/db/schema.ts';
import type { PublicRestaurantDto } from './restaurants.types.ts';

export class RestaurantsRepository {
  async findPublicBySlug(slug: string): Promise<PublicRestaurantDto | null> {
    try {
      const [row] = await db
        .select({
          id: restaurants.id,
          slug: restaurants.slug,
          name: restaurants.name,
          tagline: restaurants.tagline,
          description: restaurants.description,
          logoUrl: restaurants.logoUrl,
          coverImageUrl: restaurants.coverImageUrl,
          address: restaurants.address,
          phone: restaurants.phone,
          email: restaurants.email,
          openingHours: restaurants.openingHours,
          currency: restaurants.currency,
          taxRateBps: restaurants.taxRateBps,
          serviceChargeBps: restaurants.serviceChargeBps,
        })
        .from(restaurants)
        .where(eq(restaurants.slug, slug.trim().toLowerCase()))
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to query restaurant by slug:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findById(restaurantId: string) {
    try {
      const [row] = await db
        .select({
          id: restaurants.id,
          slug: restaurants.slug,
          name: restaurants.name,
          tagline: restaurants.tagline,
          description: restaurants.description,
          address: restaurants.address,
          phone: restaurants.phone,
          email: restaurants.email,
          openingHours: restaurants.openingHours,
          currency: restaurants.currency,
          taxRateBps: restaurants.taxRateBps,
          serviceChargeBps: restaurants.serviceChargeBps,
          isActive: restaurants.isActive,
        })
        .from(restaurants)
        .where(eq(restaurants.id, restaurantId))
        .limit(1);

      return row ?? null;
    } catch (error) {
      console.error('Failed to query restaurant by id:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async findAll(page: number, limit: number) {
    try {
      const offset = (page - 1) * limit;
      const [items, totalRows] = await Promise.all([
        db
          .select()
          .from(restaurants)
          .orderBy(desc(restaurants.createdAt))
          .limit(limit)
          .offset(offset),
        db.select({ total: count() }).from(restaurants),
      ]);

      return { items, total: Number(totalRows[0]?.total ?? 0) };
    } catch (error) {
      console.error('Failed to list restaurants:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async createWithOwner(input: CreateRestaurantInput, actorUserId: string) {
    try {
      return await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(restaurants)
          .values({
            name: input.name,
            slug: input.slug.toLowerCase(),
            tagline: input.tagline ?? null,
            description: input.description ?? null,
            address: input.address ?? null,
            phone: input.phone ?? null,
            email: input.email ?? null,
            taxRateBps: input.taxRateBps,
            serviceChargeBps: input.serviceChargeBps,
            isActive: true,
          })
          .returning();

        const normalizedOwnerEmail = input.ownerEmail.trim().toLowerCase();
        const [ownerUser] = await tx
          .insert(users)
          .values({
            email: normalizedOwnerEmail,
            isActive: true,
          })
          .onConflictDoUpdate({
            target: users.email,
            set: { updatedAt: new Date() },
          })
          .returning();

        await tx
          .insert(restaurantMemberships)
          .values({
            restaurantId: created.id,
            userId: ownerUser.id,
            role: 'OWNER',
            isActive: true,
            invitedByUserId: actorUserId,
          })
          .onConflictDoUpdate({
            target: [restaurantMemberships.restaurantId, restaurantMemberships.userId],
            set: { role: 'OWNER', isActive: true, updatedAt: new Date() },
          });

        return created;
      });
    } catch (error) {
      console.error('Failed to create restaurant:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }

  async updateById(restaurantId: string, input: UpdateRestaurantInput) {
    try {
      const [updated] = await db
        .update(restaurants)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.tagline !== undefined ? { tagline: input.tagline } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.openingHours !== undefined ? { openingHours: input.openingHours } : {}),
          ...(input.taxRateBps !== undefined ? { taxRateBps: input.taxRateBps } : {}),
          ...(input.serviceChargeBps !== undefined
            ? { serviceChargeBps: input.serviceChargeBps }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(restaurants.id, restaurantId))
        .returning();

      return updated ?? null;
    } catch (error) {
      console.error('Failed to update restaurant:', error);
      throw new Error('Database query failed. Please try again later.', { cause: error });
    }
  }
}
