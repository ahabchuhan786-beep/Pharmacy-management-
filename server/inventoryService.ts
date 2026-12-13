import fs from "fs";
import path from "path";
import type { Order, PurchaseOrder, Product, ReturnRecord, StockSummaryItem, StockAdjustment } from "../src/types.ts";
import {
  INITIAL_PURCHASES,
  INITIAL_ORDERS,
  INITIAL_PRODUCTS_V1,
  INITIAL_RETURNS,
  INITIAL_STOCK_ADJUSTMENTS,
} from "../src/data/defaultData.ts";

export interface DBState {
  orders: Order[];
  purchases: PurchaseOrder[];
  products: Product[];
  returns: ReturnRecord[];
  stockAdjustments: StockAdjustment[];
}

export const DEFAULT_ACCOUNT_ID = "acc-default";

// Storage path for atomic database persistence
const DATA_DIR = path.join(process.cwd(), "data");

const sanitizeAccountId = (accountId?: string): string => {
  const clean = (accountId || DEFAULT_ACCOUNT_ID).trim();
  if (!clean || clean === DEFAULT_ACCOUNT_ID) return DEFAULT_ACCOUNT_ID;
  return clean.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || DEFAULT_ACCOUNT_ID;
};

const getDbFileForAccount = (accountId?: string): string => {
  const safeId = sanitizeAccountId(accountId);
  if (safeId === DEFAULT_ACCOUNT_ID) {
    return path.join(DATA_DIR, "pharmacy_store.json");
  }
  return path.join(DATA_DIR, `pharmacy_store_${safeId}.json`);
};

// In-memory working state keyed by accountId
const accountStates = new Map<string, DBState>();
const initializedAccounts = new Set<string>();

// Concurrency mutex lock to ensure all purchases and sales are strictly atomic operations
let lockPromise = Promise.resolve();
export async function runWithLock<T>(action: () => Promise<T> | T): Promise<T> {
  const nextLock = lockPromise.then(
    () => action(),
    () => action()
  );
  lockPromise = nextLock.then(
    () => {},
    () => {}
  );
  return nextLock;
}

// Ensure database file directory exists and initialize state for a given account
export function initStore(accountId: string = DEFAULT_ACCOUNT_ID): DBState {
  const safeId = sanitizeAccountId(accountId);
  if (initializedAccounts.has(safeId) && accountStates.has(safeId)) {
    return accountStates.get(safeId)!;
  }

  const dbFile = getDbFileForAccount(safeId);

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(dbFile)) {
      const raw = fs.readFileSync(dbFile, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.orders) && Array.isArray(parsed.purchases)) {
        const loadedState: DBState = {
          orders: parsed.orders,
          purchases: parsed.purchases,
          products:
            Array.isArray(parsed.products)
              ? parsed.products
              : safeId === DEFAULT_ACCOUNT_ID
              ? INITIAL_PRODUCTS_V1
              : [],
          returns:
            Array.isArray(parsed.returns)
              ? parsed.returns
              : safeId === DEFAULT_ACCOUNT_ID
              ? INITIAL_RETURNS
              : [],
          stockAdjustments:
            Array.isArray(parsed.stockAdjustments)
              ? parsed.stockAdjustments
              : safeId === DEFAULT_ACCOUNT_ID
              ? INITIAL_STOCK_ADJUSTMENTS
              : [],
        };
        accountStates.set(safeId, loadedState);
        initializedAccounts.add(safeId);
        return loadedState;
      }
    }
  } catch (err) {
    console.warn(`Could not read database file for ${safeId}, initializing baseline state:`, err);
  }

  // Fallback / First run
  const initialState: DBState =
    safeId === DEFAULT_ACCOUNT_ID
      ? {
          orders: INITIAL_ORDERS,
          purchases: INITIAL_PURCHASES,
          products: INITIAL_PRODUCTS_V1,
          returns: INITIAL_RETURNS,
          stockAdjustments: INITIAL_STOCK_ADJUSTMENTS,
        }
      : {
          orders: [],
          purchases: [],
          products: [],
          returns: [],
          stockAdjustments: [],
        };

  accountStates.set(safeId, initialState);
  persistStoreToDisk(safeId, initialState);
  initializedAccounts.add(safeId);
  return initialState;
}

// Write current state to persistent storage
function persistStoreToDisk(accountId: string, state: DBState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const dbFile = getDbFileForAccount(accountId);
    const tempFile = `${dbFile}.tmp.${Date.now()}`;
    fs.writeFileSync(tempFile, JSON.stringify(state, null, 2), "utf-8");
    fs.renameSync(tempFile, dbFile);
  } catch (err) {
    console.error(`Error writing persistent store to disk for ${accountId}:`, err);
  }
}

const normalizeStockKey = (val?: string): string =>
  (val || "")
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const isSameStockItemServer = (
  targetId?: string,
  targetNorm?: string,
  candId?: string,
  candName?: string
): boolean => {
  const candNorm = normalizeStockKey(candName);
  if (targetNorm && candNorm && candNorm === targetNorm) return true;
  if (targetId && candId && candId === targetId) {
    if (candNorm && targetNorm && candNorm !== targetNorm) {
      return false;
    }
    return true;
  }
  return false;
};

// Calculate precise stock metrics for a single item
export function calculateItemStock(
  productId?: string,
  productName?: string,
  state?: DBState,
  excludeOrderId?: string,
  accountId: string = DEFAULT_ACCOUNT_ID
) {
  const workingState = state || initStore(accountId);
  const norm = normalizeStockKey(productName);

  // 1. Total purchased quantity
  let totalPurchased = 0;
  for (const pur of workingState.purchases) {
    for (const it of pur.items) {
      if (isSameStockItemServer(productId, norm, it.productId, it.productName)) {
        totalPurchased += (Number(it.quantity) || 0) + (Number(it.bon) || 0);
      }
    }
  }

  // 2. Total sold quantity (excluding specific order if currently being re-saved/updated)
  let totalSold = 0;
  for (const ord of workingState.orders) {
    if (excludeOrderId && ord.id === excludeOrderId) continue;
    for (const it of ord.items) {
      if (isSameStockItemServer(productId, norm, it.productId, it.productName)) {
        totalSold += (Number(it.quantity) || 0) + (Number(it.bon) || 0);
      }
    }
  }

  // 3. Returns adjustment
  let totalSaleReturns = 0;
  let totalPurchaseReturns = 0;
  if (workingState.returns) {
    for (const ret of workingState.returns) {
      for (const it of ret.items) {
        if (isSameStockItemServer(productId, norm, it.productId, it.productName)) {
          const qty = Number(it.quantity) || 0;
          if (ret.returnType === "Sale Return" && it.condition === "Restockable") {
            totalSaleReturns += qty;
          } else if (ret.returnType === "Purchase Return") {
            totalPurchaseReturns += qty;
          }
        }
      }
    }
  }

  // 4. Stock Adjustments (+ increase, - decrease)
  let totalAdjustedIncrease = 0;
  let totalAdjustedDecrease = 0;
  if (workingState.stockAdjustments) {
    for (const adj of workingState.stockAdjustments) {
      if (isSameStockItemServer(productId, norm, adj.productId, adj.productName)) {
        const qty = Number(adj.quantity) || 0;
        if (adj.type === "Increase") {
          totalAdjustedIncrease += qty;
        } else if (adj.type === "Decrease") {
          totalAdjustedDecrease += qty;
        }
      }
    }
  }
  const netAdjusted = totalAdjustedIncrease - totalAdjustedDecrease;

  // 5. Strict Stock Calculation: Available Stock = Total Purchased - Total Sold + Returns + Net Adjustments
  const availableStock = Math.max(0, totalPurchased - totalSold + totalSaleReturns - totalPurchaseReturns + netAdjusted);

  let status: "In Stock" | "Low Stock" | "Out of Stock" = "Out of Stock";
  if (availableStock === 0) {
    status = "Out of Stock";
  } else if (availableStock < 10) {
    status = "Low Stock";
  } else {
    status = "In Stock";
  }

  return {
    productId,
    productName,
    totalPurchased,
    totalSold,
    totalReturned: totalSaleReturns + totalPurchaseReturns,
    totalAdjusted: netAdjusted,
    availableStock,
    currentStock: availableStock,
    hasPurchaseRecord: (totalPurchased + totalAdjustedIncrease) > 0,
    status,
  };
}

// Get stock summaries for all catalog products and purchased items
export function getStockSummaries(accountId: string = DEFAULT_ACCOUNT_ID): StockSummaryItem[] {
  const workingState = initStore(accountId);
  const products = workingState.products;
  const purchases = workingState.purchases;

  // Build a unique catalog of all known products from master + any custom items purchased
  const itemMap = new Map<string, { id: string; name: string; category: string; code?: string; price: number }>();

  for (const p of products) {
    const key = normalizeStockKey(p.name);
    if (!key) continue;
    itemMap.set(key, {
      id: p.id,
      name: p.name,
      category: p.category,
      code: p.productCode,
      price: p.price,
    });
  }

  for (const pur of purchases) {
    for (const it of pur.items) {
      const key = normalizeStockKey(it.productName);
      if (!key) continue;
      if (!itemMap.has(key)) {
        itemMap.set(key, {
          id: it.productId || `custom-${key}`,
          name: (it.productName || "").trim(),
          category: it.category || "General Supplies",
          price: Number(it.salePrice) || Math.round((Number(it.costRate) || 0) * 1.25),
        });
      }
    }
  }

  const summaries: StockSummaryItem[] = [];

  for (const item of itemMap.values()) {
    const stock = calculateItemStock(item.id, item.name, workingState, undefined, accountId);
    const itemNorm = normalizeStockKey(item.name);

    // Calculate weighted average cost from purchases
    let costSum = 0;
    let count = 0;
    for (const pur of purchases) {
      for (const it of pur.items) {
        if (isSameStockItemServer(item.id, itemNorm, it.productId, it.productName)) {
          costSum += Number(it.costRate) || 0;
          count++;
        }
      }
    }
    const unitCost = count > 0 ? Math.round(costSum / count) : Math.round(item.price * 0.78);

    summaries.push({
      productId: item.id,
      productName: item.name,
      productCode: item.code,
      category: item.category,
      totalPurchased: stock.totalPurchased,
      totalSold: stock.totalSold,
      totalReturned: stock.totalReturned,
      availableStock: stock.availableStock,
      currentStock: stock.availableStock,
      hasPurchaseRecord: stock.hasPurchaseRecord,
      unitCost,
      salePrice: item.price,
      stockValueCost: stock.availableStock * unitCost,
      stockValueRetail: stock.availableStock * item.price,
      status: stock.status,
    });
  }

  return summaries;
}

// Atomically validate and save a Sale Order
export async function saveOrderAtomic(
  order: Order,
  accountId: string = DEFAULT_ACCOUNT_ID
): Promise<{ order: Order; stockSummaries: StockSummaryItem[] }> {
  return runWithLock(async () => {
    const safeId = sanitizeAccountId(accountId);
    const workingState = initStore(safeId);

    if (!order.id) {
      order.id = `ord-${Date.now()}`;
    }

    if (!Array.isArray(order.items) || order.items.length === 0) {
      throw new Error("Sale order must contain at least one item.");
    }

    // Strict validation of each item in the order
    for (const item of order.items) {
      const requestedQty = (Number(item.quantity) || 0) + (Number(item.bon) || 0);
      if (requestedQty <= 0) {
        throw new Error(`Quantity for "${item.productName}" must be greater than 0.`);
      }

      // Calculate stock excluding this order if it is an existing order being updated
      const stock = calculateItemStock(item.productId, item.productName, workingState, order.id, safeId);

      // Rule 2: Only In-Stock Inventory Can Be Sold. Item must have recorded inventory or purchase.
      if (!stock.hasPurchaseRecord) {
        throw new Error(
          `Cannot sell "${item.productName}". No inventory or purchase record exists for this item. An item can only be sold if stock is recorded.`
        );
      }

      // Rule 2: If an item's available quantity is 0, the sale must be blocked.
      if (stock.availableStock <= 0) {
        throw new Error(
          `Insufficient stock. Available quantity: 0. "${item.productName}" is currently out of stock.`
        );
      }

      // Rule 3: Sales Quantity Validation. Sale quantity must never be greater than available stock.
      if (requestedQty > stock.availableStock) {
        throw new Error(
          `Insufficient stock. Available quantity: ${stock.availableStock}`
        );
      }
    }

    // All items passed validation! Atomically save to store
    const existingIndex = workingState.orders.findIndex((o) => o.id === order.id);
    const updatedOrder = {
      ...order,
      updatedAt: new Date().toISOString(),
      createdAt: order.createdAt || new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      workingState.orders[existingIndex] = updatedOrder;
    } else {
      workingState.orders = [updatedOrder, ...workingState.orders];
    }

    persistStoreToDisk(safeId, workingState);

    return {
      order: updatedOrder,
      stockSummaries: getStockSummaries(safeId),
    };
  });
}

// Atomically save a Purchase Order (Increases available stock immediately)
export async function savePurchaseAtomic(
  purchase: PurchaseOrder,
  accountId: string = DEFAULT_ACCOUNT_ID
): Promise<{ purchase: PurchaseOrder; stockSummaries: StockSummaryItem[] }> {
  return runWithLock(async () => {
    const safeId = sanitizeAccountId(accountId);
    const workingState = initStore(safeId);

    if (!purchase.id) {
      purchase.id = `pur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    }

    if (!Array.isArray(purchase.items) || purchase.items.length === 0) {
      throw new Error("Purchase order must contain at least one item.");
    }

    for (const it of purchase.items) {
      const qty = Number(it.quantity) || 0;
      if (qty <= 0) {
        throw new Error(`Purchase quantity for "${it.productName}" must be greater than 0.`);
      }
    }

    const existingIndex = workingState.purchases.findIndex((p) => p.id === purchase.id);
    const updatedPurchase = {
      ...purchase,
      updatedAt: new Date().toISOString(),
      createdAt: purchase.createdAt || new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      workingState.purchases[existingIndex] = updatedPurchase;
    } else {
      workingState.purchases = [updatedPurchase, ...workingState.purchases];
    }

    persistStoreToDisk(safeId, workingState);

    return {
      purchase: updatedPurchase,
      stockSummaries: getStockSummaries(safeId),
    };
  });
}

// Atomically delete a Sale Order
export async function deleteOrderAtomic(
  orderId: string,
  accountId: string = DEFAULT_ACCOUNT_ID
): Promise<{ stockSummaries: StockSummaryItem[] }> {
  return runWithLock(async () => {
    const safeId = sanitizeAccountId(accountId);
    const workingState = initStore(safeId);
    workingState.orders = workingState.orders.filter((o) => o.id !== orderId);
    persistStoreToDisk(safeId, workingState);
    return { stockSummaries: getStockSummaries(safeId) };
  });
}

// Atomically delete a Purchase Order (with check to ensure it doesn't cause negative stock for sold items)
export async function deletePurchaseAtomic(
  purchaseId: string,
  accountId: string = DEFAULT_ACCOUNT_ID
): Promise<{ stockSummaries: StockSummaryItem[] }> {
  return runWithLock(async () => {
    const safeId = sanitizeAccountId(accountId);
    const workingState = initStore(safeId);

    const target = workingState.purchases.find((p) => p.id === purchaseId);
    if (!target) {
      return { stockSummaries: getStockSummaries(safeId) };
    }

    // Check if removing this purchase would result in negative available stock for any item
    const testPurchases = workingState.purchases.filter((p) => p.id !== purchaseId);
    const testState: DBState = {
      ...workingState,
      purchases: testPurchases,
    };

    for (const it of target.items) {
      const stock = calculateItemStock(it.productId, it.productName, testState, undefined, safeId);
      if (stock.availableStock < 0 || (stock.totalSold > 0 && stock.totalPurchased < stock.totalSold)) {
        throw new Error(
          `Cannot delete purchase "${target.purchaseNumber}". Items have already been sold in customer orders. Deleting this purchase would cause negative inventory.`
        );
      }
    }

    workingState.purchases = testPurchases;
    persistStoreToDisk(safeId, workingState);
    return { stockSummaries: getStockSummaries(safeId) };
  });
}

// Atomically save or update a Stock Adjustment
export async function saveStockAdjustmentAtomic(
  adjustment: StockAdjustment,
  accountId: string = DEFAULT_ACCOUNT_ID
): Promise<{ adjustment: StockAdjustment; stockSummaries: StockSummaryItem[] }> {
  return runWithLock(async () => {
    const safeId = sanitizeAccountId(accountId);
    const workingState = initStore(safeId);

    if (!adjustment.productId && !adjustment.productName) {
      throw new Error("Product is required for stock adjustment.");
    }
    if ((Number(adjustment.quantity) || 0) <= 0) {
      throw new Error("Adjustment quantity must be greater than 0.");
    }

    const updatedAdj: StockAdjustment = {
      ...adjustment,
      updatedAt: new Date().toISOString(),
      createdAt: adjustment.createdAt || new Date().toISOString(),
    };

    const existingIndex = (workingState.stockAdjustments || []).findIndex((a) => a.id === adjustment.id);
    if (existingIndex >= 0) {
      workingState.stockAdjustments[existingIndex] = updatedAdj;
    } else {
      workingState.stockAdjustments = [updatedAdj, ...(workingState.stockAdjustments || [])];
    }

    persistStoreToDisk(safeId, workingState);
    return { adjustment: updatedAdj, stockSummaries: getStockSummaries(safeId) };
  });
}

// Atomically delete a Stock Adjustment
export async function deleteStockAdjustmentAtomic(
  adjId: string,
  accountId: string = DEFAULT_ACCOUNT_ID
): Promise<{ stockSummaries: StockSummaryItem[] }> {
  return runWithLock(async () => {
    const safeId = sanitizeAccountId(accountId);
    const workingState = initStore(safeId);
    workingState.stockAdjustments = (workingState.stockAdjustments || []).filter((a) => a.id !== adjId);
    persistStoreToDisk(safeId, workingState);
    return { stockSummaries: getStockSummaries(safeId) };
  });
}

// Delete account store file if non-default
export async function deleteAccountStoreAtomic(accountId: string): Promise<void> {
  return runWithLock(async () => {
    const safeId = sanitizeAccountId(accountId);
    if (safeId === DEFAULT_ACCOUNT_ID) return;
    accountStates.delete(safeId);
    initializedAccounts.delete(safeId);
    const dbFile = getDbFileForAccount(safeId);
    if (fs.existsSync(dbFile)) {
      fs.unlinkSync(dbFile);
    }
  });
}

// Access current state
export function getStoreState(accountId: string = DEFAULT_ACCOUNT_ID): DBState {
  return initStore(accountId);
}
