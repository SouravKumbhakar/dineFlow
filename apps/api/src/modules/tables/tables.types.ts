import type {
  AdminDiningTableDto,
  DiningTablePublicDto,
  OrderDto,
  PublicRestaurantSummaryDto,
  QrTableSessionResolutionDto,
  TableSessionPublicDto,
} from '../../../../../packages/shared/src/index.ts';

export interface InternalDiningTableRecord {
  id: string;
  restaurantId: string;
  tableNumber: string;
  label: string | null;
  capacity: number;
  qrToken: string;
  tokenRevokedAt: Date | null;
  isActive: boolean;
}

export interface InternalTableSessionRecord {
  id: string;
  restaurantId: string;
  tableId: string;
  sessionToken: string;
  status: 'ACTIVE' | 'CLOSED';
  guestCount: number;
  startedAt: Date;
  closedAt: Date | null;
}

export type {
  AdminDiningTableDto,
  DiningTablePublicDto,
  OrderDto,
  PublicRestaurantSummaryDto,
  QrTableSessionResolutionDto,
  TableSessionPublicDto,
};
