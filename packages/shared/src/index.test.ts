import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RESTAURANT,
  ORDER_STATUSES,
  ORDER_TRANSITIONS,
  PAYMENT_STATUSES,
  USER_ROLES,
  calculateOrderTotals,
  formatPaiseToINR,
} from './index.ts';

describe('@dineflow/shared constants', () => {
  it('defines all 8 required RBAC roles', () => {
    expect(USER_ROLES).toEqual([
      'SUPER_ADMIN',
      'OWNER',
      'ADMIN',
      'MANAGER',
      'KITCHEN',
      'WAITER',
      'DELIVERY',
      'CUSTOMER',
    ]);
  });

  it('keeps order status and payment status decoupled', () => {
    expect(ORDER_STATUSES).toContain('PENDING');
    expect(ORDER_STATUSES).toContain('COMPLETED');
    expect(PAYMENT_STATUSES).toContain('UNPAID');
    expect(PAYMENT_STATUSES).toContain('PAID');
    expect(ORDER_TRANSITIONS.COMPLETED).toEqual([]);
  });

  it('formats paise integer amounts cleanly to INR', () => {
    expect(DEFAULT_RESTAURANT.slug).toBe('royal-bistro');
    expect(formatPaiseToINR(49900)).toContain('499.00');
  });

  it('calculates order subtotal, GST, service charge, and tip in integer paise', () => {
    const totals = calculateOrderTotals(100000, 500, 500, 5000);
    expect(totals).toEqual({
      subtotalPaise: 100000,
      taxPaise: 5000,
      serviceChargePaise: 5000,
      tipPaise: 5000,
      totalPaise: 115000,
    });
  });
});
