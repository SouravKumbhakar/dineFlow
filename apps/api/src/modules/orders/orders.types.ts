import type {
  CreateOrderInput,
  CreateOrderResultDto,
  MenuCustomizationGroupDto,
  OrderDto,
  OrderItemCustomizationSnapshotDto,
  PublicRestaurantSummaryDto,
  TableSessionOrdersDto,
  TableSessionPublicDto,
} from '../../../../../packages/shared/src/index.ts';

export interface OrderableMenuItemRecord {
  id: string;
  restaurantId: string;
  name: string;
  pricePaise: number;
  isAvailable: boolean;
  isArchived: boolean;
  categoryIsActive: boolean;
  customizations: MenuCustomizationGroupDto[];
}

export interface PersistedOrderItemInput {
  menuItemId: string;
  itemNameSnapshot: string;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  customizationsSnapshot: OrderItemCustomizationSnapshotDto[];
  specialInstructions: string | null;
}

export interface PersistOrderInput {
  restaurantId: string;
  tableId: string;
  tableSessionId: string;
  customerUserId: string | null;
  idempotencyKey: string;
  subtotalPaise: number;
  taxPaise: number;
  serviceChargePaise: number;
  tipPaise: number;
  totalPaise: number;
  specialInstructions: string | null;
  items: PersistedOrderItemInput[];
}

export interface OrderWithSessionLookup {
  order: OrderDto;
  tableSessionToken: string | null;
}

export type {
  CreateOrderInput,
  CreateOrderResultDto,
  OrderDto,
  PublicRestaurantSummaryDto,
  TableSessionOrdersDto,
  TableSessionPublicDto,
};
