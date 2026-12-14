import type { AuthenticatedMembershipDto, AuthSessionDto } from '../../../../../packages/shared/src/index.ts';

export interface DbUserRecord {
  id: string;
  uid: string | null;
  email: string;
  displayName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  isPlatformSuperAdmin: boolean;
  isActive: boolean;
}

export interface SyncFirebaseUserInput {
  uid: string;
  email: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export interface AuthenticatedContext {
  user: DbUserRecord;
  memberships: AuthenticatedMembershipDto[];
}

export type { AuthSessionDto, AuthenticatedMembershipDto };
