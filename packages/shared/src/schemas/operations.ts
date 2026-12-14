import { z } from 'zod';
import { ORDER_STATUSES, type OrderStatus } from '../constants/orders.ts';
import type { UserRole } from '../constants/roles.ts';
import type { OrderDto } from './orders.ts';

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  cancellationReason: z.string().trim().max(300).optional(),
});

export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;

export const assignOrderStaffSchema = z.object({
  staffUserId: z.string().uuid(),
  assignmentRole: z.enum(['WAITER', 'DELIVERY']).default('WAITER'),
  notes: z.string().trim().max(300).optional(),
});

export type AssignOrderStaffInput = z.infer<typeof assignOrderStaffSchema>;

export const reportMenuItemUnavailableSchema = z.object({
  menuItemId: z.string().uuid(),
  reason: z.string().trim().max(300).optional(),
});

export type ReportMenuItemUnavailableInput = z.infer<typeof reportMenuItemUnavailableSchema>;

export const operationsOrdersQuerySchema = z.object({
  scope: z.enum(['active', 'completed', 'all']).default('active'),
});

export type OperationsOrdersQueryInput = z.infer<typeof operationsOrdersQuerySchema>;

export const ORDER_TRANSITION_ROLE_MATRIX: Record<OrderStatus, readonly UserRole[]> = {
  PENDING: ['OWNER', 'ADMIN', 'MANAGER'],
  CONFIRMED: ['OWNER', 'ADMIN', 'MANAGER'],
  PREPARING: ['KITCHEN', 'OWNER', 'ADMIN', 'MANAGER'],
  READY: ['KITCHEN', 'OWNER', 'ADMIN', 'MANAGER'],
  ASSIGNED: ['OWNER', 'ADMIN', 'MANAGER'],
  SERVED: ['WAITER', 'DELIVERY', 'OWNER', 'ADMIN', 'MANAGER'],
  COMPLETED: ['WAITER', 'OWNER', 'ADMIN', 'MANAGER'],
  CANCELLED: ['OWNER', 'ADMIN', 'MANAGER'],
};

export interface OrderAssignmentDto {
  id: string;
  staffUserId: string;
  staffName: string | null;
  staffEmail: string;
  assignmentRole: 'WAITER' | 'DELIVERY';
  status: 'ACTIVE' | 'COMPLETED' | 'REASSIGNED';
  notes: string | null;
  assignedAt: string;
  completedAt: string | null;
}

export interface OperationalOrderDto extends OrderDto {
  assignments: OrderAssignmentDto[];
  elapsedMinutes: number;
  isDelayed: boolean;
}

export interface OperationalStaffMemberDto {
  userId: string;
  displayName: string | null;
  email: string;
  role: UserRole;
}

export interface ActiveTableSessionDto {
  id: string;
  tableId: string;
  tableNumber: string;
  tableLabel: string | null;
  capacity: number;
  guestCount: number;
  status: 'ACTIVE' | 'CLOSED';
  startedAt: string;
  orderCount: number;
  activeOrderCount: number;
  totalAmountPaise: number;
}
