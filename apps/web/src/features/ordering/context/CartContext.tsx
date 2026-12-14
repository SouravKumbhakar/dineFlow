import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  DiningTablePublicDto,
  MenuItemDto,
  PublicRestaurantSummaryDto,
  SelectedCustomizationInput,
} from '@dineflow/shared';

export interface CartLineItem {
  lineKey: string;
  menuItem: MenuItemDto;
  quantity: number;
  selectedCustomizations: SelectedCustomizationInput[];
  selectedOptionLabels: string[];
  unitTotalPaise: number;
  specialInstructions: string;
}

export interface ActiveTableBinding {
  slug: string;
  tableToken: string;
  restaurant: PublicRestaurantSummaryDto;
  table: DiningTablePublicDto;
  sessionToken: string;
}

interface StoredGlobalCart {
  items: CartLineItem[];
  tipPaise: number;
  orderNote: string;
  idempotencyKey: string;
  activeTable: ActiveTableBinding | null;
}

interface AddToCartInput {
  item: MenuItemDto;
  quantity: number;
  selectedCustomizations: SelectedCustomizationInput[];
  selectedOptionLabels: string[];
  unitTotalPaise: number;
  specialInstructions?: string;
}

interface CartContextValue {
  items: CartLineItem[];
  tipPaise: number;
  orderNote: string;
  idempotencyKey: string;
  activeTable: ActiveTableBinding | null;
  cartOpen: boolean;
  itemCount: number;
  subtotalPaise: number;
  setCartOpen: (open: boolean) => void;
  bindTableSession: (binding: ActiveTableBinding) => void;
  clearTableSession: () => void;
  addItem: (payload: AddToCartInput) => void;
  addItems: (payloads: AddToCartInput[]) => void;
  updateQuantity: (lineKey: string, delta: number) => void;
  removeItem: (lineKey: string) => void;
  setTipPaise: (tipPaise: number) => void;
  setOrderNote: (note: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = 'dineflow_global_cart_v1';

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildLineKey(
  menuItemId: string,
  customizations: SelectedCustomizationInput[],
  specialInstructions: string
): string {
  const normalized = [...customizations]
    .sort((a, b) => a.groupName.localeCompare(b.groupName))
    .map((c) => `${c.groupName}:${[...c.optionIds].sort().join(',')}`)
    .join('|');
  return `${menuItemId}::${normalized}::${specialInstructions.trim().toLowerCase()}`;
}

export function saveOrderSessionContext(
  orderId: string,
  sessionToken: string,
  returnPath?: string
): void {
  try {
    sessionStorage.setItem(`dineflow_order_session_${orderId}`, sessionToken);
    if (returnPath) {
      sessionStorage.setItem(`dineflow_order_return_${orderId}`, returnPath);
    }
  } catch {
    // Ignore storage unavailability in private contexts
  }
}

export function loadOrderSessionContext(orderId: string): {
  sessionToken: string | null;
  returnPath: string | null;
} {
  try {
    return {
      sessionToken: sessionStorage.getItem(`dineflow_order_session_${orderId}`),
      returnPath: sessionStorage.getItem(`dineflow_order_return_${orderId}`),
    };
  } catch {
    return { sessionToken: null, returnPath: null };
  }
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cartOpen, setCartOpen] = useState(false);
  const [state, setState] = useState<StoredGlobalCart>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredGlobalCart;
        if (Array.isArray(parsed.items)) {
          return {
            items: parsed.items,
            tipPaise: typeof parsed.tipPaise === 'number' ? parsed.tipPaise : 0,
            orderNote: typeof parsed.orderNote === 'string' ? parsed.orderNote : '',
            idempotencyKey: parsed.idempotencyKey || generateIdempotencyKey(),
            activeTable: parsed.activeTable ?? null,
          };
        }
      }
    } catch {
      // Fallback to clean state
    }
    return {
      items: [],
      tipPaise: 0,
      orderNote: '',
      idempotencyKey: generateIdempotencyKey(),
      activeTable: null,
    };
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, [state]);

  const bindTableSession = useCallback((binding: ActiveTableBinding) => {
    setState((prev) => {
      if (
        prev.activeTable?.tableToken === binding.tableToken &&
        prev.activeTable?.sessionToken === binding.sessionToken
      ) {
        return prev;
      }
      return {
        ...prev,
        activeTable: binding,
      };
    });
  }, []);

  const clearTableSession = useCallback(() => {
    setState((prev) => ({
      ...prev,
      activeTable: null,
    }));
  }, []);

  const addItems = useCallback((payloads: AddToCartInput[]) => {
    if (payloads.length === 0) return;

    setState((prev) => {
      const nextItems = [...prev.items];
      for (const payload of payloads) {
        const note = payload.specialInstructions?.trim() ?? '';
        const lineKey = buildLineKey(payload.item.id, payload.selectedCustomizations, note);
        const existingIndex = nextItems.findIndex((i) => i.lineKey === lineKey);
        if (existingIndex >= 0) {
          const current = nextItems[existingIndex];
          nextItems[existingIndex] = {
            ...current,
            quantity: Math.min(20, current.quantity + payload.quantity),
          };
        } else {
          nextItems.push({
            lineKey,
            menuItem: payload.item,
            quantity: payload.quantity,
            selectedCustomizations: payload.selectedCustomizations,
            selectedOptionLabels: payload.selectedOptionLabels,
            unitTotalPaise: payload.unitTotalPaise,
            specialInstructions: note,
          });
        }
      }
      return {
        ...prev,
        items: nextItems,
        idempotencyKey: generateIdempotencyKey(),
      };
    });
  }, []);

  const addItem = useCallback(
    (payload: AddToCartInput) => {
      addItems([payload]);
    },
    [addItems]
  );

  const updateQuantity = useCallback((lineKey: string, delta: number) => {
    setState((prev) => {
      const nextItems = prev.items
        .map((item) =>
          item.lineKey === lineKey ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0);
      return {
        ...prev,
        items: nextItems,
        idempotencyKey: generateIdempotencyKey(),
      };
    });
  }, []);

  const removeItem = useCallback((lineKey: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.lineKey !== lineKey),
      idempotencyKey: generateIdempotencyKey(),
    }));
  }, []);

  const setTipPaise = useCallback((tipPaise: number) => {
    setState((prev) => ({
      ...prev,
      tipPaise: Math.max(0, Math.round(tipPaise)),
      idempotencyKey: generateIdempotencyKey(),
    }));
  }, []);

  const setOrderNote = useCallback((orderNote: string) => {
    setState((prev) => ({
      ...prev,
      orderNote: orderNote.slice(0, 500),
      idempotencyKey: generateIdempotencyKey(),
    }));
  }, []);

  const clearCart = useCallback(() => {
    setState((prev) => ({
      ...prev,
      items: [],
      tipPaise: 0,
      orderNote: '',
      idempotencyKey: generateIdempotencyKey(),
    }));
  }, []);

  const itemCount = useMemo(
    () => state.items.reduce((sum, item) => sum + item.quantity, 0),
    [state.items]
  );

  const subtotalPaise = useMemo(
    () => state.items.reduce((sum, item) => sum + item.unitTotalPaise * item.quantity, 0),
    [state.items]
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items: state.items,
      tipPaise: state.tipPaise,
      orderNote: state.orderNote,
      idempotencyKey: state.idempotencyKey,
      activeTable: state.activeTable,
      cartOpen,
      itemCount,
      subtotalPaise,
      setCartOpen,
      bindTableSession,
      clearTableSession,
      addItem,
      addItems,
      updateQuantity,
      removeItem,
      setTipPaise,
      setOrderNote,
      clearCart,
    }),
    [
      state,
      cartOpen,
      itemCount,
      subtotalPaise,
      bindTableSession,
      clearTableSession,
      addItem,
      addItems,
      updateQuantity,
      removeItem,
      setTipPaise,
      setOrderNote,
      clearCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider');
  }
  return ctx;
}
