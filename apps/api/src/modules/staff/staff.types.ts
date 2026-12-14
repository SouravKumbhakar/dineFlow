import type { UserRole } from '../../../../../packages/shared/src/index.ts';

export interface StaffMembershipDto {
  membershipId: string;
  restaurantId: string;
  userId: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
}
