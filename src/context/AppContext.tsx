import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import {
  Customer,
  Expense,
  Investor,
  MonthlyProfitDistribution,
  Order,
  OrderItem,
  PdfTemplateId,
  PharmacySettings,
  PriceListVersion,
  Product,
  SaleDocumentType,
  SaleDocumentAutoMode,
  PurchaseOrder,
  PurchaseItem,
  ReturnRecord,
  StockSummaryItem,
  Quotation,
  QuotationItem,
  StockAdjustment,
  StockAdjustmentType,
  StockAdjustmentReason,
  ProductHistoryEntry,
  RecoveryRecord,
  RecoveryOrderDeduction,
  DistributionAccount,
  AccountBusinessType,
  NewAccountTemplateMode,
  AccountSummaryStats,
} from "../types";
import { generateNextProductCode, sanitizeProductsWithCodes } from "../utils/productCodeGenerator";
import {
  DEFAULT_SETTINGS,
  INITIAL_PRICE_LIST_VERSION,
  INITIAL_PRODUCTS_V1,
  INITIAL_PURCHASES,
  INITIAL_ORDERS,
  INITIAL_RETURNS,
  INITIAL_CUSTOMERS,
  INITIAL_EXPENSES,
  INITIAL_INVESTORS,
  INITIAL_DISTRIBUTIONS,
  INITIAL_QUOTATIONS,
  INITIAL_STOCK_ADJUSTMENTS,
  INITIAL_RECOVERIES,
} from "../data/defaultData";
import { convertRupeesToWords } from "../utils/numberToWords";
import { findMatchingProducts } from "../utils/fuzzyMatch";
import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  AuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import {
  auth,
  db,
  githubProvider,
  googleProvider,
  handleFirestoreError,
  microsoftProvider,
  OperationType,
} from "../firebase";
import {
  ALL_DATASET_KEYS,
  CloudAccountDataset,
  CloudRestoreBundle,
  DatasetKey,
  deleteAllUserCloudData,
  fetchCloudState,
  syncUserProfileAndWorkspaces,
} from "../services/cloudSyncService";

export interface CloudAuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
  providerId: string;
}

interface NativeGoogleAuthPlugin {
  signIn(options?: { webClientId?: string }): Promise<{
    idToken: string;
    email?: string;
    displayName?: string;
    photoUrl?: string;
  }>;
  signOut(options?: { webClientId?: string }): Promise<void>;
}

const NativeGoogleAuth = registerPlugin<NativeGoogleAuthPlugin>("NativeGoogleAuth");

export type CloudSyncStatus = "idle" | "syncing" | "synced" | "offline" | "error";

interface AppContextType {
  settings: PharmacySettings;
  updateSettings: (newSettings: Partial<PharmacySettings>) => void;
  priceListVersions: PriceListVersion[];
  activeVersionId: string;
  setActiveVersionId: (id: string) => void;
  currentProducts: Product[];
  saveNewPriceListVersion: (
    versionName: string,
    products: Array<{ name: string; category: string; price: number; productCode?: string }>,
    sourceFileName?: string,
    notes?: string
  ) => PriceListVersion;
  addProductToMaster: (product: Omit<Product, "id" | "createdAt" | "updatedAt" | "sourcePriceListVersion" | "normalizedName">) => void;
  updateProductInMaster: (productId: string, updates: Partial<Product>) => void;
  deleteProductFromMaster: (productId: string) => void;
  generateProductCode: (categoryOrProducts?: any, category?: string) => string;
  getProductMovementHistory: (productIdOrName: string) => ProductHistoryEntry[];
  
  // Orders / Sales
  orders: Order[];
  saveOrder: (order: Order) => { success: boolean; order?: Order; error?: string };
  duplicateOrder: (orderId: string) => Order | null;
  loadOrderIntoDraft: (order: Order) => void;
  loadPreviousInvoiceIntoNewOrder: (
    orderNumberOrId: string,
    mode?: "replace" | "append"
  ) => {
    success: boolean;
    sourceOrder?: Order;
    lowStockWarnings?: Array<{
      productName: string;
      requested: number;
      available: number;
      hasPurchaseRecord: boolean;
    }>;
    error?: string;
  };
  deleteOrder: (orderId: string) => void;
  deleteMultipleOrders: (orderIds: string[]) => void;
  recordOrderPayment: (orderId: string, amount: number, method?: string, notes?: string) => void;
  updateOrderPayment: (
    orderId: string,
    updates: {
      paymentStatus?: "Paid" | "Partial" | "Unpaid";
      paidAmount?: number;
      paymentMethod?: "Cash" | "Bank Transfer" | "Cheque" | "Credit / Pay Later" | "Online / Card";
      dueDate?: string;
      paymentNotes?: string;
    }
  ) => void;
  draftOrder: Order;
  setDraftOrder: React.Dispatch<React.SetStateAction<Order>>;
  saleDocSelectionMode: SaleDocumentAutoMode;
  setSaleDocSelectionMode: (mode: SaleDocumentAutoMode) => void;
  setDraftDocumentType: (docType: SaleDocumentType) => void;
  syncDraftAutoDocType: (overrideDraft?: Order) => void;
  updateOrderDocumentMeta: (
    orderId: string,
    updates: Partial<Pick<Order, "documentType" | "pdfTemplate" | "status">>
  ) => Order | null;
  resetDraftOrder: () => void;
  addItemToDraft: (productName: string, rate: number, quantity: number, productId?: string) => { success: boolean; error?: string };
  updateDraftItem: (itemId: string, updates: Partial<OrderItem>) => { success: boolean; error?: string };
  removeDraftItem: (itemId: string) => void;
  deleteMultipleDraftItems: (itemIds: string[]) => void;
  
  // Purchases
  purchases: PurchaseOrder[];
  savePurchase: (purchase: PurchaseOrder) => { success: boolean; error?: string };
  deletePurchase: (purchaseId: string) => void;
  deleteMultiplePurchases: (purchaseIds: string[]) => void;
  generateNextPurchaseNumber: () => string;

  // Returns (Sale & Purchase Returns)
  returns: ReturnRecord[];
  saveReturn: (record: ReturnRecord) => void;
  deleteReturn: (returnId: string) => void;
  deleteMultipleReturns: (returnIds: string[]) => void;
  generateNextReturnNumber: () => string;
  preselectedReturnOrderNumber: string | null;
  setPreselectedReturnOrderNumber: (orderNumber: string | null) => void;
  preselectedReturnPurchaseRef: string | null;
  setPreselectedReturnPurchaseRef: (purchaseRef: string | null) => void;

  // Order Calculations
  recalculateOrder: (order: Order) => Order;

  // Stock Summary & Ledger
  getStockSummaries: () => StockSummaryItem[];
  getItemAvailableStock: (
    productId?: string,
    productName?: string,
    excludeOrderId?: string
  ) => {
    availableStock: number;
    totalPurchased: number;
    totalSold: number;
    totalSaleReturns: number;
    totalPurchaseReturns: number;
    totalAdjustedIncrease: number;
    totalAdjustedDecrease: number;
    netAdjusted: number;
    hasPurchaseRecord: boolean;
    status: "In Stock" | "Low Stock" | "Out of Stock";
  };
  zeroOutItemStock: (
    productId: string,
    productName: string,
    reason?: string
  ) => { success: boolean; error?: string };

  // Price List Reset
  resetToDefaultCatalog: () => void;
  deleteMultipleProducts: (productIds: string[]) => void;

  // Customers & Client Directory
  customers: Customer[];
  saveCustomer: (customer: Customer) => void;
  deleteCustomer: (customerId: string) => void;
  deleteMultipleCustomers: (customerIds: string[]) => void;
  getCustomerPendingDues: (customerName: string, excludeOrderId?: string) => number;
  findMatchingCustomers: (query: string) => Customer[];
  startNewOrderWithCustomer: (customer: Customer) => void;
  resetCustomersToDefault: () => void;

  // Daily Expenses & Monthly Reporting
  expenses: Expense[];
  saveExpense: (expense: Expense) => void;
  deleteExpense: (expenseId: string) => void;
  deleteMultipleExpenses: (expenseIds: string[]) => void;
  generateNextExpenseNumber: () => string;
  resetExpensesToDefault: () => void;

  // Investors & Monthly Profit Distribution
  investors: Investor[];
  saveInvestor: (investor: Investor) => void;
  deleteInvestor: (investorId: string) => void;
  resetInvestorsToDefault: () => void;
  distributions: MonthlyProfitDistribution[];
  saveDistribution: (distribution: MonthlyProfitDistribution) => void;
  deleteDistribution: (distributionId: string) => void;

  // Quotations (Estimates & Proforma Invoices)
  quotations: Quotation[];
  saveQuotation: (quotation: Quotation) => void;
  deleteQuotation: (quotationId: string) => void;
  deleteMultipleQuotations: (quotationIds: string[]) => void;
  generateNextQuotationNumber: () => string;
  convertQuotationToOrder: (
    quotationId: string
  ) => { success: boolean; orderId?: string; orderNumber?: string; order?: Order; error?: string };
  convertQuotationToPurchase: (
    quotationId: string,
    options?: {
      supplierName?: string;
      supplierInvoiceNo?: string;
      purchaseDate?: string;
      paymentStatus?: "Paid" | "Credit" | "Partial";
      paymentMethod?: "Cash" | "Bank Transfer" | "Cheque" | "Credit";
      notes?: string;
      items?: PurchaseItem[];
    }
  ) => { success: boolean; purchaseId?: string; purchaseNumber?: string; error?: string };
  loadQuotationIntoDraft: (quotationId: string) => void;
  duplicateQuotation: (quotationId: string) => void;
  resetQuotationsToDefault: () => void;

  // Stock Adjustments (Increase / Decrease Physical Inventory Reconciliation)
  stockAdjustments: StockAdjustment[];
  saveStockAdjustment: (adjustment: StockAdjustment) => { success: boolean; error?: string };
  deleteStockAdjustment: (adjId: string, revertStock?: boolean) => void;
  deleteMultipleStockAdjustments: (adjIds: string[], revertStock?: boolean) => void;
  generateNextAdjustmentNumber: () => string;
  resetStockAdjustmentsToDefault: () => void;

  // Daily Recoveries & Receiving Receipts
  recoveries: RecoveryRecord[];
  saveRecovery: (recovery: RecoveryRecord, applyToLinkedOrder?: boolean) => RecoveryRecord;
  deleteRecovery: (recoveryId: string) => void;
  deleteMultipleRecoveries: (recoveryIds: string[]) => void;
  generateNextReceiptNumber: () => string;
  preselectedRecoveryCustomer: string | null;
  setPreselectedRecoveryCustomer: (customerName: string | null) => void;

  // Database Backup / Restore
  exportDatabaseJson: () => string;
  importDatabaseJson: (jsonStr: string) => boolean;
  selectedPreviewOrder: Order | null;
  setSelectedPreviewOrder: (order: Order | null) => void;
  activeNavTab: string;
  setActiveNavTab: (tab: string) => void;

  // Multi-Account / Multi-Distribution Workspaces
  accounts: DistributionAccount[];
  activeAccountId: string;
  activeAccount: DistributionAccount;
  switchAccount: (accountId: string) => void;
  createAccount: (payload: {
    name: string;
    businessType: AccountBusinessType;
    city?: string;
    phone?: string;
    address?: string;
    salesman?: string;
    notes?: string;
    colorTag?: DistributionAccount["colorTag"];
    templateMode: NewAccountTemplateMode;
    importJsonData?: string;
  }) => { success: boolean; account?: DistributionAccount; error?: string };
  updateAccount: (accountId: string, updates: Partial<DistributionAccount>) => void;
  deleteAccount: (accountId: string) => { success: boolean; error?: string };
  getAccountSummaryStats: (accountId: string) => AccountSummaryStats;
  exportAccountBackupJson: (accountId: string) => string;
  importBackupIntoAccount: (accountId: string, jsonStr: string) => { success: boolean; error?: string };

  // Authentication, Cloud Backup, Cross-Device Restore & Account Deletion
  authUser: CloudAuthUser | null;
  authReady: boolean;
  cloudSyncStatus: CloudSyncStatus;
  lastCloudSyncAt: string | null;
  cloudSyncError: string | null;
  signInWithGoogle: () => Promise<{ success: boolean; error?: string }>;
  signInWithGithub: () => Promise<{ success: boolean; error?: string }>;
  signInWithMicrosoft: () => Promise<{ success: boolean; error?: string }>;
  signInWithEmailPassword: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; needsVerification?: boolean; error?: string }>;
  signUpWithEmailPassword: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{ success: boolean; needsVerification?: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  resendEmailVerification: () => Promise<{ success: boolean; error?: string }>;
  refreshAuthVerification: () => Promise<{ verified: boolean; error?: string }>;
  signOutGoogle: () => Promise<void>;
  syncNowToCloud: () => Promise<{ success: boolean; error?: string }>;
  restoreFromCloud: () => Promise<{ success: boolean; error?: string }>;
  deleteCloudAccountAndData: (
    passwordForReauth?: string
  ) => Promise<{ success: boolean; requiresPasswordReauth?: boolean; error?: string }>;
}

const AppContext = createContext<AppContextType | null>(null);

const SETTINGS_KEY = "ak_pharmacy_settings_v1";
const VERSIONS_KEY = "ak_pharmacy_price_versions_v1";
const ACTIVE_VERSION_KEY = "ak_pharmacy_active_version_v1";
const ORDERS_KEY = "ak_pharmacy_orders_v1";
const PURCHASES_KEY = "ak_pharmacy_purchases_v1";
const RETURNS_KEY = "ak_pharmacy_returns_v1";
const CUSTOMERS_KEY = "ak_pharmacy_customers_v1";
const EXPENSES_KEY = "ak_pharmacy_expenses_v1";
const INVESTORS_KEY = "ak_pharmacy_investors_v1";
const DISTRIBUTIONS_KEY = "ak_pharmacy_distributions_v1";
const QUOTATIONS_KEY = "ak_pharmacy_quotations_v1";
const STOCK_ADJUSTMENTS_KEY = "ak_pharmacy_stock_adjustments_v1";
const RECOVERIES_KEY = "ak_pharmacy_recoveries_v1";
const DB_INITIALIZED_KEY = "ak_pharmacy_db_initialized_v2";
const DATA_SNAPSHOT_KEY = "ak_pharmacy_snapshot_2026_12_12_1643";
const ACCOUNTS_LIST_KEY = "ak_pharmacy_accounts_v1";
const ACTIVE_ACCOUNT_ID_KEY = "ak_pharmacy_active_account_id_v1";
const CLOUD_OWNER_UID_KEY = "ak_pharmacy_cloud_owner_uid_v1";
const CLOUD_PENDING_SYNC_UID_KEY = "ak_pharmacy_cloud_pending_sync_uid_v1";
const CLOUD_LAST_SYNC_AT_KEY = "ak_pharmacy_cloud_last_sync_at_v1";
const SHEET_SLOTS_STORAGE_BASE_KEY = "ak_pharmacy_recovery_sheet_slots_v1";
export const DEFAULT_ACCOUNT_ID = "acc-default";

const getAccountStorageKey = (baseKey: string, accountId: string): string => {
  if (!accountId || accountId === DEFAULT_ACCOUNT_ID) return baseKey;
  return `${baseKey}__${accountId}`;
};

const ACCOUNT_DATA_KEYS = [
  SETTINGS_KEY,
  VERSIONS_KEY,
  ACTIVE_VERSION_KEY,
  ORDERS_KEY,
  PURCHASES_KEY,
  RETURNS_KEY,
  CUSTOMERS_KEY,
  EXPENSES_KEY,
  INVESTORS_KEY,
  DISTRIBUTIONS_KEY,
  QUOTATIONS_KEY,
  STOCK_ADJUSTMENTS_KEY,
  RECOVERIES_KEY,
  DB_INITIALIZED_KEY,
];

const normalizeStockKey = (val?: string): string =>
  (val || "")
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const formatRealDocSeq = (seq: number): string =>
  String(Math.max(1, Math.floor(seq))).padStart(3, "0");

const extractTrailingSeq = (val?: string): number | null => {
  const trimmed = (val || "").trim();
  if (!trimmed) return null;
  const m = trimmed.match(/(\d+)$/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return !isNaN(n) && n > 0 ? n : null;
};

const INITIAL_ORDER_SEQ_BY_ID = new Map<string, number>(
  INITIAL_ORDERS.map((o) => [o.id, extractTrailingSeq(o.orderNumber) || 1])
);
const INITIAL_PURCHASE_SEQ_BY_ID = new Map<string, number>(
  INITIAL_PURCHASES.map((p) => [p.id, extractTrailingSeq(p.purchaseNumber) || 1])
);
const INITIAL_QUOTATION_SEQ_BY_ID = new Map<string, number>(
  INITIAL_QUOTATIONS.map((q) => [q.id, extractTrailingSeq(q.quotationNumber) || 1])
);

const isSyntheticSixDigitDocNum = (n: number): boolean => n >= 485000 && n <= 485999;

const getNextNumericDocNumber = (existingNumbers: Array<string | undefined>): string => {
  let maxNum = 0;
  existingNumbers.forEach((val) => {
    const trimmed = (val || "").trim();
    if (!trimmed) return;
    if (/^\d+$/.test(trimmed)) {
      const n = parseInt(trimmed, 10);
      if (!isNaN(n) && !isSyntheticSixDigitDocNum(n) && n > maxNum) {
        maxNum = n;
      }
    } else {
      const m = trimmed.match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!isNaN(n) && !isSyntheticSixDigitDocNum(n) && n > maxNum) {
          maxNum = n;
        }
      }
    }
  });
  return formatRealDocSeq(maxNum + 1);
};

export const resolveAutoSaleDocumentType = (
  orderLike: Partial<Order>,
  mode: SaleDocumentAutoMode = "auto"
): SaleDocumentType => {
  if (mode === "bill") return "bill";
  if (mode === "invoice") return "invoice";
  const hasRegisteredDetails = Boolean(
    (orderLike.customerCode || "").trim() ||
      (orderLike.customerLicenseNo || "").trim() ||
      (orderLike.customerNtn || "").trim()
  );
  const hasCreditOrPending =
    (Number(orderLike.previousPendingAmount) || 0) > 0 ||
    orderLike.paymentStatus === "Partial" ||
    orderLike.paymentStatus === "Unpaid" ||
    (Boolean(orderLike.paymentMethod) && orderLike.paymentMethod !== "Cash");
  return hasRegisteredDetails || hasCreditOrPending ? "invoice" : "bill";
};

export const resolveTemplateForDocType = (
  docType: SaleDocumentType,
  preferredTemplate?: PdfTemplateId
): PdfTemplateId => {
  if (docType === "bill") return "thermal_bill";
  return preferredTemplate && preferredTemplate !== "thermal_bill"
    ? preferredTemplate
    : "nafees_ak";
};

const safeSetStorage = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn(`Storage write skipped/failed for ${key}:`, err);
  }
};

const safeRemoveStorage = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
};

const syncBundledSnapshotIfNeeded = (): void => {
  try {
    if (localStorage.getItem(DATA_SNAPSHOT_KEY) === "applied") return;

    let mergedSettings: PharmacySettings = { ...DEFAULT_SETTINGS };
    try {
      const prevRaw = localStorage.getItem(SETTINGS_KEY);
      if (prevRaw) {
        const prev = JSON.parse(prevRaw);
        if (prev?.logoUrl && !mergedSettings.logoUrl) mergedSettings.logoUrl = prev.logoUrl;
        if (prev?.signatureUrl && !mergedSettings.signatureUrl) mergedSettings.signatureUrl = prev.signatureUrl;
      }
    } catch {
      // ignore
    }

    safeSetStorage(SETTINGS_KEY, JSON.stringify(mergedSettings));
    safeSetStorage(VERSIONS_KEY, JSON.stringify([INITIAL_PRICE_LIST_VERSION]));
    safeSetStorage(ACTIVE_VERSION_KEY, INITIAL_PRICE_LIST_VERSION.id);
    safeSetStorage(ORDERS_KEY, JSON.stringify(INITIAL_ORDERS));
    safeSetStorage(PURCHASES_KEY, JSON.stringify(INITIAL_PURCHASES));
    safeSetStorage(RETURNS_KEY, JSON.stringify(INITIAL_RETURNS));
    safeSetStorage(CUSTOMERS_KEY, JSON.stringify(INITIAL_CUSTOMERS));
    safeSetStorage(EXPENSES_KEY, JSON.stringify(INITIAL_EXPENSES));
    safeSetStorage(INVESTORS_KEY, JSON.stringify(INITIAL_INVESTORS));
    safeSetStorage(DISTRIBUTIONS_KEY, JSON.stringify(INITIAL_DISTRIBUTIONS));
    safeSetStorage(QUOTATIONS_KEY, JSON.stringify(INITIAL_QUOTATIONS));
    safeSetStorage(STOCK_ADJUSTMENTS_KEY, JSON.stringify(INITIAL_STOCK_ADJUSTMENTS));
    safeSetStorage(RECOVERIES_KEY, JSON.stringify(INITIAL_RECOVERIES));
    safeSetStorage(DB_INITIALIZED_KEY, "true");
    safeSetStorage(DATA_SNAPSHOT_KEY, "applied");
  } catch (err) {
    console.warn("Bundled data snapshot sync skipped:", err);
  }
};

const buildDefaultAccountRecord = (): DistributionAccount => {
  let pharmacyName = DEFAULT_SETTINGS.pharmacyName.trim() || "Al Barkat distribution";
  let address = DEFAULT_SETTINGS.address;
  let phone = DEFAULT_SETTINGS.phone;
  let salesman = DEFAULT_SETTINGS.defaultSalesman;
  try {
    const rawSettings = localStorage.getItem(SETTINGS_KEY);
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings);
      if (parsed?.pharmacyName?.trim()) pharmacyName = parsed.pharmacyName.trim();
      if (parsed?.address) address = parsed.address;
      if (parsed?.phone) phone = parsed.phone;
      if (parsed?.defaultSalesman) salesman = parsed.defaultSalesman;
    }
  } catch {
    // ignore
  }
  const now = new Date().toISOString();
  return {
    id: DEFAULT_ACCOUNT_ID,
    name: pharmacyName,
    businessType: "Distribution",
    city: "Chichawatni / Sahiwal",
    address,
    phone,
    salesman,
    colorTag: "blue",
    isDefault: true,
    createdAt: "2026-08-01T08:00:00.000Z",
    updatedAt: now,
  };
};

interface AccountDataset {
  settings: PharmacySettings;
  priceListVersions: PriceListVersion[];
  activeVersionId: string;
  orders: Order[];
  purchases: PurchaseOrder[];
  returns: ReturnRecord[];
  customers: Customer[];
  expenses: Expense[];
  investors: Investor[];
  distributions: MonthlyProfitDistribution[];
  quotations: Quotation[];
  stockAdjustments: StockAdjustment[];
  recoveries: RecoveryRecord[];
}

const loadAccountDatasetFromStorage = (accountId: string): AccountDataset => {
  const isDefault = accountId === DEFAULT_ACCOUNT_ID;
  const k = (base: string) => getAccountStorageKey(base, accountId);

  let alreadyInit = false;
  try {
    alreadyInit = localStorage.getItem(k(DB_INITIALIZED_KEY)) === "true";
  } catch {
    alreadyInit = false;
  }

  let settings: PharmacySettings = isDefault
    ? { ...DEFAULT_SETTINGS }
    : {
        ...DEFAULT_SETTINGS,
        pharmacyName: "New Distribution",
        address: "",
        phone: "",
        licenseNo: "",
        ntn: "",
        logoUrl: undefined,
        signatureUrl: undefined,
      };
  try {
    const saved = localStorage.getItem(k(SETTINGS_KEY));
    if (saved) {
      const parsed = JSON.parse(saved);
      if (!parsed.footerRemarks || parsed.footerRemarks === "ORDER — AVAILABILITY FOR 30 DAYS") {
        parsed.footerRemarks = DEFAULT_SETTINGS.footerRemarks;
      }
      settings = { ...settings, ...parsed };
    }
  } catch {
    // ignore
  }

  let priceListVersions: PriceListVersion[] = isDefault
    ? [
        {
          ...INITIAL_PRICE_LIST_VERSION,
          products: sanitizeProductsWithCodes(INITIAL_PRODUCTS_V1),
        },
      ]
    : [
        {
          id: "ver-1",
          versionName: "Price List v1",
          versionNumber: 1,
          effectiveDate: new Date().toISOString().split("T")[0],
          isCurrent: true,
          itemCount: 0,
          notes: "Workspace inventory price list",
          products: [],
        },
      ];
  try {
    const saved = localStorage.getItem(k(VERSIONS_KEY));
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        priceListVersions = parsed.map((v: PriceListVersion) => ({
          ...v,
          products: sanitizeProductsWithCodes(v.products || []),
        }));
      }
    }
  } catch {
    // ignore
  }

  let activeVersionId = priceListVersions.find((v) => v.isCurrent)?.id || priceListVersions[0]?.id || "ver-1";
  try {
    const savedId = localStorage.getItem(k(ACTIVE_VERSION_KEY));
    if (savedId && priceListVersions.some((v) => v.id === savedId)) {
      activeVersionId = savedId;
    }
  } catch {
    // ignore
  }

  const readArray = <T,>(baseKey: string, defaultFallback: T[]): T[] => {
    try {
      const saved = localStorage.getItem(k(baseKey));
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    if (!isDefault || alreadyInit) return [];
    return defaultFallback;
  };

  const rawDataset: AccountDataset = {
    settings,
    priceListVersions,
    activeVersionId,
    orders: readArray<Order>(ORDERS_KEY, INITIAL_ORDERS),
    purchases: readArray<PurchaseOrder>(PURCHASES_KEY, INITIAL_PURCHASES),
    returns: readArray<ReturnRecord>(RETURNS_KEY, INITIAL_RETURNS),
    customers: readArray<Customer>(CUSTOMERS_KEY, isDefault ? INITIAL_CUSTOMERS : []),
    expenses: readArray<Expense>(EXPENSES_KEY, isDefault ? INITIAL_EXPENSES : []),
    investors: readArray<Investor>(INVESTORS_KEY, isDefault ? INITIAL_INVESTORS : []),
    distributions: readArray<MonthlyProfitDistribution>(DISTRIBUTIONS_KEY, isDefault ? INITIAL_DISTRIBUTIONS : []),
    quotations: readArray<Quotation>(QUOTATIONS_KEY, INITIAL_QUOTATIONS),
    stockAdjustments: readArray<StockAdjustment>(STOCK_ADJUSTMENTS_KEY, INITIAL_STOCK_ADJUSTMENTS),
    recoveries: readArray<RecoveryRecord>(RECOVERIES_KEY, INITIAL_RECOVERIES),
  };

  return normalizeAccountDatasetDocNumbers(rawDataset);
};

const normalizeRealSeqGroup = <T,>(
  items: T[],
  getId: (item: T) => string,
  getNum: (item: T) => string | undefined,
  legacyRegex: RegExp,
  initialSeqById: Map<string, number>
): { map: Map<string, string>; idToNum: Map<string, string> } => {
  const map = new Map<string, string>();
  const idToNum = new Map<string, string>();
  const used = new Set<number>();
  const syntheticEntries: Array<{ id: string; raw: string; syntheticVal: number }> = [];

  items.forEach((item) => {
    const id = getId(item);
    const raw = (getNum(item) || "").trim();
    if (!raw) return;

    const legacyMatch = raw.match(legacyRegex);
    if (legacyMatch) {
      const seq = parseInt(legacyMatch[legacyMatch.length - 1], 10);
      if (!isNaN(seq) && seq > 0) {
        used.add(seq);
        const formatted = formatRealDocSeq(seq);
        map.set(raw, formatted);
        idToNum.set(id, formatted);
        return;
      }
    }

    if (/^\d+$/.test(raw)) {
      const n = parseInt(raw, 10);
      if (isSyntheticSixDigitDocNum(n)) {
        const origSeq = initialSeqById.get(id);
        if (origSeq && origSeq > 0) {
          used.add(origSeq);
          const formatted = formatRealDocSeq(origSeq);
          map.set(raw, formatted);
          idToNum.set(id, formatted);
        } else {
          syntheticEntries.push({ id, raw, syntheticVal: n });
        }
        return;
      }
      if (n > 0) {
        used.add(n);
        const formatted = formatRealDocSeq(n);
        if (formatted !== raw) {
          map.set(raw, formatted);
        }
        idToNum.set(id, formatted);
      }
    }
  });

  if (syntheticEntries.length > 0) {
    let nextSeq = used.size > 0 ? Math.max(...Array.from(used)) + 1 : 1;
    const sortedSynth = [...syntheticEntries].sort((a, b) => a.syntheticVal - b.syntheticVal);
    sortedSynth.forEach(({ id, raw }) => {
      while (used.has(nextSeq)) {
        nextSeq += 1;
      }
      used.add(nextSeq);
      const formatted = formatRealDocSeq(nextSeq);
      map.set(raw, formatted);
      idToNum.set(id, formatted);
      nextSeq += 1;
    });
  }

  return { map, idToNum };
};

const normalizeAccountDatasetDocNumbers = (dataset: AccountDataset): AccountDataset => {
  const orderNorm = normalizeRealSeqGroup(
    dataset.orders || [],
    (o) => o.id,
    (o) => o.orderNumber,
    /^(?:ORD|BILL)-\d{4}-(\d+)$/i,
    INITIAL_ORDER_SEQ_BY_ID
  );
  const purchaseNorm = normalizeRealSeqGroup(
    dataset.purchases || [],
    (p) => p.id,
    (p) => p.purchaseNumber,
    /^PUR-\d{4}-(\d+)$/i,
    INITIAL_PURCHASE_SEQ_BY_ID
  );
  const quotationNorm = normalizeRealSeqGroup(
    dataset.quotations || [],
    (q) => q.id,
    (q) => q.quotationNumber,
    /^QT-\d{4}-(\d+)$/i,
    INITIAL_QUOTATION_SEQ_BY_ID
  );

  if (
    orderNorm.map.size === 0 &&
    purchaseNorm.map.size === 0 &&
    quotationNorm.map.size === 0
  ) {
    return dataset;
  }

  const allMap = new Map<string, string>([
    ...orderNorm.map.entries(),
    ...purchaseNorm.map.entries(),
    ...quotationNorm.map.entries(),
  ]);

  const replaceTokens = (val?: string): string => {
    if (!val) return "";
    let out = val;
    allMap.forEach((nextNum, oldNum) => {
      if (out.includes(oldNum)) {
        out = out.split(oldNum).join(nextNum);
      }
    });
    out = out.replace(/\b(?:ORD|BILL|PUR|QT)-\d{4}-(\d+)\b/gi, (_, digits) => {
      const seq = parseInt(digits, 10) || 1;
      return formatRealDocSeq(seq);
    });
    return out;
  };

  const orders = (dataset.orders || []).map((o) => {
    const mapped = orderNorm.idToNum.get(o.id) || orderNorm.map.get((o.orderNumber || "").trim());
    const docType: SaleDocumentType =
      o.documentType ||
      ((o.orderNumber || "").trim().toUpperCase().startsWith("BILL-") ? "bill" : "invoice");
    return {
      ...o,
      orderNumber: mapped || o.orderNumber,
      documentType: docType,
      pdfTemplate:
        o.pdfTemplate ||
        (docType === "bill" ? "thermal_bill" : dataset.settings.defaultPdfTemplate || "nafees_ak"),
      summaryNo: o.summaryNo ? replaceTokens(o.summaryNo) : o.summaryNo,
      notes: o.notes ? replaceTokens(o.notes) : o.notes,
    };
  });

  const purchases = (dataset.purchases || []).map((p) => {
    const mapped =
      purchaseNorm.idToNum.get(p.id) || purchaseNorm.map.get((p.purchaseNumber || "").trim());
    let supplierInv = p.supplierInvoiceNo || "";
    if (/^QT-/i.test(supplierInv)) {
      supplierInv = replaceTokens(supplierInv).replace(/^QT-QT-/i, "").replace(/^QT-/i, "");
    } else {
      supplierInv = replaceTokens(supplierInv);
    }
    return {
      ...p,
      purchaseNumber: mapped || p.purchaseNumber,
      supplierInvoiceNo: supplierInv,
      notes: p.notes ? replaceTokens(p.notes) : p.notes,
    };
  });

  const quotations = (dataset.quotations || []).map((q) => {
    const mapped =
      quotationNorm.idToNum.get(q.id) || quotationNorm.map.get((q.quotationNumber || "").trim());
    const convOrd = q.convertedOrderId
      ? orders.find((o) => o.id === q.convertedOrderId)?.orderNumber
      : undefined;
    const convPur =
      (q.convertedPurchaseId
        ? purchases.find((p) => p.id === q.convertedPurchaseId)?.purchaseNumber
        : undefined) ||
      (q.convertedPurchaseNumber ? replaceTokens(q.convertedPurchaseNumber) : undefined);
    return {
      ...q,
      quotationNumber: mapped || q.quotationNumber,
      convertedPurchaseNumber: convPur,
      notes: q.notes ? replaceTokens(q.notes) : q.notes,
      ...(convOrd ? { convertedOrderNumber: convOrd } : {}),
    } as Quotation;
  });

  const returns = (dataset.returns || []).map((r) => ({
    ...r,
    referenceNumber: replaceTokens(r.referenceNumber),
    notes: r.notes ? replaceTokens(r.notes) : r.notes,
  }));

  const recoveries = (dataset.recoveries || []).map((rec) => ({
    ...rec,
    appliedOrderDeductions: (rec.appliedOrderDeductions || []).map((d) => ({
      ...d,
      orderNumber: orderNorm.map.get((d.orderNumber || "").trim()) || d.orderNumber,
    })),
  }));

  return {
    ...dataset,
    orders,
    purchases,
    quotations,
    returns,
    recoveries,
  };
};

const writeAccountDatasetToStorage = (accountId: string, data: AccountDataset): void => {
  const k = (base: string) => getAccountStorageKey(base, accountId);
  safeSetStorage(k(SETTINGS_KEY), JSON.stringify(data.settings));
  safeSetStorage(k(VERSIONS_KEY), JSON.stringify(data.priceListVersions));
  safeSetStorage(k(ACTIVE_VERSION_KEY), data.activeVersionId);
  safeSetStorage(k(ORDERS_KEY), JSON.stringify(data.orders));
  safeSetStorage(k(PURCHASES_KEY), JSON.stringify(data.purchases));
  safeSetStorage(k(RETURNS_KEY), JSON.stringify(data.returns));
  safeSetStorage(k(CUSTOMERS_KEY), JSON.stringify(data.customers));
  safeSetStorage(k(EXPENSES_KEY), JSON.stringify(data.expenses));
  safeSetStorage(k(INVESTORS_KEY), JSON.stringify(data.investors));
  safeSetStorage(k(DISTRIBUTIONS_KEY), JSON.stringify(data.distributions));
  safeSetStorage(k(QUOTATIONS_KEY), JSON.stringify(data.quotations));
  safeSetStorage(k(STOCK_ADJUSTMENTS_KEY), JSON.stringify(data.stockAdjustments));
  safeSetStorage(k(RECOVERIES_KEY), JSON.stringify(data.recoveries));
  safeSetStorage(k(DB_INITIALIZED_KEY), "true");
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Ensure latest bundled data snapshot is synced once on startup before reading state
  syncBundledSnapshotIfNeeded();

  // Accounts Registry State
  const [accounts, setAccounts] = useState<DistributionAccount[]>(() => {
    try {
      const saved = localStorage.getItem(ACCOUNTS_LIST_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return [buildDefaultAccountRecord()];
  });

  const [activeAccountId, setActiveAccountId] = useState<string>(() => {
    try {
      const savedId = localStorage.getItem(ACTIVE_ACCOUNT_ID_KEY);
      if (savedId && accounts.some((a) => a.id === savedId)) {
        return savedId;
      }
    } catch {
      // ignore
    }
    return accounts[0]?.id || DEFAULT_ACCOUNT_ID;
  });

  const initialDatasetRef = useRef<AccountDataset | null>(null);
  if (!initialDatasetRef.current) {
    initialDatasetRef.current = loadAccountDatasetFromStorage(activeAccountId);
  }
  const initialDataset = initialDatasetRef.current;

  // Track which account ID the current React state belongs to (prevents cross-account effect writes)
  const loadedAccountIdRef = useRef<string>(activeAccountId);

  // Navigation
  const [activeNavTab, setActiveNavTab] = useState<string>("new-order");
  const [selectedPreviewOrder, setSelectedPreviewOrder] = useState<Order | null>(null);
  const [preselectedRecoveryCustomer, setPreselectedRecoveryCustomer] = useState<string | null>(null);
  const [preselectedReturnOrderNumber, setPreselectedReturnOrderNumber] = useState<string | null>(null);
  const [preselectedReturnPurchaseRef, setPreselectedReturnPurchaseRef] = useState<string | null>(null);

  // Mark active account initialized so baseline demo data never overwrites user deletions/modifications
  useEffect(() => {
    safeSetStorage(getAccountStorageKey(DB_INITIALIZED_KEY, activeAccountId), "true");
  }, [activeAccountId]);

  useEffect(() => {
    safeSetStorage(ACCOUNTS_LIST_KEY, JSON.stringify(accounts));
  }, [accounts]);

  useEffect(() => {
    safeSetStorage(ACTIVE_ACCOUNT_ID_KEY, activeAccountId);
  }, [activeAccountId]);

  const activeAccount =
    accounts.find((a) => a.id === activeAccountId) || accounts[0] || buildDefaultAccountRecord();

  // Scoped Dataset States
  const [settings, setSettings] = useState<PharmacySettings>(initialDataset.settings);
  const [priceListVersions, setPriceListVersions] = useState<PriceListVersion[]>(
    initialDataset.priceListVersions
  );
  const [activeVersionId, setActiveVersionId] = useState<string>(initialDataset.activeVersionId);
  const [orders, setOrders] = useState<Order[]>(initialDataset.orders);
  const [purchases, setPurchases] = useState<PurchaseOrder[]>(initialDataset.purchases);
  const [returns, setReturns] = useState<ReturnRecord[]>(initialDataset.returns);
  const [customers, setCustomers] = useState<Customer[]>(initialDataset.customers);
  const [expenses, setExpenses] = useState<Expense[]>(initialDataset.expenses);
  const [investors, setInvestors] = useState<Investor[]>(initialDataset.investors);
  const [distributions, setDistributions] = useState<MonthlyProfitDistribution[]>(
    initialDataset.distributions
  );
  const [quotations, setQuotations] = useState<Quotation[]>(initialDataset.quotations);
  const [stockAdjustments, setStockAdjustments] = useState<StockAdjustment[]>(
    initialDataset.stockAdjustments
  );
  const [recoveries, setRecoveries] = useState<RecoveryRecord[]>(initialDataset.recoveries);

  // Live refs so consecutive saves within the same render tick never see stale closures
  const priceListVersionsRef = useRef<PriceListVersion[]>(priceListVersions);
  priceListVersionsRef.current = priceListVersions;
  const activeVersionIdRef = useRef<string>(activeVersionId);
  activeVersionIdRef.current = activeVersionId;
  const purchasesRef = useRef<PurchaseOrder[]>(purchases);
  purchasesRef.current = purchases;
  const ordersRef = useRef<Order[]>(orders);
  ordersRef.current = orders;
  const quotationsRef = useRef<Quotation[]>(quotations);
  quotationsRef.current = quotations;
  const returnsRef = useRef<ReturnRecord[]>(returns);
  returnsRef.current = returns;
  const expensesRef = useRef<Expense[]>(expenses);
  expensesRef.current = expenses;
  const stockAdjustmentsRef = useRef<StockAdjustment[]>(stockAdjustments);
  stockAdjustmentsRef.current = stockAdjustments;

  const getNextSequenceNumber = (
    existingNumbers: Array<string | undefined>,
    prefixPrefix: string
  ): string => {
    const year = new Date().getFullYear();
    const prefix = `${prefixPrefix}-${year}-`;
    let maxSeq = existingNumbers.length;
    existingNumbers.forEach((val) => {
      if (val && val.startsWith(prefix)) {
        const parsed = parseInt(val.slice(prefix.length), 10);
        if (!isNaN(parsed) && parsed >= maxSeq) {
          maxSeq = parsed;
        }
      }
    });
    return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
  };

  // Generate Next Order / Bill Number (real 3-digit sequential number: 001, 002, ...)
  const generateNextOrderNumber = (
    currentOrders: Order[],
    _docType: SaleDocumentType = "invoice"
  ): string => getNextNumericDocNumber(currentOrders.map((o) => o.orderNumber));

  // Generate Next Quotation Number
  const generateNextQuotationNumber = (): string =>
    getNextNumericDocNumber(quotationsRef.current.map((q) => q.quotationNumber));

  // Generate Next Purchase Number
  const generateNextPurchaseNumber = (): string =>
    getNextNumericDocNumber(purchasesRef.current.map((p) => p.purchaseNumber));

  // Generate Next Return Number
  const generateNextReturnNumber = (): string =>
    getNextSequenceNumber(returnsRef.current.map((r) => r.returnNumber), "RET");

  // Generate Next Expense Number
  const generateNextExpenseNumber = (): string =>
    getNextSequenceNumber(expensesRef.current.map((e) => e.expenseNumber), "EXP");

  // Generate Next Stock Adjustment Number
  const generateNextAdjustmentNumber = (): string =>
    getNextSequenceNumber(stockAdjustmentsRef.current.map((a) => a.adjustmentNumber), "ADJ");

  // Generate Next Receiving Receipt Number
  const generateNextReceiptNumber = (): string => {
    const year = new Date().getFullYear();
    const prefix = `RCV-${year}-`;
    let maxSeq = recoveries.length;
    recoveries.forEach((r) => {
      if (r.receiptNumber && r.receiptNumber.startsWith(prefix)) {
        const num = parseInt(r.receiptNumber.slice(prefix.length), 10);
        if (!isNaN(num) && num >= maxSeq) {
          maxSeq = num;
        }
      }
    });
    return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
  };

  const [saleDocSelectionMode, setSaleDocSelectionModeState] = useState<SaleDocumentAutoMode>(
    () => initialDataset.settings.defaultSaleDocumentMode || "auto"
  );

  // Draft Order State
  const createBlankDraft = (
    ordersSnapshot?: Order[],
    docTypeOverride?: SaleDocumentType
  ): Order => {
    const today = new Date().toISOString().split("T")[0];
    const activeVer = priceListVersions.find((v) => v.id === activeVersionId) || priceListVersions[0];
    const mode = settings.defaultSaleDocumentMode || "auto";
    const resolvedDocType: SaleDocumentType =
      docTypeOverride ||
      resolveAutoSaleDocumentType({ paymentMethod: "Cash", paymentStatus: "Paid" }, mode);
    const resolvedTemplate = resolveTemplateForDocType(
      resolvedDocType,
      settings.defaultPdfTemplate
    );

    return {
      id: "draft-" + Date.now(),
      orderNumber: generateNextOrderNumber(ordersSnapshot || orders, resolvedDocType),
      documentType: resolvedDocType,
      customerName: "",
      customerCode: "",
      customerAddress: "",
      customerCity: "Sahiwal",
      customerPhone: "",
      customerLicenseNo: "",
      customerNtn: "",
      orderDate: today,
      salesman: settings.defaultSalesman || "ADNAN",
      summaryNo: "",
      notes: "",
      items: [],
      subtotal: 0,
      discount: 0,
      tax: 0,
      advanceTax: 0,
      grandTotal: 0,
      grandTotalInWords: "Rupee Zero",
      paidAmount: 0,
      pendingAmount: 0,
      previousPendingAmount: 0,
      carriedLedgerPending: 0,
      paymentStatus: "Paid",
      paymentMethod: "Cash",
      dueDate: "",
      paymentNotes: "",
      priceListVersion: activeVer ? activeVer.versionName : "Price List v1",
      pdfTemplate: resolvedTemplate,
      status: "Draft",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  };

  const [draftOrder, setDraftOrder] = useState<Order>(() => createBlankDraft());

  // Recalculate order totals whenever items, discount, tax, or previous pending change
  const recalculateOrder = (order: Order): Order => {
    const previousPendingAmount = Number(order.previousPendingAmount) || 0;
    const subtotal = order.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const discount = Number(order.discount) || 0;
    const tax = Number(order.tax) || 0;
    const advanceTax = Number(order.advanceTax) || 0;
    // Pending amount is added directly into the Net Amount / Grand Total
    const grandTotal = Math.max(0, subtotal - discount + tax + advanceTax + previousPendingAmount);
    const grandTotalInWords = convertRupeesToWords(grandTotal);

    // Payment settlement math
    let paymentStatus = order.paymentStatus || "Paid";
    let paidAmount = order.paidAmount !== undefined ? Number(order.paidAmount) : undefined;
    let pendingAmount = order.pendingAmount !== undefined ? Number(order.pendingAmount) : undefined;

    if (paidAmount === undefined && pendingAmount !== undefined) {
      paidAmount = Math.max(0, grandTotal - pendingAmount);
    } else if (paidAmount === undefined && pendingAmount === undefined) {
      if (paymentStatus === "Unpaid") {
        paidAmount = 0;
      } else if (paymentStatus === "Partial") {
        paidAmount = Math.round(grandTotal / 2);
      } else {
        paidAmount = grandTotal;
      }
    }

    paidAmount = Math.min(grandTotal, Math.max(0, Number(paidAmount) || 0));
    pendingAmount = Math.max(0, grandTotal - paidAmount);

    if (grandTotal > 0) {
      if (pendingAmount === 0) {
        paymentStatus = "Paid";
      } else if (paidAmount > 0 && pendingAmount > 0) {
        paymentStatus = "Partial";
      } else if (paidAmount === 0) {
        paymentStatus = "Unpaid";
      }
    } else {
      paymentStatus = "Paid";
    }

    return {
      ...order,
      subtotal,
      discount,
      tax,
      advanceTax,
      previousPendingAmount,
      carriedLedgerPending: Math.min(Number(order.carriedLedgerPending) || 0, previousPendingAmount),
      grandTotal,
      grandTotalInWords,
      paidAmount,
      pendingAmount,
      totalPayable: grandTotal,
      paymentStatus,
      paymentMethod: order.paymentMethod || "Cash",
      updatedAt: new Date().toISOString(),
    };
  };

  // Cloud Sync State & Refs
  const [authUser, setAuthUser] = useState<CloudAuthUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>("idle");
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CLOUD_LAST_SYNC_AT_KEY);
    } catch {
      return null;
    }
  });
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  const firebaseUserRef = useRef<User | null>(null);
  const suppressCloudSyncRef = useRef<boolean>(false);
  const dirtyDatasetsRef = useRef<Map<string, Set<DatasetKey>>>(new Map());
  const syncTimerRef = useRef<number | null>(null);
  const isSyncingRef = useRef<boolean>(false);
  const syncClientIdRef = useRef<string>(
    `client-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );

  // Live snapshot refs for cloud sync access without stale closures
  const accountsRef = useRef<DistributionAccount[]>(accounts);
  accountsRef.current = accounts;
  const activeAccountIdRef = useRef<string>(activeAccountId);
  activeAccountIdRef.current = activeAccountId;
  const settingsRef = useRef<PharmacySettings>(settings);
  settingsRef.current = settings;
  const customersRef = useRef<Customer[]>(customers);
  customersRef.current = customers;
  const investorsRef = useRef<Investor[]>(investors);
  investorsRef.current = investors;
  const distributionsRef = useRef<MonthlyProfitDistribution[]>(distributions);
  distributionsRef.current = distributions;
  const recoveriesRef = useRef<RecoveryRecord[]>(recoveries);
  recoveriesRef.current = recoveries;

  const buildAllWorkspaceSnapshotsForCloud = (): {
    accountsList: DistributionAccount[];
    currentActiveAccountId: string;
    datasetsByAccountId: Record<string, CloudAccountDataset>;
    sheetSlotsByAccountId: Record<string, unknown[]>;
  } => {
    const accountsList = accountsRef.current.length > 0
      ? accountsRef.current
      : [buildDefaultAccountRecord()];
    const currentActiveId = activeAccountIdRef.current || accountsList[0].id;
    const loadedId = loadedAccountIdRef.current;

    const datasetsByAccountId: Record<string, CloudAccountDataset> = {};
    const sheetSlotsByAccountId: Record<string, unknown[]> = {};

    accountsList.forEach((acc) => {
      if (acc.id === loadedId) {
        datasetsByAccountId[acc.id] = {
          settings: settingsRef.current,
          priceListVersions: priceListVersionsRef.current,
          activeVersionId: activeVersionIdRef.current,
          orders: ordersRef.current,
          purchases: purchasesRef.current,
          returns: returnsRef.current,
          customers: customersRef.current,
          expenses: expensesRef.current,
          investors: investorsRef.current,
          distributions: distributionsRef.current,
          quotations: quotationsRef.current,
          stockAdjustments: stockAdjustmentsRef.current,
          recoveries: recoveriesRef.current,
        };
      } else {
        datasetsByAccountId[acc.id] = loadAccountDatasetFromStorage(acc.id);
      }

      try {
        const rawSlots = localStorage.getItem(`${SHEET_SLOTS_STORAGE_BASE_KEY}__${acc.id}`);
        const parsedSlots = rawSlots ? JSON.parse(rawSlots) : [];
        sheetSlotsByAccountId[acc.id] = Array.isArray(parsedSlots) ? parsedSlots : [];
      } catch {
        sheetSlotsByAccountId[acc.id] = [];
      }
    });

    return {
      accountsList,
      currentActiveAccountId: currentActiveId,
      datasetsByAccountId,
      sheetSlotsByAccountId,
    };
  };

  const executeCloudSync = async (forceFull = false): Promise<{ success: boolean; error?: string }> => {
    const user = firebaseUserRef.current;
    if (!user) return { success: false, error: "Not signed in." };
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setCloudSyncStatus("offline");
      safeSetStorage(CLOUD_PENDING_SYNC_UID_KEY, user.uid);
      return { success: false, error: "You are offline. Changes will sync automatically when online." };
    }
    if (isSyncingRef.current) {
      return { success: true };
    }

    isSyncingRef.current = true;
    setCloudSyncStatus("syncing");
    setCloudSyncError(null);

    try {
      const snapshot = buildAllWorkspaceSnapshotsForCloud();
      const dirtyCopy: Map<string, Set<DatasetKey>> | null = forceFull
        ? null
        : new Map<string, Set<DatasetKey>>(
            (Array.from(dirtyDatasetsRef.current.entries()) as Array<[string, Set<DatasetKey>]>).map(
              ([k, v]) => [k, new Set<DatasetKey>(v)]
            )
          );
      dirtyDatasetsRef.current.clear();

      await syncUserProfileAndWorkspaces({
        user,
        accounts: snapshot.accountsList,
        activeAccountId: snapshot.currentActiveAccountId,
        datasetsByAccountId: snapshot.datasetsByAccountId,
        sheetSlotsByAccountId: snapshot.sheetSlotsByAccountId,
        syncClientId: syncClientIdRef.current,
        dirtyMap: dirtyCopy,
      });

      const nowIso = new Date().toISOString();
      safeRemoveStorage(CLOUD_PENDING_SYNC_UID_KEY);
      safeSetStorage(CLOUD_LAST_SYNC_AT_KEY, nowIso);
      setLastCloudSyncAt(nowIso);
      setCloudSyncStatus("synced");
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || "Failed to sync data to cloud.";
      setCloudSyncError(msg);
      setCloudSyncStatus(
        typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "error"
      );
      safeSetStorage(CLOUD_PENDING_SYNC_UID_KEY, user.uid);
      return { success: false, error: msg };
    } finally {
      isSyncingRef.current = false;
      if (dirtyDatasetsRef.current.size > 0 && firebaseUserRef.current) {
        if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = window.setTimeout(() => {
          void executeCloudSync(false);
        }, 1200);
      }
    }
  };

  const markCloudDirty = (accountId: string, datasetKey: DatasetKey) => {
    if (suppressCloudSyncRef.current) return;
    const user = firebaseUserRef.current;
    if (!user) return;

    const existingSet = dirtyDatasetsRef.current.get(accountId) || new Set<DatasetKey>();
    existingSet.add(datasetKey);
    dirtyDatasetsRef.current.set(accountId, existingSet);
    safeSetStorage(CLOUD_PENDING_SYNC_UID_KEY, user.uid);

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setCloudSyncStatus("offline");
      return;
    }

    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      void executeCloudSync(false);
    }, 1200);
  };

  const markCloudWorkspaceAllDirty = (accountId: string) => {
    ALL_DATASET_KEYS.forEach((k) => markCloudDirty(accountId, k));
  };

  const applyCloudBundleToLocalState = (uid: string, bundle: CloudRestoreBundle) => {
    suppressCloudSyncRef.current = true;
    try {
      // Clear any previous local workspace keys so different users never mix
      const oldAccountsRaw = localStorage.getItem(ACCOUNTS_LIST_KEY);
      if (oldAccountsRaw) {
        try {
          const oldAccs = JSON.parse(oldAccountsRaw);
          if (Array.isArray(oldAccs)) {
            oldAccs.forEach((acc: DistributionAccount) => {
              ACCOUNT_DATA_KEYS.forEach((baseKey) => {
                safeRemoveStorage(getAccountStorageKey(baseKey, acc.id));
              });
              safeRemoveStorage(`${SHEET_SLOTS_STORAGE_BASE_KEY}__${acc.id}`);
            });
          }
        } catch {
          // ignore
        }
      }
      ACCOUNT_DATA_KEYS.forEach((baseKey) => {
        safeRemoveStorage(getAccountStorageKey(baseKey, DEFAULT_ACCOUNT_ID));
      });

      const restoredAccounts =
        bundle.accounts.length > 0 ? bundle.accounts : [buildDefaultAccountRecord()];
      const targetActiveId = restoredAccounts.some((a) => a.id === bundle.activeAccountId)
        ? bundle.activeAccountId
        : restoredAccounts[0].id;

      restoredAccounts.forEach((acc) => {
        const rawDs = bundle.datasetsByAccountId[acc.id];
        if (rawDs) {
          const fallbackDs = loadAccountDatasetFromStorage(acc.id);
          const mergedDs: AccountDataset = normalizeAccountDatasetDocNumbers({
            settings: { ...fallbackDs.settings, ...rawDs.settings },
            priceListVersions:
              Array.isArray(rawDs.priceListVersions) && rawDs.priceListVersions.length > 0
                ? rawDs.priceListVersions.map((v) => ({
                    ...v,
                    products: sanitizeProductsWithCodes(v.products || []),
                  }))
                : fallbackDs.priceListVersions,
            activeVersionId: rawDs.activeVersionId || fallbackDs.activeVersionId,
            orders: Array.isArray(rawDs.orders) ? rawDs.orders : [],
            purchases: Array.isArray(rawDs.purchases) ? rawDs.purchases : [],
            returns: Array.isArray(rawDs.returns) ? rawDs.returns : [],
            customers: Array.isArray(rawDs.customers) ? rawDs.customers : [],
            expenses: Array.isArray(rawDs.expenses) ? rawDs.expenses : [],
            investors: Array.isArray(rawDs.investors) ? rawDs.investors : [],
            distributions: Array.isArray(rawDs.distributions) ? rawDs.distributions : [],
            quotations: Array.isArray(rawDs.quotations) ? rawDs.quotations : [],
            stockAdjustments: Array.isArray(rawDs.stockAdjustments) ? rawDs.stockAdjustments : [],
            recoveries: Array.isArray(rawDs.recoveries) ? rawDs.recoveries : [],
          });
          if (
            mergedDs.priceListVersions.length > 0 &&
            !mergedDs.priceListVersions.some((v) => v.id === mergedDs.activeVersionId)
          ) {
            mergedDs.activeVersionId = mergedDs.priceListVersions[0].id;
          }
          writeAccountDatasetToStorage(acc.id, mergedDs);
        }

        const slots = bundle.sheetSlotsByAccountId[acc.id];
        if (Array.isArray(slots)) {
          safeSetStorage(`${SHEET_SLOTS_STORAGE_BASE_KEY}__${acc.id}`, JSON.stringify(slots));
        }
      });

      safeSetStorage(ACCOUNTS_LIST_KEY, JSON.stringify(restoredAccounts));
      safeSetStorage(ACTIVE_ACCOUNT_ID_KEY, targetActiveId);
      safeSetStorage(CLOUD_OWNER_UID_KEY, uid);
      safeSetStorage(DATA_SNAPSHOT_KEY, "applied");
      safeRemoveStorage(CLOUD_PENDING_SYNC_UID_KEY);

      setAccounts(restoredAccounts);
      const activeDs = loadAccountDatasetFromStorage(targetActiveId);
      applyDatasetToActiveState(targetActiveId, activeDs);
    } finally {
      window.setTimeout(() => {
        suppressCloudSyncRef.current = false;
      }, 150);
    }
  };

  const resetLocalSessionToCleanGuest = () => {
    suppressCloudSyncRef.current = true;
    try {
      const existingAccs = accountsRef.current;
      existingAccs.forEach((acc) => {
        ACCOUNT_DATA_KEYS.forEach((baseKey) => {
          safeRemoveStorage(getAccountStorageKey(baseKey, acc.id));
        });
        safeRemoveStorage(`${SHEET_SLOTS_STORAGE_BASE_KEY}__${acc.id}`);
      });
      ACCOUNT_DATA_KEYS.forEach((baseKey) => {
        safeRemoveStorage(getAccountStorageKey(baseKey, DEFAULT_ACCOUNT_ID));
      });
      safeRemoveStorage(ACCOUNTS_LIST_KEY);
      safeRemoveStorage(ACTIVE_ACCOUNT_ID_KEY);
      safeRemoveStorage(CLOUD_OWNER_UID_KEY);
      safeRemoveStorage(CLOUD_PENDING_SYNC_UID_KEY);
      safeRemoveStorage(CLOUD_LAST_SYNC_AT_KEY);
      safeRemoveStorage(DATA_SNAPSHOT_KEY);

      const freshDefaultAcc: DistributionAccount = {
        ...buildDefaultAccountRecord(),
        name: "Pharmacy Workspace",
        address: "",
        phone: "",
        salesman: "Admin",
      };
      const emptyVer: PriceListVersion = {
        id: "ver-1",
        versionName: "Price List v1",
        versionNumber: 1,
        effectiveDate: new Date().toISOString().split("T")[0],
        isCurrent: true,
        itemCount: 0,
        notes: "Fresh signed-out workspace",
        products: [],
      };
      const cleanDataset: AccountDataset = {
        settings: {
          ...DEFAULT_SETTINGS,
          pharmacyName: "Pharmacy Workspace",
          address: "",
          phone: "",
          licenseNo: "",
          ntn: "",
          logoUrl: undefined,
          signatureUrl: undefined,
        },
        priceListVersions: [emptyVer],
        activeVersionId: "ver-1",
        orders: [],
        purchases: [],
        returns: [],
        customers: [],
        expenses: [],
        investors: [],
        distributions: [],
        quotations: [],
        stockAdjustments: [],
        recoveries: [],
      };
      writeAccountDatasetToStorage(DEFAULT_ACCOUNT_ID, cleanDataset);
      safeSetStorage(ACCOUNTS_LIST_KEY, JSON.stringify([freshDefaultAcc]));
      safeSetStorage(ACTIVE_ACCOUNT_ID_KEY, DEFAULT_ACCOUNT_ID);
      safeSetStorage(DATA_SNAPSHOT_KEY, "applied");

      setAccounts([freshDefaultAcc]);
      applyDatasetToActiveState(DEFAULT_ACCOUNT_ID, cleanDataset);
      setLastCloudSyncAt(null);
      setCloudSyncStatus("idle");
      setCloudSyncError(null);
    } finally {
      window.setTimeout(() => {
        suppressCloudSyncRef.current = false;
      }, 150);
    }
  };

  // Initial Mount Guards so first render never fires redundant cloud writes
  const didMountPersistEffectsRef = useRef<boolean>(false);
  useEffect(() => {
    didMountPersistEffectsRef.current = true;
  }, []);

  // Listen to recovery sheet slot updates so custom sheet slots auto-sync to Firestore
  useEffect(() => {
    const handleSlotsUpdated = (ev: Event) => {
      const customEv = ev as CustomEvent<{ accountId?: string }>;
      const targetAccId = customEv.detail?.accountId || activeAccountIdRef.current;
      markCloudDirty(targetAccId, "sheetSlots");
    };
    window.addEventListener("ak_recovery_sheet_slots_updated", handleSlotsUpdated);
    return () => window.removeEventListener("ak_recovery_sheet_slots_updated", handleSlotsUpdated);
  }, []);

  // Online reconnection auto-flush
  useEffect(() => {
    const handleOnline = () => {
      if (firebaseUserRef.current) {
        const pendingUid = localStorage.getItem(CLOUD_PENDING_SYNC_UID_KEY);
        if (pendingUid === firebaseUserRef.current.uid || dirtyDatasetsRef.current.size > 0) {
          void executeCloudSync(pendingUid === firebaseUserRef.current.uid && dirtyDatasetsRef.current.size === 0);
        }
      }
    };
    const handleOffline = () => {
      if (firebaseUserRef.current) {
        setCloudSyncStatus("offline");
      }
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const isUserVerifiedForCloud = (user: User | null): boolean => {
    return Boolean(user && user.emailVerified);
  };

  const toCloudAuthUser = (user: User): CloudAuthUser => {
    const primaryProvider = user.providerData?.[0]?.providerId || "password";
    return {
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || user.email?.split("@")[0] || "User",
      photoURL: user.photoURL || "",
      emailVerified: isUserVerifiedForCloud(user),
      providerId: primaryProvider,
    };
  };

  const formatFirebaseAuthError = (err: any, fallbackMsg: string): string => {
    const code = err?.code || "";
    const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
    const conflictEmail = err?.customData?.email ? ` (${err.customData.email})` : "";
    switch (code) {
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Sign-in window was closed before completing login.";
      case "auth/popup-blocked":
        return "Popup was blocked by your browser. Redirecting to sign-in page instead...";
      case "auth/operation-not-allowed":
        return "This sign-in provider is not enabled yet in Firebase Console Authentication > Sign-in method.";
      case "auth/unauthorized-domain":
        return `Domain "${host}" is not authorized in Firebase Console > Authentication > Settings > Authorized domains.`;
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "No account found for this email/password, or password is incorrect. Create an account first before signing in.";
      case "auth/email-already-in-use":
        return "An account already exists with this email address. Please sign in instead.";
      case "auth/weak-password":
        return "Password should be at least 6 characters long.";
      case "auth/invalid-email":
        return "Please enter a valid email address.";
      case "auth/user-disabled":
        return "This account has been disabled. Please contact your administrator.";
      case "auth/network-request-failed":
        return "Network error. Please check your internet connection and try again.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a few moments before trying again.";
      case "auth/account-exists-with-different-credential":
        return `An account already exists${conflictEmail} using another sign-in method (such as Google or Email). Sign in with that original method first.`;
      default:
        return err?.message || fallbackMsg;
    }
  };

  const initializeCloudForVerifiedUser = async (user: User) => {
    if (!isUserVerifiedForCloud(user)) {
      setCloudSyncStatus("idle");
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setCloudSyncStatus("offline");
      return;
    }

    try {
      setCloudSyncStatus("syncing");
      setCloudSyncError(null);

      const prevOwnerUid = localStorage.getItem(CLOUD_OWNER_UID_KEY);
      const pendingSyncUid = localStorage.getItem(CLOUD_PENDING_SYNC_UID_KEY);
      const cloudBundle = await fetchCloudState(user.uid);

      const hasMeaningfulCloudData =
        cloudBundle.exists &&
        Object.values(cloudBundle.datasetsByAccountId).some(
          (ds) =>
            (ds.orders?.length || 0) > 0 ||
            (ds.purchases?.length || 0) > 0 ||
            (ds.customers?.length || 0) > 0 ||
            (ds.recoveries?.length || 0) > 0 ||
            (ds.priceListVersions || []).some((v) => (v.products?.length || 0) > 0)
        );

      const hasLocalUnsavedWork =
        !prevOwnerUid &&
        (ordersRef.current.length > 0 ||
          purchasesRef.current.length > 0 ||
          customersRef.current.length > 0 ||
          recoveriesRef.current.length > 0);

      if (cloudBundle.exists) {
        if (
          (prevOwnerUid === user.uid && pendingSyncUid === user.uid) ||
          (hasLocalUnsavedWork && !hasMeaningfulCloudData)
        ) {
          safeSetStorage(CLOUD_OWNER_UID_KEY, user.uid);
          await executeCloudSync(true);
        } else {
          applyCloudBundleToLocalState(user.uid, cloudBundle);
          const nowIso = new Date().toISOString();
          safeSetStorage(CLOUD_LAST_SYNC_AT_KEY, nowIso);
          setLastCloudSyncAt(nowIso);
          setCloudSyncStatus("synced");
        }
      } else {
        if (prevOwnerUid && prevOwnerUid !== user.uid) {
          resetLocalSessionToCleanGuest();
        }
        safeSetStorage(CLOUD_OWNER_UID_KEY, user.uid);
        await executeCloudSync(true);
      }
    } catch (err: any) {
      setCloudSyncError(err?.message || "Failed to initialize cloud sync.");
      setCloudSyncStatus("error");
    }
  };

  // Process pending OAuth redirect results (used on Android APK WebView & mobile redirect fallback)
  useEffect(() => {
    if (typeof window === "undefined") return;
    getRedirectResult(auth).catch((err) => {
      if (err?.code) {
        setCloudSyncError(formatFirebaseAuthError(err, "Sign-in redirect could not be completed."));
      }
    });
  }, []);

  // Firebase Auth Listener (All Providers + Automatic Cloud Restore / First-Time Upload)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      firebaseUserRef.current = user;
      if (!user) {
        setAuthUser(null);
        setAuthReady(true);
        setCloudSyncStatus("idle");
        return;
      }

      setAuthUser(toCloudAuthUser(user));
      setAuthReady(true);

      await initializeCloudForVerifiedUser(user);
    });

    return () => unsubscribe();
  }, []);

  // Live Multi-Device Sync Listener on User Root Document
  useEffect(() => {
    if (!authReady || !authUser?.uid || !authUser.emailVerified) return;
    const uid = authUser.uid;
    const userDocPath = `users/${uid}`;
    let initialSnapshotSeen = false;

    const unsubscribe = onSnapshot(
      doc(db, "users", uid),
      (snap) => {
        if (!initialSnapshotSeen) {
          initialSnapshotSeen = true;
          return;
        }
        if (!snap.exists()) return;
        const data = snap.data();
        if (
          data?.lastSyncClientId &&
          data.lastSyncClientId !== syncClientIdRef.current &&
          !isSyncingRef.current
        ) {
          void fetchCloudState(uid)
            .then((bundle) => {
              if (bundle.exists) {
                applyCloudBundleToLocalState(uid, bundle);
                const nowIso = new Date().toISOString();
                safeSetStorage(CLOUD_LAST_SYNC_AT_KEY, nowIso);
                setLastCloudSyncAt(nowIso);
                setCloudSyncStatus("synced");
              }
            })
            .catch((err) => {
              console.warn("Multi-device refresh skipped:", err);
            });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, userDocPath);
      }
    );

    return () => unsubscribe();
  }, [authReady, authUser?.uid, authUser?.emailVerified]);

  const signInWithOAuthProvider = async (
    provider: AuthProvider,
    fallbackLabel: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      setCloudSyncError(null);
      if (Capacitor.isNativePlatform()) {
        await signInWithRedirect(auth, provider);
        return { success: true };
      }
      await signInWithPopup(auth, provider);
      return { success: true };
    } catch (err: any) {
      if (err?.code === "auth/popup-blocked") {
        try {
          await signInWithRedirect(auth, provider);
          return { success: true };
        } catch (redirectErr: any) {
          const redirectMessage = formatFirebaseAuthError(redirectErr, fallbackLabel);
          setCloudSyncError(redirectMessage);
          return { success: false, error: redirectMessage };
        }
      }
      const message = formatFirebaseAuthError(err, fallbackLabel);
      setCloudSyncError(message);
      return { success: false, error: message };
    }
  };

  const signInWithGoogle = async (): Promise<{ success: boolean; error?: string }> => {
    if (Capacitor.isNativePlatform()) {
      try {
        setCloudSyncError(null);
        const nativeRes = await NativeGoogleAuth.signIn({
          webClientId: firebaseConfig.oAuthClientId,
        });
        if (!nativeRes?.idToken) {
          throw new Error("Google Sign-In did not return a valid ID token.");
        }
        const credential = GoogleAuthProvider.credential(nativeRes.idToken);
        await signInWithCredential(auth, credential);
        return { success: true };
      } catch (err: any) {
        const nativeCode = err?.code || "";
        let message = formatFirebaseAuthError(err, "Google Sign-In failed.");
        if (nativeCode === "SIGN_IN_CANCELLED") {
          message = "Google Sign-In was cancelled.";
        } else if (nativeCode === "DEVELOPER_ERROR") {
          message =
            "Google Sign-In requires this APK's SHA-1 fingerprint registered in Firebase Console > Project Settings > Android App (Com.pharmaflow.app).";
        }
        setCloudSyncError(message);
        return { success: false, error: message };
      }
    }
    return signInWithOAuthProvider(googleProvider, "Google Sign-In failed.");
  };

  const signInWithGithub = async (): Promise<{ success: boolean; error?: string }> => {
    return signInWithOAuthProvider(githubProvider, "GitHub Sign-In failed.");
  };

  const signInWithMicrosoft = async (): Promise<{ success: boolean; error?: string }> => {
    return signInWithOAuthProvider(microsoftProvider, "Microsoft Sign-In failed.");
  };

  const signInWithEmailPassword = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; needsVerification?: boolean; error?: string }> => {
    try {
      setCloudSyncError(null);
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!isUserVerifiedForCloud(cred.user)) {
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Avoid rate-limit failure blocking UI notice
        }
        return { success: true, needsVerification: true };
      }
      return { success: true };
    } catch (err: any) {
      const message = formatFirebaseAuthError(err, "Email sign-in failed.");
      setCloudSyncError(message);
      return { success: false, error: message };
    }
  };

  const signUpWithEmailPassword = async (
    email: string,
    password: string,
    displayName?: string
  ): Promise<{ success: boolean; needsVerification?: boolean; error?: string }> => {
    try {
      setCloudSyncError(null);
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName && displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
      }
      await sendEmailVerification(cred.user);
      setAuthUser(toCloudAuthUser(cred.user));
      return { success: true, needsVerification: !cred.user.emailVerified };
    } catch (err: any) {
      const message = formatFirebaseAuthError(err, "Failed to create account.");
      setCloudSyncError(message);
      return { success: false, error: message };
    }
  };

  const sendPasswordReset = async (
    email: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      setCloudSyncError(null);
      await sendPasswordResetEmail(auth, email.trim());
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: formatFirebaseAuthError(err, "Failed to send password reset email."),
      };
    }
  };

  const resendEmailVerification = async (): Promise<{ success: boolean; error?: string }> => {
    const user = auth.currentUser || firebaseUserRef.current;
    if (!user) return { success: false, error: "Not signed in." };
    try {
      await sendEmailVerification(user);
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: formatFirebaseAuthError(err, "Failed to resend verification email."),
      };
    }
  };

  const refreshAuthVerification = async (): Promise<{ verified: boolean; error?: string }> => {
    const user = auth.currentUser || firebaseUserRef.current;
    if (!user) return { verified: false, error: "Not signed in." };
    try {
      await user.reload();
      await user.getIdToken(true);
      const refreshed = auth.currentUser || user;
      firebaseUserRef.current = refreshed;
      setAuthUser(toCloudAuthUser(refreshed));
      const verified = isUserVerifiedForCloud(refreshed);
      if (verified) {
        await initializeCloudForVerifiedUser(refreshed);
      }
      return { verified };
    } catch (err: any) {
      return {
        verified: false,
        error: formatFirebaseAuthError(err, "Could not verify status right now."),
      };
    }
  };

  const signOutGoogle = async (): Promise<void> => {
    try {
      if (
        firebaseUserRef.current &&
        isUserVerifiedForCloud(firebaseUserRef.current) &&
        (dirtyDatasetsRef.current.size > 0 ||
          localStorage.getItem(CLOUD_PENDING_SYNC_UID_KEY) === firebaseUserRef.current.uid) &&
        (typeof navigator === "undefined" || navigator.onLine !== false)
      ) {
        await executeCloudSync(false);
      }
    } catch {
      // Proceed with sign-out cleanly
    }

    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    dirtyDatasetsRef.current.clear();

    if (Capacitor.isNativePlatform()) {
      await NativeGoogleAuth.signOut({
        webClientId: firebaseConfig.oAuthClientId,
      }).catch(() => {});
    }

    await signOut(auth);
    firebaseUserRef.current = null;
    setAuthUser(null);
    resetLocalSessionToCleanGuest();
  };

  const syncNowToCloud = async (): Promise<{ success: boolean; error?: string }> => {
    if (!firebaseUserRef.current) {
      return { success: false, error: "Please sign in first." };
    }
    if (!isUserVerifiedForCloud(firebaseUserRef.current)) {
      return { success: false, error: "Please verify your email address first." };
    }
    return executeCloudSync(true);
  };

  const restoreFromCloud = async (): Promise<{ success: boolean; error?: string }> => {
    const user = firebaseUserRef.current;
    if (!user) {
      return { success: false, error: "Please sign in first." };
    }
    if (!isUserVerifiedForCloud(user)) {
      return { success: false, error: "Please verify your email address first." };
    }
    try {
      setCloudSyncStatus("syncing");
      setCloudSyncError(null);
      const bundle = await fetchCloudState(user.uid);
      if (!bundle.exists) {
        setCloudSyncStatus("synced");
        return {
          success: false,
          error: "No saved cloud backup found yet for this account.",
        };
      }
      applyCloudBundleToLocalState(user.uid, bundle);
      const nowIso = new Date().toISOString();
      safeSetStorage(CLOUD_LAST_SYNC_AT_KEY, nowIso);
      setLastCloudSyncAt(nowIso);
      setCloudSyncStatus("synced");
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || "Failed to restore data from cloud.";
      setCloudSyncError(msg);
      setCloudSyncStatus("error");
      return { success: false, error: msg };
    }
  };

  const deleteCloudAccountAndData = async (
    passwordForReauth?: string
  ): Promise<{ success: boolean; requiresPasswordReauth?: boolean; error?: string }> => {
    const currentUser = auth.currentUser || firebaseUserRef.current;
    if (!currentUser) {
      return { success: false, error: "No signed-in account found." };
    }

    const uid = currentUser.uid;
    try {
      setCloudSyncStatus("syncing");
      setCloudSyncError(null);

      // Reauthenticate up front if password was supplied
      const providerId = currentUser.providerData?.[0]?.providerId || "";
      if (passwordForReauth && providerId === "password" && currentUser.email) {
        const cred = EmailAuthProvider.credential(currentUser.email, passwordForReauth);
        await reauthenticateWithCredential(currentUser, cred);
      }

      // Check native OAuth recency before wiping Firestore docs so deletion never leaves partial state
      const lastSignInMs = currentUser.metadata?.lastSignInTime
        ? new Date(currentUser.metadata.lastSignInTime).getTime()
        : 0;
      const isStaleSession = !lastSignInMs || Date.now() - lastSignInMs > 4 * 60 * 1000;
      if (Capacitor.isNativePlatform() && isStaleSession && providerId !== "password") {
        if (providerId === "google.com") {
          const nativeRes = await NativeGoogleAuth.signIn({
            webClientId: firebaseConfig.oAuthClientId,
          });
          if (!nativeRes?.idToken) {
            setCloudSyncStatus("synced");
            return {
              success: false,
              error: "Google re-verification was cancelled. Account was not deleted.",
            };
          }
          await reauthenticateWithCredential(
            currentUser,
            GoogleAuthProvider.credential(nativeRes.idToken)
          );
        } else {
          setCloudSyncStatus("synced");
          return {
            success: false,
            error: "For security, please Sign Out and Sign In again right now before deleting your account.",
          };
        }
      }

      // 1. Delete all user documents in Firestore first (while auth token is still valid)
      if (isUserVerifiedForCloud(currentUser)) {
        await deleteAllUserCloudData(uid);
      }

      // 2. Delete Firebase Authentication account (reauthenticating with the user's provider if required)
      try {
        await deleteUser(currentUser);
      } catch (authErr: any) {
        if (authErr?.code === "auth/requires-recent-login") {
          if (providerId === "password" && currentUser.email) {
            if (!passwordForReauth) {
              setCloudSyncStatus("synced");
              return {
                success: false,
                requiresPasswordReauth: true,
                error: "Please enter your current password to confirm permanent account deletion.",
              };
            }
            const cred = EmailAuthProvider.credential(currentUser.email, passwordForReauth);
            const credResult = await reauthenticateWithCredential(currentUser, cred);
            if (isUserVerifiedForCloud(credResult.user)) {
              await deleteAllUserCloudData(credResult.user.uid);
            }
            await deleteUser(credResult.user);
          } else if (Capacitor.isNativePlatform() && providerId === "google.com") {
            const nativeRes = await NativeGoogleAuth.signIn({
              webClientId: firebaseConfig.oAuthClientId,
            });
            const credResult = await reauthenticateWithCredential(
              currentUser,
              GoogleAuthProvider.credential(nativeRes.idToken)
            );
            await deleteAllUserCloudData(credResult.user.uid);
            await deleteUser(credResult.user);
          } else if (Capacitor.isNativePlatform()) {
            setCloudSyncStatus("synced");
            return {
              success: false,
              error: "For security, please Sign Out and Sign In again right now before deleting your account.",
            };
          } else if (providerId === "github.com") {
            const credResult = await reauthenticateWithPopup(currentUser, githubProvider);
            await deleteAllUserCloudData(credResult.user.uid);
            await deleteUser(credResult.user);
          } else if (providerId === "microsoft.com") {
            const credResult = await reauthenticateWithPopup(currentUser, microsoftProvider);
            await deleteAllUserCloudData(credResult.user.uid);
            await deleteUser(credResult.user);
          } else {
            const credResult = await reauthenticateWithPopup(currentUser, googleProvider);
            await deleteAllUserCloudData(credResult.user.uid);
            await deleteUser(credResult.user);
          }
        } else {
          throw authErr;
        }
      }

      // 3. Delete local express store accounts if running locally
      for (const acc of accountsRef.current) {
        fetch(`/api/accounts/${encodeURIComponent(acc.id)}`, { method: "DELETE" }).catch(() => {});
      }

      // 4. Wipe local state & sign out cleanly
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      dirtyDatasetsRef.current.clear();
      firebaseUserRef.current = null;
      setAuthUser(null);
      resetLocalSessionToCleanGuest();
      return { success: true };
    } catch (err: any) {
      const code = err?.code || "";
      let message = formatFirebaseAuthError(err, "Failed to delete account.");
      if (code === "auth/popup-closed-by-user") {
        message = "Re-verification window was closed. Please re-verify your login to delete your account.";
      }
      setCloudSyncError(message);
      setCloudSyncStatus("error");
      return { success: false, error: message };
    }
  };

  // Persistence Effects scoped to the active account (protected against cross-account overwrite & QuotaExceededError)
  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(SETTINGS_KEY, activeAccountId), JSON.stringify(settings));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "settings");
  }, [settings, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(VERSIONS_KEY, activeAccountId), JSON.stringify(priceListVersions));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "catalog");
  }, [priceListVersions, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    if (activeVersionId) {
      safeSetStorage(getAccountStorageKey(ACTIVE_VERSION_KEY, activeAccountId), activeVersionId);
      if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "catalog");
    }
  }, [activeVersionId, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(ORDERS_KEY, activeAccountId), JSON.stringify(orders));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "orders");
  }, [orders, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(PURCHASES_KEY, activeAccountId), JSON.stringify(purchases));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "purchases");
  }, [purchases, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(RETURNS_KEY, activeAccountId), JSON.stringify(returns));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "returns");
  }, [returns, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(CUSTOMERS_KEY, activeAccountId), JSON.stringify(customers));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "customers");
  }, [customers, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(EXPENSES_KEY, activeAccountId), JSON.stringify(expenses));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "expenses");
  }, [expenses, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(INVESTORS_KEY, activeAccountId), JSON.stringify(investors));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "investors");
  }, [investors, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(DISTRIBUTIONS_KEY, activeAccountId), JSON.stringify(distributions));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "distributions");
  }, [distributions, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(QUOTATIONS_KEY, activeAccountId), JSON.stringify(quotations));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "quotations");
  }, [quotations, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(STOCK_ADJUSTMENTS_KEY, activeAccountId), JSON.stringify(stockAdjustments));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "stockAdjustments");
  }, [stockAdjustments, activeAccountId]);

  useEffect(() => {
    if (loadedAccountIdRef.current !== activeAccountId) return;
    safeSetStorage(getAccountStorageKey(RECOVERIES_KEY, activeAccountId), JSON.stringify(recoveries));
    if (didMountPersistEffectsRef.current) markCloudDirty(activeAccountId, "recoveries");
  }, [recoveries, activeAccountId]);

  const updateSettings = (newSettings: Partial<PharmacySettings>) => {
    setSettings((prev) => {
      const merged = { ...prev, ...newSettings };
      if (newSettings.defaultSaleDocumentMode) {
        const nextMode = newSettings.defaultSaleDocumentMode;
        setSaleDocSelectionModeState(nextMode);
        setDraftOrder((draftPrev) => {
          if (draftPrev.items.length > 0 || !draftPrev.id?.startsWith("draft-")) return draftPrev;
          const nextDoc = resolveAutoSaleDocumentType(draftPrev, nextMode);
          return {
            ...draftPrev,
            documentType: nextDoc,
            pdfTemplate: resolveTemplateForDocType(nextDoc, merged.defaultPdfTemplate),
          };
        });
      }
      return merged;
    });
  };

  const getApiHeaders = (includeJson = true): Record<string, string> =>
    includeJson
      ? { "Content-Type": "application/json", "x-account-id": loadedAccountIdRef.current }
      : { "x-account-id": loadedAccountIdRef.current };

  // Active Products helper
  const currentActiveVersion = priceListVersions.find((v) => v.id === activeVersionId) || priceListVersions[0];
  const currentProducts = currentActiveVersion?.products ?? [];

  // Add new version of price list
  const saveNewPriceListVersion = (
    versionName: string,
    rawItems: Array<{ name: string; category: string; price: number; productCode?: string }>,
    sourceFileName?: string,
    notes?: string
  ): PriceListVersion => {
    const nextVerNum = priceListVersions.length + 1;
    const finalVerName = versionName.trim() || `Price List v${nextVerNum}`;
    const verId = `ver-${Date.now()}`;

    const newProducts: Product[] = rawItems.map((item, idx) => ({
      id: `prod-${verId}-${idx + 1}`,
      name: item.name.trim(),
      normalizedName: item.name.toLowerCase().trim(),
      category: item.category || "General Supplies",
      price: Number(item.price) || 0,
      productCode: item.productCode || `ITM-${String(idx + 1).padStart(3, "0")}`,
      sourcePriceListVersion: finalVerName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    const newVersion: PriceListVersion = {
      id: verId,
      versionName: finalVerName,
      versionNumber: nextVerNum,
      effectiveDate: new Date().toISOString().split("T")[0],
      isCurrent: true,
      sourceFileName: sourceFileName || "Uploaded_Catalog.pdf",
      itemCount: newProducts.length,
      notes: notes || `Extracted & approved version with ${newProducts.length} items.`,
      products: newProducts,
    };

    setPriceListVersions((prev) => [newVersion, ...prev.map((v) => ({ ...v, isCurrent: false }))]);
    setActiveVersionId(verId);
    return newVersion;
  };

  // Add Product to Current Master Price List (Auto-generates unique product code if empty)
  const addProductToMaster = (productData: Omit<Product, "id" | "createdAt" | "updatedAt" | "sourcePriceListVersion" | "normalizedName">) => {
    const finalCode = (productData.productCode || "").trim() || generateNextProductCode(currentProducts, productData.category);
    const defaultCost = productData.costPrice !== undefined 
      ? Number(productData.costPrice) 
      : Math.round((Number(productData.price) || 0) * 0.78);
    const newProduct: Product = {
      ...productData,
      costPrice: defaultCost,
      productCode: finalCode,
      id: `prod-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      normalizedName: productData.name.toLowerCase().trim(),
      sourcePriceListVersion: currentActiveVersion?.versionName || "Price List v1",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setPriceListVersions((prev) => {
      const targetVerId = prev.some((v) => v.id === activeVersionId) ? activeVersionId : prev[0]?.id;
      return prev.map((ver) => {
        if (ver.id === targetVerId) {
          const updatedProds = [newProduct, ...ver.products];
          return {
            ...ver,
            itemCount: updatedProds.length,
            products: updatedProds,
          };
        }
        return ver;
      });
    });
  };

  // Update Product in Master
  const updateProductInMaster = (productId: string, updates: Partial<Product>) => {
    setPriceListVersions((prev) => {
      const targetVerId = prev.some((v) => v.id === activeVersionId) ? activeVersionId : prev[0]?.id;
      return prev.map((ver) => {
        if (ver.id === targetVerId) {
          const updatedProds = ver.products.map((p) => {
            if (p.id === productId) {
              const finalCode = updates.productCode !== undefined 
                ? (updates.productCode.trim() || p.productCode || generateNextProductCode(ver.products, updates.category || p.category))
                : p.productCode;
              const finalCost = updates.costPrice !== undefined 
                ? Number(updates.costPrice) 
                : (p.costPrice !== undefined ? Number(p.costPrice) : Math.round(p.price * 0.78));
              const updated = { 
                ...p, 
                ...updates, 
                productCode: finalCode, 
                costPrice: finalCost,
                updatedAt: new Date().toISOString() 
              };
              if (updates.name) updated.normalizedName = normalizeStockKey(updates.name);
              return updated;
            }
            return p;
          });
          return { ...ver, products: updatedProds };
        }
        return ver;
      });
    });
  };

  const generateProductCode = (arg1?: any, arg2?: string) => {
    if (Array.isArray(arg1)) {
      return generateNextProductCode(arg1, typeof arg2 === "string" ? arg2 : undefined);
    }
    const category = typeof arg1 === "string" ? arg1 : undefined;
    return generateNextProductCode(currentProducts, category);
  };

  // Delete Product from Master
  const deleteProductFromMaster = (productId: string) => {
    const prodToDelete = currentProducts.find((p) => p.id === productId);
    const prodName = normalizeStockKey(prodToDelete?.name);

    setPriceListVersions((prev) => {
      const targetVerId = prev.some((v) => v.id === activeVersionId) ? activeVersionId : prev[0]?.id;
      return prev.map((ver) => {
        if (ver.id === targetVerId) {
          const updatedProds = ver.products.filter((p) => p.id !== productId);
          return { ...ver, itemCount: updatedProds.length, products: updatedProds };
        }
        return ver;
      });
    });

    // Clean up corresponding purchases so deleted product stock does not linger or resurrect
    setPurchases((prev) =>
      prev
        .map((pur) => ({
          ...pur,
          items: (pur.items || []).filter(
            (it) =>
              it.productId !== productId &&
              (!prodName || normalizeStockKey(it.productName) !== prodName)
          ),
        }))
        .filter((pur) => pur.items.length > 0)
    );

    if (prodToDelete) {
      setStockAdjustments((prev) =>
        prev.filter(
          (adj) =>
            adj.productId !== productId &&
            (!prodName || normalizeStockKey(adj.productName) !== prodName)
        )
      );
    }
  };

  const deleteMultipleProducts = (productIds: string[]) => {
    const prodsToDelete = currentProducts.filter((p) => productIds.includes(p.id));
    const prodNames = prodsToDelete.map((p) => normalizeStockKey(p.name)).filter(Boolean);

    setPriceListVersions((prev) => {
      const targetVerId = prev.some((v) => v.id === activeVersionId) ? activeVersionId : prev[0]?.id;
      return prev.map((ver) => {
        if (ver.id === targetVerId) {
          const updatedProds = ver.products.filter((p) => !productIds.includes(p.id));
          return { ...ver, itemCount: updatedProds.length, products: updatedProds };
        }
        return ver;
      });
    });

    // Clean up corresponding purchases
    setPurchases((prev) =>
      prev
        .map((pur) => ({
          ...pur,
          items: (pur.items || []).filter(
            (it) =>
              !productIds.includes(it.productId) &&
              !prodNames.includes(normalizeStockKey(it.productName))
          ),
        }))
        .filter((pur) => pur.items.length > 0)
    );

    setStockAdjustments((prev) =>
      prev.filter(
        (adj) =>
          !productIds.includes(adj.productId) &&
          !prodNames.includes(normalizeStockKey(adj.productName))
      )
    );
  };

  // Order Draft Management
  const resetDraftOrder = () => {
    setSaleDocSelectionModeState(settings.defaultSaleDocumentMode || "auto");
    setDraftOrder(createBlankDraft(ordersRef.current));
  };

  const setSaleDocSelectionMode = (mode: SaleDocumentAutoMode) => {
    setSaleDocSelectionModeState(mode);
    setDraftOrder((prev) => {
      const nextDoc = resolveAutoSaleDocumentType(prev, mode);
      const nextTpl = resolveTemplateForDocType(nextDoc, settings.defaultPdfTemplate);
      if ((prev.documentType || "invoice") === nextDoc && prev.pdfTemplate === nextTpl) {
        return prev;
      }
      return {
        ...prev,
        documentType: nextDoc,
        pdfTemplate: nextTpl,
      };
    });
  };

  const setDraftDocumentType = (docType: SaleDocumentType) => {
    setSaleDocSelectionModeState(docType);
    setDraftOrder((prev) => {
      const nextTpl = resolveTemplateForDocType(docType, settings.defaultPdfTemplate);
      return {
        ...prev,
        documentType: docType,
        pdfTemplate: nextTpl,
      };
    });
  };

  const syncDraftAutoDocType = (overrideDraft?: Order) => {
    if (saleDocSelectionMode !== "auto") return;
    setDraftOrder((prev) => {
      const target = overrideDraft || prev;
      const autoDoc = resolveAutoSaleDocumentType(target, "auto");
      const nextTpl = resolveTemplateForDocType(autoDoc, settings.defaultPdfTemplate);
      if ((prev.documentType || "invoice") === autoDoc && prev.pdfTemplate === nextTpl) {
        return prev;
      }
      return {
        ...prev,
        documentType: autoDoc,
        pdfTemplate: nextTpl,
      };
    });
  };

  // Active catalog lookup sets to guard against cross-product ID collisions
  const catalogNormSet = new Set(currentProducts.map((p) => normalizeStockKey(p.name)));
  const isSameStockItem = (
    targetId?: string,
    targetNorm?: string,
    candId?: string,
    candName?: string
  ): boolean => {
    const candNorm = normalizeStockKey(candName);
    if (targetNorm && candNorm && candNorm === targetNorm) return true;
    if (targetId && candId && candId === targetId) {
      if (candId.startsWith("prod-custom-") && candNorm && targetNorm && candNorm !== targetNorm) {
        return false;
      }
      if (candNorm && targetNorm && candNorm !== targetNorm && catalogNormSet.has(candNorm)) {
        return false;
      }
      return true;
    }
  };

  // Calculate precise available stock for any item
  const getItemAvailableStock = (
    productId?: string,
    productName?: string,
    excludeOrderId?: string
  ): {
    availableStock: number;
    totalPurchased: number;
    totalSold: number;
    totalSaleReturns: number;
    totalPurchaseReturns: number;
    totalAdjustedIncrease: number;
    totalAdjustedDecrease: number;
    netAdjusted: number;
    hasPurchaseRecord: boolean;
    status: "In Stock" | "Low Stock" | "Out of Stock";
  } => {
    const normName = normalizeStockKey(productName);

    // 1. Total purchased
    let totalPurchased = 0;
    purchasesRef.current.forEach((pur) => {
      pur.items.forEach((item) => {
        if (isSameStockItem(productId, normName, item.productId, item.productName)) {
          totalPurchased += (Number(item.quantity) || 0) + (Number(item.bon) || 0);
        }
      });
    });

    // 2. Total sold
    let totalSold = 0;
    ordersRef.current.forEach((ord) => {
      if (excludeOrderId && ord.id === excludeOrderId) return;
      ord.items.forEach((item) => {
        if (isSameStockItem(productId, normName, item.productId, item.productName)) {
          totalSold += (Number(item.quantity) || 0) + (Number(item.bon) || 0);
        }
      });
    });

    // 3. Returns adjustment
    let totalSaleReturns = 0;
    let totalPurchaseReturns = 0;
    returnsRef.current.forEach((ret) => {
      ret.items.forEach((item) => {
        if (isSameStockItem(productId, normName, item.productId, item.productName)) {
          const qty = Number(item.quantity) || 0;
          if (ret.returnType === "Sale Return" && item.condition === "Restockable") {
            totalSaleReturns += qty;
          } else if (ret.returnType === "Purchase Return") {
            totalPurchaseReturns += qty;
          }
        }
      });
    });

    // 4. Stock Adjustments (+ increases, - decreases)
    let totalAdjustedIncrease = 0;
    let totalAdjustedDecrease = 0;
    stockAdjustmentsRef.current.forEach((adj) => {
      if (isSameStockItem(productId, normName, adj.productId, adj.productName)) {
        const qty = Number(adj.quantity) || 0;
        if (adj.type === "Increase") {
          totalAdjustedIncrease += qty;
        } else if (adj.type === "Decrease") {
          totalAdjustedDecrease += qty;
        }
      }
    });
    const netAdjusted = totalAdjustedIncrease - totalAdjustedDecrease;

    // Strict stock calculation: Available Stock = Total Purchased Quantity - Total Sold Quantity + Returns + Net Adjustments
    const availableStock = Math.max(0, totalPurchased - totalSold + totalSaleReturns - totalPurchaseReturns + netAdjusted);
    const hasPurchaseRecord = (totalPurchased + totalAdjustedIncrease) > 0;

    let status: "In Stock" | "Low Stock" | "Out of Stock" = "Out of Stock";
    if (availableStock === 0) {
      status = "Out of Stock";
    } else if (availableStock < 10) {
      status = "Low Stock";
    } else {
      status = "In Stock";
    }

    return {
      availableStock,
      totalPurchased,
      totalSold,
      totalSaleReturns,
      totalPurchaseReturns,
      totalAdjustedIncrease,
      totalAdjustedDecrease,
      netAdjusted,
      hasPurchaseRecord,
      status,
    };
  };

  // Zero out / permanently clear available stock for an item
  const zeroOutItemStock = (
    productId: string,
    productName: string,
    reason?: string
  ): { success: boolean; error?: string } => {
    const stock = getItemAvailableStock(productId, productName);
    if (stock.availableStock <= 0) {
      return { success: true };
    }

    const currentVer = priceListVersions.find((v) => v.id === activeVersionId) || priceListVersions[0];
    const product = currentVer?.products.find(
      (p) => p.id === productId || p.name.toLowerCase().trim() === (productName || "").toLowerCase().trim()
    );

    const adjNumber = `ADJ-${new Date().getFullYear()}-${String(stockAdjustments.length + 1).padStart(4, "0")}`;
    const qtyToDeduct = stock.availableStock;

    const zeroAdjustment: StockAdjustment = {
      id: `adj-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      adjustmentNumber: adjNumber,
      date: new Date().toISOString().split("T")[0],
      productId: productId || product?.id || `prod-${Date.now()}`,
      productName: productName || product?.name || "Product",
      productCode: product?.productCode,
      category: product?.category || "General",
      type: "Decrease",
      quantity: qtyToDeduct,
      previousStock: qtyToDeduct,
      newStock: 0,
      unitCost: product ? Math.round(product.price * 0.78) : 0,
      totalValue: product ? Math.round(qtyToDeduct * product.price * 0.78) : 0,
      reason: reason || "Physical Count / Audit Reconcile",
      adjustedBy: settings.defaultSalesman || "Store In-charge",
      notes: `Permanently cleared remaining ${qtyToDeduct} units to 0.`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setStockAdjustments((prev) => [zeroAdjustment, ...prev]);

    // Sync to backend API
    fetch("/api/stock-adjustments", {
      method: "POST",
      headers: getApiHeaders(true),
      body: JSON.stringify(zeroAdjustment),
    }).catch(() => {});

    return { success: true };
  };

  const addItemToDraft = (
    productName: string,
    rate: number,
    quantity: number,
    productId?: string
  ): { success: boolean; error?: string } => {
    const trimmedName = productName.trim();
    const stock = getItemAvailableStock(productId, trimmedName);
    const numQty = Number(quantity) || 1;

    // Rule 2: Only In-Stock Inventory Can Be Sold. Item must have a purchase or stock adjustment record.
    if (!stock.hasPurchaseRecord) {
      const msg = `Cannot sell "${trimmedName}". No purchase or inventory record exists for this item. An item can only be sold if it has recorded stock.`;
      return { success: false, error: msg };
    }

    // Rule 2: If an item's available quantity is 0, the sale must be blocked.
    if (stock.availableStock <= 0) {
      const msg = `Insufficient stock. Available quantity: 0. "${trimmedName}" is out of stock.`;
      return { success: false, error: msg };
    }

    // Calculate current quantity already in the draft order for this item
    const normName = trimmedName.toLowerCase();
    const currentInDraft = draftOrder.items
      .filter((it) => (productId && it.productId === productId) || it.productName.toLowerCase().trim() === normName)
      .reduce((sum, it) => sum + (Number(it.quantity) || 0) + (Number(it.bon) || 0), 0);

    const remainingAvailable = Math.max(0, stock.availableStock - currentInDraft);

    // Rule 3: Sales Quantity Validation. Sale quantity must never be greater than available stock.
    if (numQty > remainingAvailable) {
      const msg = `Insufficient stock. Available quantity: ${remainingAvailable}`;
      return { success: false, error: msg };
    }

    const numRate = Number(rate) || 0;
    const amount = numQty * numRate;

    const newItem: OrderItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      productId: productId || `custom-${Date.now()}`,
      productName: trimmedName,
      quantity: numQty,
      rate: numRate,
      amount,
      batch: "",
      exp: "",
      bon: 0,
      disc1: 0,
      disc2: 0,
      sTax: 0,
    };

    setDraftOrder((prev) => {
      // IMPORTANT: Append to exact sequence!
      const updatedItems = [...prev.items, newItem];
      return recalculateOrder({ ...prev, items: updatedItems });
    });

    return { success: true };
  };

  const updateDraftItem = (
    itemId: string,
    updates: Partial<OrderItem>
  ): { success: boolean; error?: string } => {
    const targetItem = draftOrder.items.find((it) => it.id === itemId);
    if (!targetItem) return { success: false, error: "Item not found" };

    if (updates.quantity !== undefined || updates.bon !== undefined) {
      const newQty = updates.quantity !== undefined ? Number(updates.quantity) || 0 : targetItem.quantity;
      const newBon = updates.bon !== undefined ? Number(updates.bon) || 0 : (targetItem.bon || 0);
      const totalRequested = newQty + newBon;

      const stock = getItemAvailableStock(targetItem.productId, targetItem.productName);

      // Sum quantities of OTHER rows with same product in draft
      const otherInDraft = draftOrder.items
        .filter(
          (it) =>
            it.id !== itemId &&
            ((targetItem.productId && it.productId === targetItem.productId) ||
              it.productName.toLowerCase().trim() === targetItem.productName.toLowerCase().trim())
        )
        .reduce((sum, it) => sum + (Number(it.quantity) || 0) + (Number(it.bon) || 0), 0);

      const maxAllowed = Math.max(0, stock.availableStock - otherInDraft);

      if (totalRequested > maxAllowed) {
        const msg = `Insufficient stock. Available quantity: ${maxAllowed}`;
        return { success: false, error: msg };
      }
    }

    setDraftOrder((prev) => {
      const updatedItems = prev.items.map((item) => {
        if (item.id === itemId) {
          const merged = { ...item, ...updates };
          merged.amount = (Number(merged.quantity) || 0) * (Number(merged.rate) || 0);
          return merged;
        }
        return item;
      });
      return recalculateOrder({ ...prev, items: updatedItems });
    });

    return { success: true };
  };

  const removeDraftItem = (itemId: string) => {
    setDraftOrder((prev) => {
      const updatedItems = prev.items.filter((item) => item.id !== itemId);
      return recalculateOrder({ ...prev, items: updatedItems });
    });
  };

  const deleteMultipleDraftItems = (itemIds: string[]) => {
    setDraftOrder((prev) => {
      const updatedItems = prev.items.filter((item) => !itemIds.includes(item.id));
      return recalculateOrder({ ...prev, items: updatedItems });
    });
  };

  // Save Order to History
  const saveOrder = (finalOrder: Order): { success: boolean; order?: Order; error?: string } => {
    // If the order has a temporary draft ID, assign a permanent unique order ID
    const isNewDraft = !finalOrder.id || finalOrder.id.startsWith("draft-");
    const persistentId = isNewDraft
      ? `ord-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`
      : finalOrder.id;

    const docType: SaleDocumentType = finalOrder.documentType || "invoice";
    const rawOrdNo = (finalOrder.orderNumber || "").trim();
    const normalizedOrdNo =
      /^\d+$/.test(rawOrdNo) && !isSyntheticSixDigitDocNum(parseInt(rawOrdNo, 10))
        ? formatRealDocSeq(parseInt(rawOrdNo, 10))
        : rawOrdNo && !/^\d+$/.test(rawOrdNo)
        ? rawOrdNo
        : generateNextOrderNumber(ordersRef.current, docType);

    const orderToProcess: Order = {
      ...finalOrder,
      id: persistentId,
      documentType: docType,
      pdfTemplate: finalOrder.pdfTemplate || resolveTemplateForDocType(docType, settings.defaultPdfTemplate),
      orderNumber: normalizedOrdNo,
    };

    const recalculated = recalculateOrder(orderToProcess);

    // Validate all items before saving (aggregate requested qty+bon per product)
    const aggregatedRequests = new Map<string, { productId?: string; productName: string; requested: number }>();
    for (const it of recalculated.items) {
      const key = (it.productName || "").toLowerCase().trim() || it.productId;
      const requested = (Number(it.quantity) || 0) + (Number(it.bon) || 0);
      const existing = aggregatedRequests.get(key);
      if (existing) {
        existing.requested += requested;
      } else {
        aggregatedRequests.set(key, {
          productId: it.productId,
          productName: it.productName,
          requested,
        });
      }
    }

    for (const entry of aggregatedRequests.values()) {
      const stock = getItemAvailableStock(entry.productId, entry.productName, recalculated.id);

      if (!stock.hasPurchaseRecord) {
        return {
          success: false,
          error: `Cannot sell "${entry.productName}". No inventory or purchase record exists for this item. An item can only be sold if stock is recorded.`,
        };
      }

      if (stock.availableStock <= 0) {
        return {
          success: false,
          error: `Insufficient stock for "${entry.productName}". Available quantity: 0`,
        };
      }

      if (entry.requested > stock.availableStock) {
        return {
          success: false,
          error: `Insufficient stock for "${entry.productName}". Requested: ${entry.requested}, Available: ${stock.availableStock}`,
        };
      }
    }

    // Sync with backend API
    fetch("/api/orders", {
      method: "POST",
      headers: getApiHeaders(true),
      body: JSON.stringify(recalculated),
    }).catch((err) => console.warn("Backend order sync notice:", err));

    const existingIdx = ordersRef.current.findIndex((o) => o.id === recalculated.id);
    const updatedOrdersList =
      existingIdx >= 0
        ? ordersRef.current.map((o, i) => (i === existingIdx ? recalculated : o))
        : [recalculated, ...ordersRef.current];

    ordersRef.current = updatedOrdersList;
    setOrders(updatedOrdersList);

    // Reset draft order immediately with updated ordersSnapshot so next order gets next sequential #
    if (isNewDraft || draftOrder.id === finalOrder.id) {
      setSaleDocSelectionModeState(settings.defaultSaleDocumentMode || "auto");
      setDraftOrder(createBlankDraft(updatedOrdersList));
    }

    // Auto-update or register customer into customers directory
    if (recalculated.customerName && recalculated.customerName.trim()) {
      const cName = recalculated.customerName.trim();
      setCustomers((prev) => {
        const existingIdx = prev.findIndex(
          (c) => c.name.toLowerCase().trim() === cName.toLowerCase()
        );
        if (existingIdx >= 0) {
          const existing = prev[existingIdx];
          const updated: Customer = {
            ...existing,
            name: cName,
            code: recalculated.customerCode || existing.code,
            address: recalculated.customerAddress || existing.address,
            city: recalculated.customerCity || existing.city,
            phone: recalculated.customerPhone || existing.phone,
            licenseNo: recalculated.customerLicenseNo || existing.licenseNo,
            ntn: recalculated.customerNtn || existing.ntn,
            updatedAt: new Date().toISOString(),
          };
          const copy = [...prev];
          copy[existingIdx] = updated;
          return copy;
        } else {
          const newCust: Customer = {
            id: `cust-${Date.now()}`,
            name: cName,
            code: recalculated.customerCode || `CUST-${String(prev.length + 1).padStart(3, "0")}`,
            address: recalculated.customerAddress || "",
            city: recalculated.customerCity || "Sahiwal",
            phone: recalculated.customerPhone || "",
            licenseNo: recalculated.customerLicenseNo || "",
            ntn: recalculated.customerNtn || "",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          return [newCust, ...prev];
        }
      });
    }

    return { success: true, order: recalculated };
  };

  // Customer Directory Helper Methods
  const saveCustomer = (customer: Customer) => {
    setCustomers((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.id === customer.id || (c.name && c.name.toLowerCase().trim() === customer.name.toLowerCase().trim())
      );
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = {
          ...copy[existingIdx],
          ...customer,
          updatedAt: new Date().toISOString(),
        };
        return copy;
      }
      return [
        {
          ...customer,
          id: customer.id || `cust-${Date.now()}`,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  };

  const deleteCustomer = (customerId: string) => {
    setCustomers((prev) => prev.filter((c) => c.id !== customerId));
  };

  const deleteMultipleCustomers = (customerIds: string[]) => {
    setCustomers((prev) => prev.filter((c) => !customerIds.includes(c.id)));
  };

  const getCustomerPendingDues = (customerName: string, excludeOrderId?: string): number => {
    if (!customerName || !customerName.trim()) return 0;
    const target = customerName.trim().toLowerCase();
    const matchedCust = customers.find(
      (c) => c.name && c.name.trim().toLowerCase() === target
    );
    const opening = matchedCust && matchedCust.openingBalance ? Number(matchedCust.openingBalance) : 0;
    const ordersPending = orders
      .filter((o) => o.customerName && o.customerName.trim().toLowerCase() === target && o.id !== excludeOrderId)
      .reduce((sum, o) => {
        const p = o.pendingAmount !== undefined ? Number(o.pendingAmount) : Math.max(0, Number(o.grandTotal) - (Number(o.paidAmount) || 0));
        const carried = Math.min(Number(o.carriedLedgerPending) || 0, Number(o.previousPendingAmount) || 0);
        return sum + (p - carried);
      }, 0);
    // Deduct unapplied recovery credits so linked-order settlements are never double-counted
    const unappliedRecoveryCredit = recoveries
      .filter((r) => r.customerName && r.customerName.trim().toLowerCase() === target)
      .reduce((sum, r) => {
        const totalSettled = (Number(r.recoveredAmount) || 0) + (Number(r.discountOrAdjustment) || 0);
        const appliedSum = (r.appliedOrderDeductions || []).reduce((s, d) => s + (Number(d.amount) || 0), 0);
        return sum + Math.max(0, totalSettled - appliedSum);
      }, 0);
    return Math.max(0, opening + ordersPending - unappliedRecoveryCredit);
  };

  const findMatchingCustomers = (query: string): Customer[] => {
    if (!query || !query.trim()) return customers.slice(0, 10);
    const q = query.toLowerCase().trim();
    return customers.filter((c) => {
      const name = (c.name || "").toLowerCase();
      const code = (c.code || "").toLowerCase();
      const addr = (c.address || "").toLowerCase();
      const city = (c.city || "").toLowerCase();
      const phone = (c.phone || "").toLowerCase();
      return (
        name.includes(q) ||
        code.includes(q) ||
        phone.includes(q) ||
        addr.includes(q) ||
        city.includes(q)
      );
    });
  };

  const startNewOrderWithCustomer = (customer: Customer) => {
    const pending = getCustomerPendingDues(customer.name, draftOrder.id);
    setDraftOrder((prev) =>
      recalculateOrder({
        ...prev,
        customerName: customer.name,
        customerCode: customer.code || prev.customerCode || "",
        customerAddress: customer.address || prev.customerAddress || "",
        customerCity: customer.city || prev.customerCity || "Sahiwal",
        customerPhone: customer.phone || prev.customerPhone || "",
        customerLicenseNo: customer.licenseNo || prev.customerLicenseNo || "",
        customerNtn: customer.ntn || prev.customerNtn || "",
        previousPendingAmount: pending,
        carriedLedgerPending: pending,
      })
    );
    setActiveNavTab("new-order");
  };

  const resetCustomersToDefault = () => {
    setCustomers(INITIAL_CUSTOMERS);
  };

  // Duplicate Order
  const duplicateOrder = (orderId: string): Order | null => {
    const existing = orders.find((o) => o.id === orderId);
    if (!existing) return null;

    const docType: SaleDocumentType = existing.documentType || "invoice";
    const newOrderNumber = generateNextOrderNumber(orders, docType);
    const duplicated: Order = recalculateOrder({
      ...existing,
      id: `draft-${Date.now()}`,
      orderNumber: newOrderNumber,
      documentType: docType,
      pdfTemplate: resolveTemplateForDocType(docType, existing.pdfTemplate || settings.defaultPdfTemplate),
      orderDate: new Date().toISOString().split("T")[0],
      status: "Draft",
      previousPendingAmount: 0,
      paidAmount: 0,
      pendingAmount: 0,
      paymentStatus: "Paid",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      items: existing.items.map((it) => ({
        ...it,
        id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      })),
    });

    setSaleDocSelectionModeState(docType);
    setDraftOrder(duplicated);
    setActiveNavTab("new-order");
    return duplicated;
  };

  // Load any previous invoice by Invoice # or ID into a brand-new draft order
  const loadPreviousInvoiceIntoNewOrder = (
    orderNumberOrId: string,
    mode: "replace" | "append" = "replace"
  ): {
    success: boolean;
    sourceOrder?: Order;
    lowStockWarnings?: Array<{
      productName: string;
      requested: number;
      available: number;
      hasPurchaseRecord: boolean;
    }>;
    error?: string;
  } => {
    const query = (orderNumberOrId || "").trim().toLowerCase();
    if (!query) {
      return { success: false, error: "Please enter or select a previous Invoice #." };
    }

    const source =
      orders.find(
        (o) =>
          o.id === orderNumberOrId ||
          o.orderNumber.trim().toLowerCase() === query
      ) ||
      orders.find((o) => o.orderNumber.trim().toLowerCase().includes(query));

    if (!source) {
      return {
        success: false,
        error: `No previous invoice found matching "${orderNumberOrId}".`,
      };
    }

    const today = new Date().toISOString().split("T")[0];
    const freshDraftId =
      draftOrder.id && draftOrder.id.startsWith("draft-")
        ? draftOrder.id
        : `draft-${Date.now()}`;
    const resolvedDocType: SaleDocumentType =
      mode === "append" ? draftOrder.documentType || "invoice" : source.documentType || "invoice";
    const freshOrderNumber =
      draftOrder.id && draftOrder.id.startsWith("draft-") && draftOrder.orderNumber
        ? draftOrder.orderNumber
        : generateNextOrderNumber(orders, resolvedDocType);

    const clonedItems: OrderItem[] = source.items.map((it, idx) => {
      const qty = Number(it.quantity) || 1;
      const rate = Number(it.rate) || 0;
      const disc1 = Number(it.disc1) || 0;
      const disc2 = Number(it.disc2) || 0;
      const gross = qty * rate;
      const afterDisc1 = gross * (1 - disc1 / 100);
      const netAmt = afterDisc1 * (1 - disc2 / 100);
      return {
        ...it,
        id: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        amount: Math.round(netAmt * 100) / 100,
      };
    });

    const mergedItems =
      mode === "append" ? [...draftOrder.items, ...clonedItems] : clonedItems;

    // Check real-time stock against all target items
    const lowStockWarnings: Array<{
      productName: string;
      requested: number;
      available: number;
      hasPurchaseRecord: boolean;
    }> = [];

    mergedItems.forEach((it) => {
      const stock = getItemAvailableStock(it.productId, it.productName, freshDraftId);
      const requested = (Number(it.quantity) || 0) + (Number(it.bon) || 0);
      if (!stock.hasPurchaseRecord || stock.availableStock <= 0 || requested > stock.availableStock) {
        lowStockWarnings.push({
          productName: it.productName,
          requested,
          available: stock.availableStock,
          hasPurchaseRecord: stock.hasPurchaseRecord,
        });
      }
    });

    const targetCustName =
      mode === "append" && draftOrder.customerName.trim()
        ? draftOrder.customerName
        : source.customerName;
    const autoPending =
      mode === "append"
        ? draftOrder.previousPendingAmount || 0
        : getCustomerPendingDues(targetCustName, freshDraftId);
    const autoCarried =
      mode === "append"
        ? draftOrder.carriedLedgerPending || 0
        : autoPending;

    const nextDraftDoc = recalculateOrder({
      ...(mode === "append" ? draftOrder : source),
      id: freshDraftId,
      orderNumber: freshOrderNumber,
      documentType: resolvedDocType,
      pdfTemplate: resolveTemplateForDocType(
        resolvedDocType,
        (mode === "append" ? draftOrder.pdfTemplate : source.pdfTemplate) || settings.defaultPdfTemplate
      ),
      orderDate: mode === "append" ? draftOrder.orderDate || today : today,
      customerName: targetCustName,
      customerCode:
        mode === "append" && draftOrder.customerName.trim()
          ? draftOrder.customerCode
          : source.customerCode,
      customerAddress:
        mode === "append" && draftOrder.customerName.trim()
          ? draftOrder.customerAddress
          : source.customerAddress,
      customerCity:
        mode === "append" && draftOrder.customerName.trim()
          ? draftOrder.customerCity
          : source.customerCity,
      customerPhone:
        mode === "append" && draftOrder.customerName.trim()
          ? draftOrder.customerPhone
          : source.customerPhone,
      customerLicenseNo:
        mode === "append" && draftOrder.customerName.trim()
          ? draftOrder.customerLicenseNo
          : source.customerLicenseNo,
      customerNtn:
        mode === "append" && draftOrder.customerName.trim()
          ? draftOrder.customerNtn
          : source.customerNtn,
      salesman:
        mode === "append" && draftOrder.salesman
          ? draftOrder.salesman
          : source.salesman || settings.defaultSalesman || "ADNAN",
      previousPendingAmount: autoPending,
      carriedLedgerPending: autoCarried,
      paidAmount: 0,
      pendingAmount: 0,
      paymentStatus: "Paid",
      status: "Draft",
      items: mergedItems,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    setDraftOrder(nextDraftDoc);
    return {
      success: true,
      sourceOrder: source,
      lowStockWarnings,
    };
  };

  // Load existing order into draft for editing
  const loadOrderIntoDraft = (order: Order) => {
    const docType: SaleDocumentType = order.documentType || "invoice";
    setSaleDocSelectionModeState(docType);
    setDraftOrder({
      ...order,
      documentType: docType,
      pdfTemplate: order.pdfTemplate || resolveTemplateForDocType(docType, settings.defaultPdfTemplate),
    });
    setActiveNavTab("new-order");
  };

  // Record an installment/payment against an existing order
  const recordOrderPayment = (orderId: string, additionalPayment: number, method?: string, notes?: string) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const currentPaid = Number(ord.paidAmount) || 0;
          const newPaid = Math.min(ord.grandTotal, currentPaid + Math.max(0, Number(additionalPayment) || 0));
          const newPending = Math.max(0, ord.grandTotal - newPaid);
          const newStatus: "Paid" | "Partial" | "Unpaid" =
            newPending === 0 ? "Paid" : newPaid > 0 ? "Partial" : "Unpaid";

          return {
            ...ord,
            paidAmount: newPaid,
            pendingAmount: newPending,
            paymentStatus: newStatus,
            paymentMethod: (method as any) || ord.paymentMethod || "Cash",
            paymentNotes: notes ? `${ord.paymentNotes ? ord.paymentNotes + " | " : ""}${notes}` : ord.paymentNotes,
            updatedAt: new Date().toISOString(),
          };
        }
        return ord;
      })
    );
  };

  // Update order payment status and amounts directly
  const updateOrderPayment = (
    orderId: string,
    updates: {
      paymentStatus?: "Paid" | "Partial" | "Unpaid";
      paidAmount?: number;
      pendingAmount?: number;
      paymentMethod?: "Cash" | "Bank Transfer" | "Cheque" | "Credit / Pay Later" | "Online / Card";
      dueDate?: string;
      paymentNotes?: string;
    }
  ) => {
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          let paidAmount = updates.paidAmount !== undefined ? Number(updates.paidAmount) : undefined;
          let pendingAmount = updates.pendingAmount !== undefined ? Number(updates.pendingAmount) : undefined;
          let paymentStatus = updates.paymentStatus || ord.paymentStatus || "Paid";

          if (paidAmount === undefined && pendingAmount !== undefined) {
            paidAmount = Math.max(0, ord.grandTotal - pendingAmount);
          } else if (paidAmount !== undefined && pendingAmount === undefined) {
            pendingAmount = Math.max(0, ord.grandTotal - paidAmount);
          } else if (paidAmount === undefined && pendingAmount === undefined) {
            paidAmount = ord.paidAmount !== undefined ? Number(ord.paidAmount) : ord.grandTotal;
            pendingAmount = Math.max(0, ord.grandTotal - paidAmount);
          }

          paidAmount = Math.min(ord.grandTotal, Math.max(0, Number(paidAmount) || 0));
          pendingAmount = Math.max(0, ord.grandTotal - paidAmount);

          if (ord.grandTotal > 0) {
            if (pendingAmount === 0) {
              paymentStatus = "Paid";
            } else if (paidAmount > 0 && pendingAmount > 0) {
              paymentStatus = "Partial";
            } else if (paidAmount === 0) {
              paymentStatus = "Unpaid";
            }
          }

          return {
            ...ord,
            ...updates,
            paidAmount,
            pendingAmount,
            paymentStatus,
            updatedAt: new Date().toISOString(),
          };
        }
        return ord;
      })
    );
  };

  // Update Order Document Metadata (e.g., Invoice/Bill type or PDF template) safely without altering draft
  const updateOrderDocumentMeta = (
    orderId: string,
    updates: Partial<Pick<Order, "documentType" | "pdfTemplate" | "status">>
  ): Order | null => {
    let updatedOrder: Order | null = null;
    const nowIso = new Date().toISOString();
    const nextList = ordersRef.current.map((ord) => {
      if (ord.id === orderId) {
        updatedOrder = {
          ...ord,
          ...updates,
          updatedAt: nowIso,
        };
        return updatedOrder;
      }
      return ord;
    });

    if (updatedOrder) {
      ordersRef.current = nextList;
      setOrders(nextList);
      fetch("/api/orders", {
        method: "POST",
        headers: getApiHeaders(true),
        body: JSON.stringify(updatedOrder),
      }).catch((err) => console.warn("Backend order meta sync notice:", err));
    }

    return updatedOrder;
  };

  // Delete Order
  const deleteOrder = (orderId: string) => {
    fetch(`/api/orders/${orderId}`, { method: "DELETE", headers: getApiHeaders(false) }).catch((err) =>
      console.warn("Backend delete order notice:", err)
    );
    const nextOrders = ordersRef.current.filter((o) => o.id !== orderId);
    ordersRef.current = nextOrders;
    setOrders(nextOrders);
    setDraftOrder((prev) => {
      if (prev.id.startsWith("draft-") && prev.items.length === 0 && !prev.customerName.trim()) {
        return {
          ...prev,
          orderNumber: generateNextOrderNumber(nextOrders, prev.documentType || "invoice"),
        };
      }
      return prev;
    });
  };

  const deleteMultipleOrders = (orderIds: string[]) => {
    orderIds.forEach((id) => {
      fetch(`/api/orders/${id}`, { method: "DELETE", headers: getApiHeaders(false) }).catch((err) =>
        console.warn("Backend delete order notice:", err)
      );
    });
    const idSet = new Set(orderIds);
    const nextOrders = ordersRef.current.filter((o) => !idSet.has(o.id));
    ordersRef.current = nextOrders;
    setOrders(nextOrders);
    setDraftOrder((prev) => {
      if (prev.id.startsWith("draft-") && prev.items.length === 0 && !prev.customerName.trim()) {
        return {
          ...prev,
          orderNumber: generateNextOrderNumber(nextOrders, prev.documentType || "invoice"),
        };
      }
      return prev;
    });
  };

  // Save Purchase (Immediately links/creates catalog products & increases available stock in real time!)
  const savePurchase = (purchase: PurchaseOrder): { success: boolean; error?: string } => {
    if (!purchase || !Array.isArray(purchase.items) || purchase.items.length === 0) {
      return { success: false, error: "Purchase order must contain at least one item." };
    }

    for (const item of purchase.items) {
      const cleanName = (item?.productName || "").trim();
      if (!cleanName) {
        return { success: false, error: "Each purchase item must have a valid product name." };
      }
      const qty = Number(item.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        return { success: false, error: `Purchase quantity for "${cleanName}" must be greater than 0.` };
      }
      const cost = Number(item.costRate);
      if (!Number.isFinite(cost) || cost < 0) {
        return { success: false, error: `Cost rate for "${cleanName}" cannot be negative.` };
      }
    }

    const versionsSnapshot = priceListVersionsRef.current;
    const activeVer =
      versionsSnapshot.find((v) => v.id === activeVersionIdRef.current) || versionsSnapshot[0];
    const nowIso = new Date().toISOString();
    const workingCatalog: Product[] = activeVer ? [...activeVer.products] : [];
    const newProductsCreated: Product[] = [];
    const updatedProductsMap = new Map<string, Product>();

    const normalizedItems: PurchaseItem[] = purchase.items.map((item, idx) => {
      const cleanName = (item.productName || "").trim();
      const norm = normalizeStockKey(cleanName);
      const itemCat = (item.category || "General Supplies").trim() || "General Supplies";
      const costVal = Math.max(0, Number(item.costRate) || 0);
      const rawSale = Math.max(0, Number(item.salePrice) || 0);
      const qtyVal = Math.max(1, Number(item.quantity) || 1);
      const bonVal = Math.max(0, Number(item.bon) || 0);
      const discVal = Math.min(100, Math.max(0, Number(item.discPercent) || 0));
      const taxVal = Math.max(0, Number(item.taxPercent) || 0);
      const gross = qtyVal * costVal;
      const computedAmount = Math.max(0, gross - (gross * discVal) / 100);
      const finalAmount =
        Number.isFinite(Number(item.amount)) && Number(item.amount) >= 0
          ? Number(item.amount)
          : computedAmount;
      const safeItemId =
        item.id || `pitm-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;

      // Match existing master product by normalized name OR canonical ID
      let matched = workingCatalog.find((p) => {
        if (norm && normalizeStockKey(p.name) === norm) return true;
        if (item.productId && !item.productId.startsWith("prod-custom-") && p.id === item.productId) {
          return !norm || normalizeStockKey(p.name) === norm;
        }
        return false;
      });

      if (matched) {
        const nextCost = costVal > 0 ? costVal : matched.costPrice;
        const nextPrice =
          matched.price > 0
            ? matched.price
            : rawSale > 0
            ? rawSale
            : costVal > 0
            ? Math.round(costVal / 0.78)
            : 0;
        if (nextCost !== matched.costPrice || nextPrice !== matched.price) {
          const updatedProd: Product = {
            ...matched,
            costPrice: nextCost,
            price: nextPrice,
            updatedAt: nowIso,
          };
          updatedProductsMap.set(matched.id, updatedProd);
          const catalogIdx = workingCatalog.findIndex((p) => p.id === matched!.id);
          if (catalogIdx >= 0) workingCatalog[catalogIdx] = updatedProd;
          matched = updatedProd;
        }
        return {
          ...item,
          id: safeItemId,
          productId: matched.id,
          productName: matched.name,
          category: itemCat || matched.category,
          quantity: qtyVal,
          bon: bonVal,
          costRate: costVal,
          discPercent: discVal,
          taxPercent: taxVal,
          salePrice: rawSale > 0 ? rawSale : matched.price,
          amount: finalAmount,
        };
      }

      // Brand-new product not yet in Master Price List -> auto-create so it appears in Stock immediately!
      const newProdId = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const saleVal = rawSale > 0 ? rawSale : costVal > 0 ? Math.round(costVal / 0.78) : 0;
      const newProd: Product = {
        id: newProdId,
        name: cleanName,
        normalizedName: norm,
        category: itemCat,
        price: saleVal,
        costPrice: costVal,
        productCode: generateNextProductCode(workingCatalog, itemCat),
        sourcePriceListVersion: activeVer?.versionName || "Price List v1",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      workingCatalog.unshift(newProd);
      newProductsCreated.push(newProd);

      return {
        ...item,
        id: safeItemId,
        productId: newProdId,
        productName: cleanName,
        category: itemCat,
        quantity: qtyVal,
        bon: bonVal,
        costRate: costVal,
        discPercent: discVal,
        taxPercent: taxVal,
        salePrice: saleVal,
        amount: finalAmount,
      };
    });

    const calcSubtotal = normalizedItems.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
    const safePurchaseId =
      purchase.id || `pur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const existingById = purchasesRef.current.some((p) => p.id === safePurchaseId);
    let safePurchaseNumber = (purchase.purchaseNumber || "").trim();
    if (
      !safePurchaseNumber ||
      (!existingById && purchasesRef.current.some((p) => p.purchaseNumber === safePurchaseNumber))
    ) {
      safePurchaseNumber = generateNextPurchaseNumber();
    }

    const normalizedPurchase: PurchaseOrder = {
      ...purchase,
      id: safePurchaseId,
      purchaseNumber: safePurchaseNumber,
      supplierInvoiceNo: (purchase.supplierInvoiceNo || "").trim() || Date.now().toString().slice(-6),
      supplierName: (purchase.supplierName || "").trim() || "Direct Supplier",
      items: normalizedItems,
      subtotal: Number.isFinite(Number(purchase.subtotal)) ? Number(purchase.subtotal) : calcSubtotal,
      discount: Number(purchase.discount) || 0,
      tax: Number(purchase.tax) || 0,
      grandTotal: Number.isFinite(Number(purchase.grandTotal)) ? Number(purchase.grandTotal) : calcSubtotal,
      createdAt: purchase.createdAt || nowIso,
      updatedAt: nowIso,
    };

    // Synchronously update refs & React state for catalog products so immediate second purchases see them
    if (activeVer && (newProductsCreated.length > 0 || updatedProductsMap.size > 0)) {
      const nextVersions = versionsSnapshot.map((ver) => {
        if (ver.id !== activeVer.id) return ver;
        const refreshed = ver.products.map((p) => updatedProductsMap.get(p.id) || p);
        const existingIds = new Set(refreshed.map((p) => p.id));
        const existingNorms = new Set(refreshed.map((p) => normalizeStockKey(p.name)));
        const uniqueCreated = newProductsCreated.filter(
          (np) => !existingIds.has(np.id) && !existingNorms.has(normalizeStockKey(np.name))
        );
        const finalProds = [...uniqueCreated, ...refreshed];
        return {
          ...ver,
          itemCount: finalProds.length,
          products: finalProds,
        };
      });
      priceListVersionsRef.current = nextVersions;

      setPriceListVersions((prev) =>
        prev.map((ver) => {
          if (ver.id !== activeVer.id) return ver;
          const refreshed = ver.products.map((p) => updatedProductsMap.get(p.id) || p);
          const existingIds = new Set(refreshed.map((p) => p.id));
          const existingNorms = new Set(refreshed.map((p) => normalizeStockKey(p.name)));
          const uniqueCreated = newProductsCreated.filter(
            (np) => !existingIds.has(np.id) && !existingNorms.has(normalizeStockKey(np.name))
          );
          const finalProds = [...uniqueCreated, ...refreshed];
          return {
            ...ver,
            itemCount: finalProds.length,
            products: finalProds,
          };
        })
      );
    }

    // Synchronously update purchasesRef & React state -> All views immediately reflect new available stock!
    const existingPurIdx = purchasesRef.current.findIndex((p) => p.id === normalizedPurchase.id);
    if (existingPurIdx >= 0) {
      const copy = [...purchasesRef.current];
      copy[existingPurIdx] = normalizedPurchase;
      purchasesRef.current = copy;
    } else {
      purchasesRef.current = [normalizedPurchase, ...purchasesRef.current];
    }

    setPurchases((prev) => {
      const existingIdx = prev.findIndex((p) => p.id === normalizedPurchase.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = normalizedPurchase;
        return copy;
      }
      return [normalizedPurchase, ...prev];
    });

    // Sync to backend API
    fetch("/api/purchases", {
      method: "POST",
      headers: getApiHeaders(true),
      body: JSON.stringify(normalizedPurchase),
    }).catch((err) => console.warn("Backend purchase sync notice:", err));

    return { success: true };
  };

  // Delete Purchase (Verifies it won't cause negative stock)
  const deletePurchase = (purchaseId: string) => {
    fetch(`/api/purchases/${purchaseId}`, { method: "DELETE", headers: getApiHeaders(false) }).catch((err) =>
      console.warn("Backend delete purchase notice:", err)
    );
    purchasesRef.current = purchasesRef.current.filter((p) => p.id !== purchaseId);
    setPurchases((prev) => prev.filter((p) => p.id !== purchaseId));
  };

  const deleteMultiplePurchases = (purchaseIds: string[]) => {
    purchaseIds.forEach((id) => {
      fetch(`/api/purchases/${id}`, { method: "DELETE", headers: getApiHeaders(false) }).catch((err) =>
        console.warn("Backend delete purchase notice:", err)
      );
    });
    const idSet = new Set(purchaseIds);
    purchasesRef.current = purchasesRef.current.filter((p) => !idSet.has(p.id));
    setPurchases((prev) => prev.filter((p) => !idSet.has(p.id)));
  };

  // Save Return Record
  const saveReturn = (record: ReturnRecord) => {
    setReturns((prev) => {
      const existingIdx = prev.findIndex((r) => r.id === record.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = record;
        return copy;
      }
      return [record, ...prev];
    });
  };

  // Delete Return Record
  const deleteReturn = (returnId: string) => {
    setReturns((prev) => prev.filter((r) => r.id !== returnId));
  };

  const deleteMultipleReturns = (returnIds: string[]) => {
    setReturns((prev) => prev.filter((r) => !returnIds.includes(r.id)));
  };

  // Save Expense (Create or Update)
  const saveExpense = (expense: Expense) => {
    setExpenses((prev) => {
      const existingIdx = prev.findIndex((e) => e.id === expense.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = expense;
        return copy;
      }
      return [expense, ...prev];
    });
  };

  // Delete Expense
  const deleteExpense = (expenseId: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
  };

  const deleteMultipleExpenses = (expenseIds: string[]) => {
    setExpenses((prev) => prev.filter((e) => !expenseIds.includes(e.id)));
  };

  // Reset Expenses to Default Sample Data
  const resetExpensesToDefault = () => {
    setExpenses(INITIAL_EXPENSES);
  };

  // Daily Recoveries & Receiving Receipts CRUD (with order-deduction sync & clean reversal)
  const applyOrderDeductionReversal = (ordersList: Order[], deductions: RecoveryOrderDeduction[]): Order[] => {
    if (!deductions || deductions.length === 0) return ordersList;
    return ordersList.map((ord) => {
      const ded = deductions.find((d) => d.orderId === ord.id);
      if (!ded || ded.amount <= 0) return ord;
      const currentPaid = Number(ord.paidAmount) || 0;
      const newPaid = Math.max(0, currentPaid - ded.amount);
      const newPending = Math.max(0, Number(ord.grandTotal) - newPaid);
      const newStatus: "Paid" | "Partial" | "Unpaid" =
        newPending === 0 ? "Paid" : newPaid > 0 ? "Partial" : "Unpaid";
      const updatedOrd: Order = {
        ...ord,
        paidAmount: newPaid,
        pendingAmount: newPending,
        paymentStatus: newStatus,
        updatedAt: new Date().toISOString(),
      };
      return updatedOrd;
    });
  };

  const saveRecovery = (recovery: RecoveryRecord, applyToLinkedOrder = true): RecoveryRecord => {
    const existing = recoveries.find((r) => r.id === recovery.id);
    const nowIso = new Date().toISOString();
    const totalSettled = (Number(recovery.recoveredAmount) || 0) + (Number(recovery.discountOrAdjustment) || 0);

    let nextOrders = [...orders];
    if (existing?.appliedOrderDeductions && existing.appliedOrderDeductions.length > 0) {
      nextOrders = applyOrderDeductionReversal(nextOrders, existing.appliedOrderDeductions);
    }

    const newDeductions: RecoveryOrderDeduction[] = [];
    if (applyToLinkedOrder && recovery.linkedOrderId && totalSettled > 0) {
      nextOrders = nextOrders.map((ord) => {
        if (ord.id !== recovery.linkedOrderId) return ord;
        const currentPaid = ord.paidAmount !== undefined ? Number(ord.paidAmount) : 0;
        const currentPending =
          ord.pendingAmount !== undefined
            ? Number(ord.pendingAmount)
            : Math.max(0, Number(ord.grandTotal) - currentPaid);
        const applyAmt = Math.min(currentPending, totalSettled);
        if (applyAmt <= 0) return ord;

        const newPaid = Math.min(Number(ord.grandTotal), currentPaid + applyAmt);
        const newPending = Math.max(0, Number(ord.grandTotal) - newPaid);
        const newStatus: "Paid" | "Partial" | "Unpaid" =
          newPending === 0 ? "Paid" : newPaid > 0 ? "Partial" : "Unpaid";

        newDeductions.push({
          orderId: ord.id,
          orderNumber: ord.orderNumber,
          amount: applyAmt,
        });

        const updatedOrd: Order = {
          ...ord,
          paidAmount: newPaid,
          pendingAmount: newPending,
          paymentStatus: newStatus,
          paymentMethod:
            recovery.paymentMethod === "EasyPaisa / JazzCash"
              ? "Online / Card"
              : (recovery.paymentMethod as Order["paymentMethod"]),
          paymentNotes: `${ord.paymentNotes ? ord.paymentNotes + " | " : ""}Recovery ${recovery.receiptNumber}: Rs. ${applyAmt.toLocaleString("en-PK")}`,
          updatedAt: nowIso,
        };
        return updatedOrd;
      });
    }

    if (
      (existing?.appliedOrderDeductions && existing.appliedOrderDeductions.length > 0) ||
      newDeductions.length > 0
    ) {
      setOrders(nextOrders);
    }

    const finalRecovery: RecoveryRecord = {
      ...recovery,
      id: recovery.id || `rcv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      receiptNumber: recovery.receiptNumber || generateNextReceiptNumber(),
      appliedOrderDeductions: newDeductions,
      amountInWords: recovery.amountInWords || convertRupeesToWords(Number(recovery.recoveredAmount) || 0),
      createdAt: recovery.createdAt || nowIso,
      updatedAt: nowIso,
    };

    setRecoveries((prev) => {
      const idx = prev.findIndex((r) => r.id === finalRecovery.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = finalRecovery;
        return copy;
      }
      return [finalRecovery, ...prev];
    });

    return finalRecovery;
  };

  const deleteRecovery = (recoveryId: string) => {
    const target = recoveries.find((r) => r.id === recoveryId);
    if (target?.appliedOrderDeductions && target.appliedOrderDeductions.length > 0) {
      setOrders((prev) => applyOrderDeductionReversal(prev, target.appliedOrderDeductions!));
    }
    setRecoveries((prev) => prev.filter((r) => r.id !== recoveryId));
  };

  const deleteMultipleRecoveries = (recoveryIds: string[]) => {
    const idSet = new Set(recoveryIds);
    const targets = recoveries.filter((r) => idSet.has(r.id));
    const allDeductions = targets.flatMap((t) => t.appliedOrderDeductions || []);
    if (allDeductions.length > 0) {
      setOrders((prev) => {
        let next = prev;
        for (const ded of allDeductions) {
          next = applyOrderDeductionReversal(next, [ded]);
        }
        return next;
      });
    }
    setRecoveries((prev) => prev.filter((r) => !idSet.has(r.id)));
  };

  // Investor Management (Save, Update, Delete)
  const saveInvestor = (investor: Investor) => {
    setInvestors((prev) => {
      const existingIdx = prev.findIndex((inv) => inv.id === investor.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = investor;
        return copy;
      }
      return [...prev, investor];
    });
  };

  const deleteInvestor = (investorId: string) => {
    setInvestors((prev) => prev.filter((inv) => inv.id !== investorId));
  };

  const resetInvestorsToDefault = () => {
    setInvestors(INITIAL_INVESTORS);
  };

  // Monthly Profit Distribution Management
  const saveDistribution = (distribution: MonthlyProfitDistribution) => {
    setDistributions((prev) => {
      const existingIdx = prev.findIndex((d) => d.id === distribution.id || d.month === distribution.month);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx] = distribution;
        return copy;
      }
      return [distribution, ...prev];
    });
  };

  const deleteDistribution = (distributionId: string) => {
    setDistributions((prev) => prev.filter((d) => d.id !== distributionId));
  };

  // Quotation Management (Estimates & Proforma Invoices)
  const saveQuotation = (quotation: Quotation) => {
    const idx = quotationsRef.current.findIndex((q) => q.id === quotation.id);
    const nextList =
      idx >= 0
        ? quotationsRef.current.map((q, i) =>
            i === idx ? { ...quotation, updatedAt: new Date().toISOString() } : q
          )
        : [quotation, ...quotationsRef.current];
    quotationsRef.current = nextList;
    setQuotations(nextList);
  };

  const deleteQuotation = (quotationId: string) => {
    quotationsRef.current = quotationsRef.current.filter((q) => q.id !== quotationId);
    setQuotations(quotationsRef.current);
  };

  const deleteMultipleQuotations = (quotationIds: string[]) => {
    const idSet = new Set(quotationIds);
    quotationsRef.current = quotationsRef.current.filter((q) => !idSet.has(q.id));
    setQuotations(quotationsRef.current);
  };

  const duplicateQuotation = (quotationId: string) => {
    const source = quotationsRef.current.find((q) => q.id === quotationId);
    if (!source) return;

    const newQuotation: Quotation = {
      ...source,
      id: `quot-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      quotationNumber: generateNextQuotationNumber(),
      quotationDate: new Date().toISOString().split("T")[0],
      validUntil: new Date(Date.now() + 15 * 86400000).toISOString().split("T")[0],
      status: "Draft",
      convertedOrderId: undefined,
      convertedAt: undefined,
      convertedPurchaseId: undefined,
      convertedPurchaseNumber: undefined,
      convertedPurchaseAt: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    quotationsRef.current = [newQuotation, ...quotationsRef.current];
    setQuotations(quotationsRef.current);
  };

  const convertQuotationToOrder = (
    quotationId: string
  ): { success: boolean; orderId?: string; orderNumber?: string; order?: Order; error?: string } => {
    const quot = quotationsRef.current.find((q) => q.id === quotationId);
    if (!quot) return { success: false, error: "Quotation not found" };

    if (quot.items.length === 0) {
      return { success: false, error: "Cannot convert an empty quotation with 0 items." };
    }

    // 1. Stock verification: Check if stock is available for every item
    const shortages: string[] = [];
    quot.items.forEach((item) => {
      const stock = getItemAvailableStock(item.productId, item.productName);
      const requested = (Number(item.quantity) || 0) + (Number(item.bon) || 0);

      if (!stock.hasPurchaseRecord) {
        shortages.push(
          `• "${item.productName}": No inventory record exists (Requested: ${requested}, Available: 0)`
        );
      } else if (stock.availableStock < requested) {
        shortages.push(
          `• "${item.productName}": Requested ${requested} units, but only ${stock.availableStock} in stock (Total Purchased: ${stock.totalPurchased}, Total Sold: ${stock.totalSold})`
        );
      }
    });

    if (shortages.length > 0) {
      return {
        success: false,
        error: `Insufficient stock to convert this quotation into a live sales order:\n\n${shortages.join(
          "\n"
        )}\n\nPlease purchase required inventory via Purchases (or Convert to Purchase first), or load into draft to adjust quantities.`,
      };
    }

    // 2. Build the live Order
    const nowIso = new Date().toISOString();
    const newOrderId = `ord-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    const newOrderNumber = generateNextOrderNumber(ordersRef.current);

    const orderItems: OrderItem[] = quot.items.map((it, idx) => ({
      id: `ord-item-${Date.now()}-${idx}`,
      productId: it.productId || `prod-quot-${idx}`,
      productName: it.productName,
      quantity: Number(it.quantity) || 1,
      rate: Number(it.rate) || 0,
      amount: Number(it.amount) || 0,
      batch: it.batch || "",
      exp: it.exp || "",
      bon: Number(it.bon) || 0,
      disc1: Number(it.disc1) || 0,
      disc2: Number(it.disc2) || 0,
      sTax: Number(it.sTax) || 0,
    }));

    const convertedOrder: Order = recalculateOrder({
      id: newOrderId,
      orderNumber: newOrderNumber,
      documentType: "invoice",
      customerName: quot.customerName,
      customerCode: quot.customerCode,
      customerAddress: quot.customerAddress,
      customerCity: quot.customerCity,
      customerPhone: quot.customerPhone,
      customerLicenseNo: quot.customerLicenseNo,
      customerNtn: quot.customerNtn,
      orderDate: nowIso.split("T")[0],
      salesman: quot.salesman || settings.defaultSalesman || "DIRECT",
      summaryNo: `QUOT-${quot.quotationNumber.replace(/[^a-zA-Z0-9]/g, "")}`,
      notes: `Order converted from Quotation #${quot.quotationNumber}. ${quot.notes || ""}`.trim(),
      items: orderItems,
      subtotal: quot.subtotal,
      discount: quot.discount,
      tax: quot.tax,
      advanceTax: quot.advanceTax || 0,
      grandTotal: quot.grandTotal,
      grandTotalInWords: quot.grandTotalInWords,
      paidAmount: 0,
      pendingAmount: quot.grandTotal,
      paymentStatus: "Unpaid",
      paymentMethod: "Cash",
      priceListVersion: currentActiveVersion?.versionName || "Price List v1",
      pdfTemplate: settings.defaultPdfTemplate || "nafees_ak",
      status: "Generated",
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // Sync with backend API
    fetch("/api/orders", {
      method: "POST",
      headers: getApiHeaders(true),
      body: JSON.stringify(convertedOrder),
    }).catch((err) => console.warn("Backend converted order sync notice:", err));

    // Save order synchronously into ref & React state: immediately deducts stock
    ordersRef.current = [convertedOrder, ...ordersRef.current];
    setOrders(ordersRef.current);

    // Auto-update or register customer into customers directory
    if (convertedOrder.customerName && convertedOrder.customerName.trim()) {
      const cName = convertedOrder.customerName.trim();
      setCustomers((prev) => {
        const existingIdx = prev.findIndex(
          (c) => c.name.toLowerCase().trim() === cName.toLowerCase()
        );
        if (existingIdx >= 0) {
          const existing = prev[existingIdx];
          const updated: Customer = {
            ...existing,
            name: cName,
            code: convertedOrder.customerCode || existing.code,
            address: convertedOrder.customerAddress || existing.address,
            city: convertedOrder.customerCity || existing.city,
            phone: convertedOrder.customerPhone || existing.phone,
            licenseNo: convertedOrder.customerLicenseNo || existing.licenseNo,
            ntn: convertedOrder.customerNtn || existing.ntn,
            updatedAt: nowIso,
          };
          const copy = [...prev];
          copy[existingIdx] = updated;
          return copy;
        } else {
          const newCust: Customer = {
            id: `cust-${Date.now()}`,
            name: cName,
            code: convertedOrder.customerCode || `CUST-${String(prev.length + 1).padStart(3, "0")}`,
            address: convertedOrder.customerAddress || "",
            city: convertedOrder.customerCity || "Sahiwal",
            phone: convertedOrder.customerPhone || "",
            licenseNo: convertedOrder.customerLicenseNo || "",
            ntn: convertedOrder.customerNtn || "",
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          return [newCust, ...prev];
        }
      });
    }

    // Update Quotation status synchronously in ref & React state
    quotationsRef.current = quotationsRef.current.map((q) =>
      q.id === quotationId
        ? {
            ...q,
            status: "Converted to Order",
            convertedOrderId: newOrderId,
            convertedAt: nowIso,
            updatedAt: nowIso,
          }
        : q
    );
    setQuotations(quotationsRef.current);

    return {
      success: true,
      orderId: newOrderId,
      orderNumber: newOrderNumber,
      order: convertedOrder,
    };
  };

  const convertQuotationToPurchase = (
    quotationId: string,
    options?: {
      supplierName?: string;
      supplierInvoiceNo?: string;
      purchaseDate?: string;
      paymentStatus?: "Paid" | "Credit" | "Partial";
      paymentMethod?: "Cash" | "Bank Transfer" | "Cheque" | "Credit";
      notes?: string;
      items?: PurchaseItem[];
    }
  ): { success: boolean; purchaseId?: string; purchaseNumber?: string; error?: string } => {
    const quot = quotations.find((q) => q.id === quotationId);
    if (!quot) return { success: false, error: "Quotation not found" };

    if ((!options?.items || options.items.length === 0) && quot.items.length === 0) {
      return { success: false, error: "Cannot convert an empty quotation with 0 items." };
    }

    const nowIso = new Date().toISOString();
    const newPurchaseId = `pur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newPurchaseNumber = generateNextPurchaseNumber();

    const finalItems: PurchaseItem[] =
      options?.items && options.items.length > 0
        ? options.items
        : quot.items.map((it, idx) => {
            const normName = normalizeStockKey(it.productName);
            const matched = currentProducts.find(
              (p) =>
                (it.productId && p.id === it.productId) ||
                (normName && normalizeStockKey(p.name) === normName)
            );
            const isPurchaseRateQuote = quot.quotationRateType === "purchase_rate";
            const rawRate = Number(it.rate) || 0;
            const derivedCostRate = isPurchaseRateQuote
              ? rawRate > 0
                ? rawRate
                : Number(it.costRate) || matched?.costPrice || 0
              : Number(it.costRate) || matched?.costPrice || (rawRate > 0 ? Math.round(rawRate * 0.78) : 0);
            const derivedSalePrice =
              Number(it.sellRate) ||
              matched?.price ||
              (!isPurchaseRateQuote && rawRate > 0
                ? rawRate
                : derivedCostRate > 0
                ? Math.round(derivedCostRate / 0.78)
                : 0);
            const qty = Math.max(1, Number(it.quantity) || 1);
            const bonVal = Math.max(0, Number(it.bon) || 0);
            const discVal = Math.max(0, Number(it.disc1) || 0);
            const gross = qty * derivedCostRate;
            const netAmt = Math.max(0, gross - (gross * discVal) / 100);

            return {
              id: `pitm-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
              productId:
                matched?.id ||
                it.productId ||
                `prod-custom-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
              productName: matched?.name || (it.productName || "").trim(),
              category: it.category || matched?.category || "General Supplies",
              batch: it.batch || "",
              exp: it.exp || "",
              costRate: derivedCostRate,
              salePrice: derivedSalePrice,
              quantity: qty,
              bon: bonVal,
              discPercent: discVal,
              taxPercent: Number(it.sTax) || 0,
              amount: netAmt,
            };
          });

    const subtotal = finalItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

    const newPurchase: PurchaseOrder = {
      id: newPurchaseId,
      purchaseNumber: newPurchaseNumber,
      supplierInvoiceNo: options?.supplierInvoiceNo?.trim() || quot.quotationNumber,
      supplierName: options?.supplierName?.trim() || quot.customerName || "Direct Supplier",
      supplierPhone: quot.customerPhone || "",
      supplierAddress: quot.customerAddress || "",
      purchaseDate: options?.purchaseDate || new Date().toISOString().split("T")[0],
      paymentStatus: options?.paymentStatus || "Paid",
      paymentMethod: options?.paymentMethod || "Cash",
      items: finalItems,
      subtotal,
      discount: 0,
      tax: 0,
      grandTotal: subtotal,
      notes:
        options?.notes?.trim() ||
        `Purchase created from Quotation #${quot.quotationNumber}${quot.notes ? `. ${quot.notes}` : ""}`,
      receivedBy: settings.defaultSalesman || settings.preparedBy || "Admin",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const saveRes = savePurchase(newPurchase);
    if (!saveRes.success) {
      return { success: false, error: saveRes.error || "Failed to save purchase order." };
    }

    quotationsRef.current = quotationsRef.current.map((q) =>
      q.id === quotationId
        ? {
            ...q,
            status: q.status === "Converted to Order" ? q.status : "Converted to Purchase",
            convertedPurchaseId: newPurchaseId,
            convertedPurchaseNumber: newPurchaseNumber,
            convertedPurchaseAt: nowIso,
            updatedAt: nowIso,
          }
        : q
    );
    setQuotations(quotationsRef.current);

    return { success: true, purchaseId: newPurchaseId, purchaseNumber: newPurchaseNumber };
  };

  const loadQuotationIntoDraft = (quotationId: string) => {
    const quot = quotationsRef.current.find((q) => q.id === quotationId);
    if (!quot) return;

    const orderItems: OrderItem[] = quot.items.map((it, idx) => ({
      id: `draft-item-${Date.now()}-${idx}`,
      productId: it.productId || `prod-quot-${idx}`,
      productName: it.productName,
      quantity: Number(it.quantity) || 1,
      rate: Number(it.rate) || 0,
      amount: Number(it.amount) || 0,
      batch: it.batch || "",
      exp: it.exp || "",
      bon: Number(it.bon) || 0,
      disc1: Number(it.disc1) || 0,
      disc2: Number(it.disc2) || 0,
      sTax: Number(it.sTax) || 0,
    }));

    const draft: Order = recalculateOrder({
      id: "draft-" + Date.now(),
      orderNumber: generateNextOrderNumber(ordersRef.current),
      documentType: "invoice",
      customerName: quot.customerName,
      customerCode: quot.customerCode,
      customerAddress: quot.customerAddress,
      customerCity: quot.customerCity,
      customerPhone: quot.customerPhone,
      customerLicenseNo: quot.customerLicenseNo,
      customerNtn: quot.customerNtn,
      orderDate: new Date().toISOString().split("T")[0],
      salesman: quot.salesman || settings.defaultSalesman || "DIRECT",
      summaryNo: `QUOT-${quot.quotationNumber.replace(/[^a-zA-Z0-9]/g, "")}`,
      notes: `Loaded from Quotation #${quot.quotationNumber}. ${quot.notes || ""}`.trim(),
      items: orderItems,
      subtotal: quot.subtotal,
      discount: quot.discount,
      tax: quot.tax,
      advanceTax: quot.advanceTax || 0,
      grandTotal: quot.grandTotal,
      grandTotalInWords: quot.grandTotalInWords,
      paidAmount: 0,
      pendingAmount: quot.grandTotal,
      paymentStatus: "Unpaid",
      paymentMethod: "Cash",
      priceListVersion: currentActiveVersion?.versionName || "Price List v1",
      pdfTemplate: settings.defaultPdfTemplate || "nafees_ak",
      status: "Draft",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    setDraftOrder(draft);
    setActiveNavTab("new-order");
  };

  const resetQuotationsToDefault = () => {
    setQuotations(INITIAL_QUOTATIONS);
    safeSetStorage(
      getAccountStorageKey(QUOTATIONS_KEY, loadedAccountIdRef.current),
      JSON.stringify(INITIAL_QUOTATIONS)
    );
  };

  // Stock Adjustment Management (Manual Increase / Decrease)
  const saveStockAdjustment = (
    adjustment: StockAdjustment
  ): { success: boolean; error?: string } => {
    if (!adjustment.productId && !adjustment.productName) {
      return { success: false, error: "Product selection is required for stock adjustment." };
    }
    const rawQty = Number(adjustment.quantity) || 0;
    if (rawQty <= 0) {
      return { success: false, error: "Adjustment quantity must be greater than 0." };
    }

    const norm = normalizeStockKey(adjustment.productName);
    const activeVer = priceListVersions.find((v) => v.id === activeVersionId) || priceListVersions[0];
    const matchedProd = (activeVer?.products || []).find((p) => {
      if (norm && normalizeStockKey(p.name) === norm) return true;
      if (adjustment.productId && p.id === adjustment.productId) {
        return !norm || normalizeStockKey(p.name) === norm;
      }
      return false;
    });

    const canonicalId = matchedProd?.id || adjustment.productId;
    const canonicalName = matchedProd?.name || adjustment.productName.trim();
    const stockBefore = getItemAvailableStock(canonicalId, canonicalName);

    let finalQty = rawQty;
    let finalNotes = adjustment.notes;

    if (adjustment.type === "Decrease") {
      if (stockBefore.availableStock <= 0) {
        return {
          success: false,
          error: `Cannot decrease "${canonicalName}". Available stock is already 0 units.`,
        };
      }
      if (rawQty > stockBefore.availableStock) {
        finalQty = stockBefore.availableStock;
        const capNote = `(Requested -${rawQty}, capped at remaining ${stockBefore.availableStock} units)`;
        finalNotes = finalNotes ? `${finalNotes} ${capNote}` : capNote;
      }
    } else if (!matchedProd && activeVer && canonicalName) {
      // If Increase is recorded for an unlisted product, register it in active catalog so it's visible in Stock
      const costVal = Math.max(0, Number(adjustment.unitCost) || 0);
      const newProd: Product = {
        id: canonicalId || `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: canonicalName,
        normalizedName: norm,
        category: adjustment.category || "General Supplies",
        price: costVal > 0 ? Math.round(costVal / 0.78) : 0,
        costPrice: costVal,
        productCode: adjustment.productCode || generateNextProductCode(activeVer.products, adjustment.category || "General Supplies"),
        sourcePriceListVersion: activeVer.versionName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setPriceListVersions((prev) =>
        prev.map((ver) =>
          ver.id === activeVer.id
            ? { ...ver, itemCount: ver.products.length + 1, products: [newProd, ...ver.products] }
            : ver
        )
      );
    }

    const finalNewStock =
      adjustment.type === "Increase"
        ? stockBefore.availableStock + finalQty
        : Math.max(0, stockBefore.availableStock - finalQty);

    const sanitizedAdjustment: StockAdjustment = {
      ...adjustment,
      productId: canonicalId,
      productName: canonicalName,
      productCode: matchedProd?.productCode || adjustment.productCode,
      category: matchedProd?.category || adjustment.category,
      quantity: finalQty,
      previousStock: stockBefore.availableStock,
      newStock: finalNewStock,
      totalValue: Math.round(finalQty * (Number(adjustment.unitCost) || 0)),
      notes: finalNotes,
      updatedAt: new Date().toISOString(),
    };

    setStockAdjustments((prev) => {
      const idx = prev.findIndex((a) => a.id === sanitizedAdjustment.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = sanitizedAdjustment;
        return copy;
      }
      return [sanitizedAdjustment, ...prev];
    });

    return { success: true };
  };

  const deleteStockAdjustment = (adjId: string, revertStock = false) => {
    const target = stockAdjustments.find((a) => a.id === adjId);
    
    // If it was a Decrease adjustment and revertStock is false, permanently deduct that quantity from purchases so stock does not bounce back
    if (target && target.type === "Decrease" && !revertStock) {
      const qty = Number(target.quantity) || 0;
      const prodName = (target.productName || "").toLowerCase().trim();
      let remainingToDeduct = qty;
      
      setPurchases((prev) =>
        prev.map((pur) => {
          if (remainingToDeduct <= 0) return pur;
          const updatedItems = pur.items.map((it) => {
            const itName = (it.productName || "").toLowerCase().trim();
            if ((target.productId && it.productId === target.productId) || (prodName && itName === prodName)) {
              const currentTotal = (Number(it.quantity) || 0);
              const deduct = Math.min(remainingToDeduct, currentTotal);
              remainingToDeduct -= deduct;
              return {
                ...it,
                quantity: Math.max(0, currentTotal - deduct),
              };
            }
            return it;
          });
          return { ...pur, items: updatedItems };
        })
      );
    }

    setStockAdjustments((prev) => prev.filter((a) => a.id !== adjId));
  };

  const deleteMultipleStockAdjustments = (adjIds: string[], revertStock = false) => {
    adjIds.forEach((id) => deleteStockAdjustment(id, revertStock));
  };

  const resetStockAdjustmentsToDefault = () => {
    setStockAdjustments(INITIAL_STOCK_ADJUSTMENTS);
    safeSetStorage(
      getAccountStorageKey(STOCK_ADJUSTMENTS_KEY, loadedAccountIdRef.current),
      JSON.stringify(INITIAL_STOCK_ADJUSTMENTS)
    );
  };

  // Complete Product Movement History across Purchases, Sales, Returns & Adjustments
  const getProductMovementHistory = (productIdOrName: string): ProductHistoryEntry[] => {
    if (!productIdOrName) return [];
    const matchedMaster = currentProducts.find(
      (p) => p.id === productIdOrName || normalizeStockKey(p.name) === normalizeStockKey(productIdOrName)
    );
    const targetId = matchedMaster?.id || productIdOrName;
    const targetNorm = normalizeStockKey(matchedMaster?.name || productIdOrName);

    type TimedHistoryEntry = ProductHistoryEntry & {
      _sortDate: number;
      _createdMs: number;
      _priority: number;
    };

    const parseDateMs = (d?: string) => {
      if (!d) return 0;
      const t = new Date(d).getTime();
      return Number.isFinite(t) ? t : 0;
    };

    const entries: TimedHistoryEntry[] = [];

    // 1. Inward Purchases
    purchases.forEach((pur) => {
      (pur.items || []).forEach((item) => {
        if (isSameStockItem(targetId, targetNorm, item.productId, item.productName)) {
          const qty = Number(item.quantity) || 0;
          const bon = Number(item.bon) || 0;
          const totalUnits = qty + bon;
          entries.push({
            id: `hist-pur-${pur.id}-${item.id}`,
            date: pur.purchaseDate,
            type: "Purchase",
            referenceNumber: pur.purchaseNumber,
            partyName: pur.supplierName || "Supplier",
            quantityChange: totalUnits,
            quantity: totalUnits,
            rate: Number(item.costRate) || 0,
            amount: Number(item.amount) || 0,
            batch: item.batch,
            exp: item.exp,
            notes: bon > 0 ? `Includes +${bon} Bonus Units` : pur.supplierInvoiceNo ? `Invoice #${pur.supplierInvoiceNo}` : undefined,
            _sortDate: parseDateMs(pur.purchaseDate),
            _createdMs: parseDateMs(pur.createdAt || pur.purchaseDate),
            _priority: 1,
          });
        }
      });
    });

    // 2. Outward Sales Orders
    orders.forEach((ord) => {
      (ord.items || []).forEach((item) => {
        if (isSameStockItem(targetId, targetNorm, item.productId, item.productName)) {
          const qty = Number(item.quantity) || 0;
          const bon = Number(item.bon) || 0;
          const totalUnits = qty + bon;
          entries.push({
            id: `hist-ord-${ord.id}-${item.id}`,
            date: ord.orderDate,
            type: "Sale",
            referenceNumber: ord.orderNumber,
            partyName: ord.customerName || "Walk-in Customer",
            quantityChange: -totalUnits,
            quantity: totalUnits,
            rate: Number(item.rate) || 0,
            amount: Number(item.amount) || 0,
            batch: item.batch,
            exp: item.exp,
            notes: bon > 0 ? `Includes ${bon} Bonus Units` : undefined,
            _sortDate: parseDateMs(ord.orderDate),
            _createdMs: parseDateMs(ord.createdAt || ord.orderDate),
            _priority: 3,
          });
        }
      });
    });

    // 3. Returns (Customer Return = +Stock; Supplier Return = -Stock)
    returns.forEach((ret) => {
      (ret.items || []).forEach((item) => {
        if (isSameStockItem(targetId, targetNorm, item.productId, item.productName)) {
          const qty = Number(item.quantity) || 0;
          const isSaleReturn = ret.returnType === "Sale Return";
          const restockable = !isSaleReturn || item.condition === "Restockable";
          const delta = isSaleReturn ? (restockable ? qty : 0) : -qty;
          entries.push({
            id: `hist-ret-${ret.id}-${item.id}`,
            date: ret.returnDate,
            type: isSaleReturn ? "Sale Return" : "Purchase Return",
            referenceNumber: ret.returnNumber,
            partyName: ret.partyName || "Party",
            quantityChange: delta,
            quantity: qty,
            rate: Number(item.unitRate) || 0,
            amount: Number(item.amount) || 0,
            reason: item.reason,
            batch: item.batch,
            notes: isSaleReturn && !restockable ? `${ret.actionTaken} (${item.condition})` : ret.actionTaken,
            _sortDate: parseDateMs(ret.returnDate),
            _createdMs: parseDateMs(ret.createdAt || ret.returnDate),
            _priority: 2,
          });
        }
      });
    });

    // 4. Stock Adjustments (Increase = +Stock; Decrease = -Stock)
    stockAdjustments.forEach((adj) => {
      if (isSameStockItem(targetId, targetNorm, adj.productId, adj.productName)) {
        const qty = Number(adj.quantity) || 0;
        const isIncrease = adj.type === "Increase";
        entries.push({
          id: `hist-adj-${adj.id}`,
          date: adj.date,
          type: "Stock Adjustment",
          referenceNumber: adj.adjustmentNumber,
          partyName: adj.adjustedBy || "Store Manager",
          quantityChange: isIncrease ? qty : -qty,
          quantity: qty,
          rate: Number(adj.unitCost) || 0,
          amount: Number(adj.totalValue) || 0,
          batch: adj.batch,
          exp: adj.exp,
          reason: typeof adj.reason === "string" ? adj.reason : undefined,
          notes: `${adj.type}: ${adj.previousStock} -> ${adj.newStock}`,
          _sortDate: parseDateMs(adj.date),
          _createdMs: parseDateMs(adj.createdAt || adj.date),
          _priority: isIncrease ? 1 : 4,
        });
      }
    });

    // Sort chronologically ascending first to compute accurate runningStock balance
    entries.sort((a, b) => {
      if (a._sortDate !== b._sortDate) return a._sortDate - b._sortDate;
      if (a._createdMs !== b._createdMs) return a._createdMs - b._createdMs;
      return a._priority - b._priority;
    });

    let running = 0;
    const withRunning: ProductHistoryEntry[] = entries.map(({ _sortDate, _createdMs, _priority, ...entry }) => {
      running = Math.max(0, running + entry.quantityChange);
      return {
        ...entry,
        runningStock: running,
      };
    });

    // Return newest-first for ledger display
    return withRunning.reverse();
  };

  // Stock Summary & Inventory Health calculation (includes catalog + any purchased/adjusted items)
  const getStockSummaries = (): StockSummaryItem[] => {
    const buildSummaryForProduct = (product: Product): StockSummaryItem => {
      const normName = normalizeStockKey(product.normalizedName || product.name);

      // Total units purchased (including bonus)
      let totalPurchased = 0;
      let purchaseCostSum = 0;
      let purchaseCount = 0;

      purchases.forEach((pur) => {
        pur.items.forEach((item) => {
          if (isSameStockItem(product.id, normName, item.productId, item.productName)) {
            const qty = Number(item.quantity) || 0;
            const bon = Number(item.bon) || 0;
            totalPurchased += qty + bon;
            purchaseCostSum += Number(item.costRate) || 0;
            purchaseCount++;
          }
        });
      });

      // Total units sold
      let totalSold = 0;
      orders.forEach((ord) => {
        ord.items.forEach((item) => {
          if (isSameStockItem(product.id, normName, item.productId, item.productName)) {
            const qty = Number(item.quantity) || 0;
            const bon = Number(item.bon) || 0;
            totalSold += qty + bon;
          }
        });
      });

      // Total returns calculation
      let totalSaleReturns = 0;
      let totalPurchaseReturns = 0;

      returns.forEach((ret) => {
        ret.items.forEach((item) => {
          if (isSameStockItem(product.id, normName, item.productId, item.productName)) {
            const qty = Number(item.quantity) || 0;
            if (ret.returnType === "Sale Return") {
              if (item.condition === "Restockable") {
                totalSaleReturns += qty;
              }
            } else if (ret.returnType === "Purchase Return") {
              totalPurchaseReturns += qty;
            }
          }
        });
      });

      // Stock Adjustments (+ increases, - decreases)
      let totalAdjustedIncrease = 0;
      let totalAdjustedDecrease = 0;
      stockAdjustments.forEach((adj) => {
        if (isSameStockItem(product.id, normName, adj.productId, adj.productName)) {
          const qty = Number(adj.quantity) || 0;
          if (adj.type === "Increase") {
            totalAdjustedIncrease += qty;
          } else if (adj.type === "Decrease") {
            totalAdjustedDecrease += qty;
          }
        }
      });
      const netAdjusted = totalAdjustedIncrease - totalAdjustedDecrease;

      // Strict stock calculation: Available Stock = Total Purchased - Total Sold + Returns + Net Adjustments
      const availableStock = Math.max(0, totalPurchased - totalSold + totalSaleReturns - totalPurchaseReturns + netAdjusted);
      const defaultCost = product.costPrice !== undefined ? Number(product.costPrice) : product.price * 0.78;
      const avgUnitCost = purchaseCount > 0 ? purchaseCostSum / purchaseCount : defaultCost;
      const salePrice = product.price;

      let status: "In Stock" | "Low Stock" | "Out of Stock" = "Out of Stock";
      if (availableStock === 0) {
        status = "Out of Stock";
      } else if (availableStock < 10) {
        status = "Low Stock";
      } else {
        status = "In Stock";
      }

      return {
        productId: product.id,
        productName: product.name,
        productCode: product.productCode,
        category: product.category,
        currentStock: availableStock,
        availableStock,
        hasPurchaseRecord: (totalPurchased + totalAdjustedIncrease) > 0,
        unitCost: Math.round(avgUnitCost),
        salePrice,
        totalSold,
        totalPurchased,
        totalReturned: totalSaleReturns + totalPurchaseReturns,
        totalAdjusted: netAdjusted,
        totalAdjustedIncrease,
        totalAdjustedDecrease,
        stockValueCost: Math.round(availableStock * avgUnitCost),
        stockValueRetail: availableStock * salePrice,
        status,
      };
    };

    const summaries = currentProducts.map(buildSummaryForProduct);
    const coveredNorms = new Set(currentProducts.map((p) => normalizeStockKey(p.name)));
    const coveredIds = new Set(currentProducts.map((p) => p.id));

    // Also include any purchased/adjusted item not yet matched in currentProducts so nothing is ever hidden
    const extraProducts: Product[] = [];
    purchases.forEach((pur) => {
      (pur.items || []).forEach((it) => {
        const norm = normalizeStockKey(it.productName);
        if (!norm || coveredNorms.has(norm)) return;
        const safeId =
          it.productId && !coveredIds.has(it.productId)
            ? it.productId
            : `prod-extra-${norm.replace(/[^a-z0-9]+/g, "-")}-${extraProducts.length}`;
        coveredNorms.add(norm);
        coveredIds.add(safeId);
        extraProducts.push({
          id: safeId,
          name: (it.productName || "").trim(),
          normalizedName: norm,
          category: it.category || "General Supplies",
          price: Number(it.salePrice) || Math.round((Number(it.costRate) || 0) / 0.78),
          costPrice: Number(it.costRate) || 0,
          sourcePriceListVersion: currentActiveVersion?.versionName || "Price List v1",
          createdAt: pur.createdAt,
          updatedAt: pur.updatedAt,
        });
      });
    });

    stockAdjustments.forEach((adj) => {
      const norm = normalizeStockKey(adj.productName);
      if (!norm || coveredNorms.has(norm)) return;
      const safeId =
        adj.productId && !coveredIds.has(adj.productId)
          ? adj.productId
          : `prod-extra-adj-${norm.replace(/[^a-z0-9]+/g, "-")}-${extraProducts.length}`;
      coveredNorms.add(norm);
      coveredIds.add(safeId);
      extraProducts.push({
        id: safeId,
        name: (adj.productName || "").trim(),
        normalizedName: norm,
        category: adj.category || "General Supplies",
        price: adj.unitCost > 0 ? Math.round(adj.unitCost / 0.78) : 0,
        costPrice: Number(adj.unitCost) || 0,
        productCode: adj.productCode,
        sourcePriceListVersion: currentActiveVersion?.versionName || "Price List v1",
        createdAt: adj.createdAt,
        updatedAt: adj.updatedAt,
      });
    });

    return [...summaries, ...extraProducts.map(buildSummaryForProduct)];
  };

  // Export / Import (scoped to active account)
  const exportDatabaseJson = (): string => {
    return JSON.stringify(
      {
        settings,
        priceListVersions,
        activeVersionId,
        orders,
        purchases,
        returns,
        customers,
        expenses,
        investors,
        distributions,
        quotations,
        stockAdjustments,
        recoveries,
        exportedAt: new Date().toISOString(),
        version: "2.4",
      },
      null,
      2
    );
  };

  const importDatabaseJson = (jsonStr: string): boolean => {
    try {
      const data = JSON.parse(jsonStr);
      if (!data || typeof data !== "object") return false;
      const normalized = normalizeAccountDatasetDocNumbers({
        settings: data.settings ? { ...DEFAULT_SETTINGS, ...data.settings } : settings,
        priceListVersions:
          Array.isArray(data.priceListVersions) && data.priceListVersions.length > 0
            ? data.priceListVersions.map((v: PriceListVersion) => ({
                ...v,
                products: sanitizeProductsWithCodes(v.products || []),
              }))
            : priceListVersions,
        activeVersionId: data.activeVersionId || activeVersionId,
        orders: Array.isArray(data.orders) ? data.orders : orders,
        purchases: Array.isArray(data.purchases) ? data.purchases : purchases,
        returns: Array.isArray(data.returns) ? data.returns : returns,
        customers: Array.isArray(data.customers) ? data.customers : customers,
        expenses: Array.isArray(data.expenses) ? data.expenses : expenses,
        investors: Array.isArray(data.investors) ? data.investors : investors,
        distributions: Array.isArray(data.distributions) ? data.distributions : distributions,
        quotations: Array.isArray(data.quotations) ? data.quotations : quotations,
        stockAdjustments: Array.isArray(data.stockAdjustments) ? data.stockAdjustments : stockAdjustments,
        recoveries: Array.isArray(data.recoveries) ? data.recoveries : recoveries,
      });

      if (data.settings) setSettings(normalized.settings);
      if (Array.isArray(data.priceListVersions) && data.priceListVersions.length > 0) {
        setPriceListVersions(normalized.priceListVersions);
        priceListVersionsRef.current = normalized.priceListVersions;
        const targetVerId =
          data.activeVersionId &&
          normalized.priceListVersions.some((v: PriceListVersion) => v.id === data.activeVersionId)
            ? data.activeVersionId
            : normalized.priceListVersions[0].id;
        setActiveVersionId(targetVerId);
        activeVersionIdRef.current = targetVerId;
      } else if (data.activeVersionId) {
        setActiveVersionId(data.activeVersionId);
        activeVersionIdRef.current = data.activeVersionId;
      }
      if (Array.isArray(data.orders)) {
        setOrders(normalized.orders);
        ordersRef.current = normalized.orders;
      }
      if (Array.isArray(data.purchases)) {
        setPurchases(normalized.purchases);
        purchasesRef.current = normalized.purchases;
      }
      if (Array.isArray(data.returns)) {
        setReturns(normalized.returns);
        returnsRef.current = normalized.returns;
      }
      if (Array.isArray(data.customers)) setCustomers(normalized.customers);
      if (Array.isArray(data.expenses)) {
        setExpenses(normalized.expenses);
        expensesRef.current = normalized.expenses;
      }
      if (Array.isArray(data.investors)) setInvestors(normalized.investors);
      if (Array.isArray(data.distributions)) setDistributions(normalized.distributions);
      if (Array.isArray(data.quotations)) {
        setQuotations(normalized.quotations);
        quotationsRef.current = normalized.quotations;
      }
      if (Array.isArray(data.stockAdjustments)) {
        setStockAdjustments(normalized.stockAdjustments);
        stockAdjustmentsRef.current = normalized.stockAdjustments;
      }
      if (Array.isArray(data.recoveries)) setRecoveries(normalized.recoveries);

      safeSetStorage(getAccountStorageKey(DB_INITIALIZED_KEY, loadedAccountIdRef.current), "true");
      return true;
    } catch (e) {
      console.error("Failed to import JSON data", e);
      return false;
    }
  };

  const resetToDefaultCatalog = () => {
    const today = new Date().toISOString().split("T")[0];
    const emptyVersion: PriceListVersion = {
      id: "ver-1",
      versionName: "Price List v1",
      versionNumber: 1,
      effectiveDate: today,
      isCurrent: true,
      itemCount: 0,
      notes: "Catalog reset to 0 items.",
      products: [],
    };
    const nextVersions = [emptyVersion];
    priceListVersionsRef.current = nextVersions;
    activeVersionIdRef.current = emptyVersion.id;
    setPriceListVersions(nextVersions);
    setActiveVersionId(emptyVersion.id);
    safeSetStorage(
      getAccountStorageKey(VERSIONS_KEY, loadedAccountIdRef.current),
      JSON.stringify(nextVersions)
    );
    safeSetStorage(
      getAccountStorageKey(ACTIVE_VERSION_KEY, loadedAccountIdRef.current),
      emptyVersion.id
    );
  };

  // Multi-Account / Multi-Distribution Workspace Actions
  const flushCurrentAccountState = () => {
    const currentId = loadedAccountIdRef.current;
    writeAccountDatasetToStorage(currentId, {
      settings,
      priceListVersions,
      activeVersionId,
      orders,
      purchases,
      returns,
      customers,
      expenses,
      investors,
      distributions,
      quotations,
      stockAdjustments,
      recoveries,
    });
  };

  const applyDatasetToActiveState = (targetId: string, dataset: AccountDataset) => {
    loadedAccountIdRef.current = targetId;
    priceListVersionsRef.current = dataset.priceListVersions;
    activeVersionIdRef.current = dataset.activeVersionId;
    ordersRef.current = dataset.orders;
    purchasesRef.current = dataset.purchases;
    quotationsRef.current = dataset.quotations;
    returnsRef.current = dataset.returns;
    expensesRef.current = dataset.expenses;
    stockAdjustmentsRef.current = dataset.stockAdjustments;

    setSettings(dataset.settings);
    setPriceListVersions(dataset.priceListVersions);
    setActiveVersionId(dataset.activeVersionId);
    setOrders(dataset.orders);
    setPurchases(dataset.purchases);
    setReturns(dataset.returns);
    setCustomers(dataset.customers);
    setExpenses(dataset.expenses);
    setInvestors(dataset.investors);
    setDistributions(dataset.distributions);
    setQuotations(dataset.quotations);
    setStockAdjustments(dataset.stockAdjustments);
    setRecoveries(dataset.recoveries);

    const today = new Date().toISOString().split("T")[0];
    const activeVer =
      dataset.priceListVersions.find((v) => v.id === dataset.activeVersionId) ||
      dataset.priceListVersions[0];

    const mode = dataset.settings.defaultSaleDocumentMode || "auto";
    setSaleDocSelectionModeState(mode);
    const resolvedDocType = resolveAutoSaleDocumentType(
      { paymentMethod: "Cash", paymentStatus: "Paid" },
      mode
    );
    const resolvedTpl = resolveTemplateForDocType(resolvedDocType, dataset.settings.defaultPdfTemplate);

    setDraftOrder({
      id: "draft-" + Date.now(),
      orderNumber: getNextNumericDocNumber(dataset.orders.map((o) => o.orderNumber)),
      documentType: resolvedDocType,
      customerName: "",
      customerCode: "",
      customerAddress: "",
      customerCity: "Sahiwal",
      customerPhone: "",
      customerLicenseNo: "",
      customerNtn: "",
      orderDate: today,
      salesman: dataset.settings.defaultSalesman || "ADNAN",
      summaryNo: "",
      notes: "",
      items: [],
      subtotal: 0,
      discount: 0,
      tax: 0,
      advanceTax: 0,
      grandTotal: 0,
      grandTotalInWords: "Rupee Zero",
      paidAmount: 0,
      pendingAmount: 0,
      previousPendingAmount: 0,
      carriedLedgerPending: 0,
      paymentStatus: "Paid",
      paymentMethod: "Cash",
      dueDate: "",
      paymentNotes: "",
      priceListVersion: activeVer ? activeVer.versionName : "Price List v1",
      pdfTemplate: resolvedTpl,
      status: "Draft",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    setSelectedPreviewOrder(null);
    setPreselectedRecoveryCustomer(null);
    setPreselectedReturnOrderNumber(null);
    setPreselectedReturnPurchaseRef(null);
    setActiveAccountId(targetId);
  };

  const switchAccount = (targetId: string) => {
    if (!targetId || targetId === loadedAccountIdRef.current) return;
    if (!accounts.some((a) => a.id === targetId)) return;

    flushCurrentAccountState();
    const dataset = loadAccountDatasetFromStorage(targetId);
    applyDatasetToActiveState(targetId, dataset);
    markCloudDirty(targetId, "settings");
  };

  const createAccount = (payload: {
    name: string;
    businessType: AccountBusinessType;
    city?: string;
    phone?: string;
    address?: string;
    salesman?: string;
    notes?: string;
    colorTag?: DistributionAccount["colorTag"];
    templateMode: NewAccountTemplateMode;
    importJsonData?: string;
  }): { success: boolean; account?: DistributionAccount; error?: string } => {
    const cleanName = (payload.name || "").trim();
    if (!cleanName) {
      return { success: false, error: "Account / distribution name is required." };
    }

    flushCurrentAccountState();

    const nowIso = new Date().toISOString();
    const today = nowIso.split("T")[0];
    const newId = `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const baseSettings: PharmacySettings = {
      ...DEFAULT_SETTINGS,
      pharmacyName: cleanName,
      address: payload.address?.trim() || payload.city?.trim() || "",
      phone: payload.phone?.trim() || "",
      licenseNo: "",
      ntn: "",
      defaultSalesman: payload.salesman?.trim() || settings.defaultSalesman || "Salesman",
      preparedBy: payload.salesman?.trim() || settings.preparedBy || "",
      printedBy: payload.salesman?.trim() || settings.printedBy || "",
      logoUrl: undefined,
      signatureUrl: undefined,
    };

    let dataset: AccountDataset = {
      settings: baseSettings,
      priceListVersions: [
        {
          id: "ver-1",
          versionName: "Price List v1",
          versionNumber: 1,
          effectiveDate: today,
          isCurrent: true,
          itemCount: 0,
          notes: `Inventory list for ${cleanName}`,
          products: [],
        },
      ],
      activeVersionId: "ver-1",
      orders: [],
      purchases: [],
      returns: [],
      customers: [],
      expenses: [],
      investors: [],
      distributions: [],
      quotations: [],
      stockAdjustments: [],
      recoveries: [],
    };

    if (payload.importJsonData && payload.importJsonData.trim()) {
      try {
        const parsed = JSON.parse(payload.importJsonData);
        if (!parsed || typeof parsed !== "object") {
          return { success: false, error: "Invalid JSON backup file format." };
        }
        if (parsed.settings) {
          dataset.settings = {
            ...baseSettings,
            ...parsed.settings,
            pharmacyName: parsed.settings.pharmacyName || cleanName,
          };
        }
        if (Array.isArray(parsed.priceListVersions) && parsed.priceListVersions.length > 0) {
          dataset.priceListVersions = parsed.priceListVersions.map((v: PriceListVersion) => ({
            ...v,
            products: sanitizeProductsWithCodes(v.products || []),
          }));
          dataset.activeVersionId =
            parsed.activeVersionId &&
            dataset.priceListVersions.some((v) => v.id === parsed.activeVersionId)
              ? parsed.activeVersionId
              : dataset.priceListVersions[0].id;
        }
        if (Array.isArray(parsed.orders)) dataset.orders = parsed.orders;
        if (Array.isArray(parsed.purchases)) dataset.purchases = parsed.purchases;
        if (Array.isArray(parsed.returns)) dataset.returns = parsed.returns;
        if (Array.isArray(parsed.customers)) dataset.customers = parsed.customers;
        if (Array.isArray(parsed.expenses)) dataset.expenses = parsed.expenses;
        if (Array.isArray(parsed.investors)) dataset.investors = parsed.investors;
        if (Array.isArray(parsed.distributions)) dataset.distributions = parsed.distributions;
        if (Array.isArray(parsed.quotations)) dataset.quotations = parsed.quotations;
        if (Array.isArray(parsed.stockAdjustments)) dataset.stockAdjustments = parsed.stockAdjustments;
        if (Array.isArray(parsed.recoveries)) dataset.recoveries = parsed.recoveries;
      } catch {
        return { success: false, error: "Could not parse the uploaded JSON backup file." };
      }
    } else if (payload.templateMode === "catalog_only") {
      const clonedVersions: PriceListVersion[] = JSON.parse(JSON.stringify(priceListVersions));
      dataset.priceListVersions = clonedVersions;
      dataset.activeVersionId =
        clonedVersions.find((v) => v.id === activeVersionId)?.id || clonedVersions[0]?.id || "ver-1";
    } else if (payload.templateMode === "clone_current") {
      dataset = {
        settings: {
          ...JSON.parse(JSON.stringify(settings)),
          pharmacyName: cleanName,
          address: payload.address?.trim() || settings.address,
          phone: payload.phone?.trim() || settings.phone,
          defaultSalesman: payload.salesman?.trim() || settings.defaultSalesman,
        },
        priceListVersions: JSON.parse(JSON.stringify(priceListVersions)),
        activeVersionId,
        orders: JSON.parse(JSON.stringify(orders)),
        purchases: JSON.parse(JSON.stringify(purchases)),
        returns: JSON.parse(JSON.stringify(returns)),
        customers: JSON.parse(JSON.stringify(customers)),
        expenses: JSON.parse(JSON.stringify(expenses)),
        investors: JSON.parse(JSON.stringify(investors)),
        distributions: JSON.parse(JSON.stringify(distributions)),
        quotations: JSON.parse(JSON.stringify(quotations)),
        stockAdjustments: JSON.parse(JSON.stringify(stockAdjustments)),
        recoveries: JSON.parse(JSON.stringify(recoveries)),
      };
    }

    writeAccountDatasetToStorage(newId, dataset);

    const newAccount: DistributionAccount = {
      id: newId,
      name: cleanName,
      businessType: payload.businessType || "Distribution",
      city: payload.city?.trim() || "",
      phone: payload.phone?.trim() || dataset.settings.phone || "",
      address: payload.address?.trim() || dataset.settings.address || "",
      salesman: payload.salesman?.trim() || dataset.settings.defaultSalesman || "",
      notes: payload.notes?.trim() || "",
      colorTag: payload.colorTag || "emerald",
      isDefault: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setAccounts((prev) => [...prev, newAccount]);
    applyDatasetToActiveState(newId, dataset);
    markCloudWorkspaceAllDirty(newId);
    return { success: true, account: newAccount };
  };

  const updateAccount = (accountId: string, updates: Partial<DistributionAccount>) => {
    const nowIso = new Date().toISOString();
    setAccounts((prev) =>
      prev.map((acc) => (acc.id === accountId ? { ...acc, ...updates, updatedAt: nowIso } : acc))
    );

    if (accountId === loadedAccountIdRef.current) {
      setSettings((prev) => ({
        ...prev,
        ...(updates.name !== undefined && updates.name.trim() ? { pharmacyName: updates.name.trim() } : {}),
        ...(updates.address !== undefined ? { address: updates.address } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.salesman !== undefined ? { defaultSalesman: updates.salesman } : {}),
      }));
    } else {
      const targetDataset = loadAccountDatasetFromStorage(accountId);
      targetDataset.settings = {
        ...targetDataset.settings,
        ...(updates.name !== undefined && updates.name.trim() ? { pharmacyName: updates.name.trim() } : {}),
        ...(updates.address !== undefined ? { address: updates.address } : {}),
        ...(updates.phone !== undefined ? { phone: updates.phone } : {}),
        ...(updates.salesman !== undefined ? { defaultSalesman: updates.salesman } : {}),
      };
      writeAccountDatasetToStorage(accountId, targetDataset);
      markCloudDirty(accountId, "settings");
    }
  };

  const deleteAccount = (accountId: string): { success: boolean; error?: string } => {
    const target = accounts.find((a) => a.id === accountId);
    if (!target) return { success: false, error: "Account not found." };
    if (accounts.length <= 1) {
      return { success: false, error: "At least one account must remain active." };
    }

    let remaining = accounts.filter((a) => a.id !== accountId);
    if (!remaining.some((a) => a.isDefault) && remaining.length > 0) {
      remaining = remaining.map((acc, idx) =>
        idx === 0 ? { ...acc, isDefault: true } : acc
      );
    }

    if (loadedAccountIdRef.current === accountId) {
      const fallback = remaining[0];
      const dataset = loadAccountDatasetFromStorage(fallback.id);
      applyDatasetToActiveState(fallback.id, dataset);
      safeSetStorage(ACTIVE_ACCOUNT_ID_KEY, fallback.id);
    }

    ACCOUNT_DATA_KEYS.forEach((baseKey) => {
      safeRemoveStorage(getAccountStorageKey(baseKey, accountId));
    });

    fetch(`/api/accounts/${encodeURIComponent(accountId)}`, { method: "DELETE" }).catch(() => {});

    safeSetStorage(ACCOUNTS_LIST_KEY, JSON.stringify(remaining));
    setAccounts(remaining);
    if (remaining[0]) {
      markCloudDirty(remaining[0].id, "settings");
    }
    return { success: true };
  };

  const computeStatsForDataset = (dataset: AccountDataset): AccountSummaryStats => {
    const activeVer =
      dataset.priceListVersions.find((v) => v.id === dataset.activeVersionId) ||
      dataset.priceListVersions[0];
    const productsList = activeVer?.products || [];

    const purchasedMap = new Map<string, number>();
    const soldMap = new Map<string, number>();
    const returnsMap = new Map<string, number>();
    const adjMap = new Map<string, number>();

    dataset.purchases.forEach((pur) => {
      (pur.items || []).forEach((it) => {
        const key = normalizeStockKey(it.productName);
        if (!key) return;
        purchasedMap.set(key, (purchasedMap.get(key) || 0) + (Number(it.quantity) || 0) + (Number(it.bon) || 0));
      });
    });
    dataset.orders.forEach((ord) => {
      (ord.items || []).forEach((it) => {
        const key = normalizeStockKey(it.productName);
        if (!key) return;
        soldMap.set(key, (soldMap.get(key) || 0) + (Number(it.quantity) || 0) + (Number(it.bon) || 0));
      });
    });
    dataset.returns.forEach((ret) => {
      (ret.items || []).forEach((it) => {
        const key = normalizeStockKey(it.productName);
        if (!key) return;
        const qty = Number(it.quantity) || 0;
        if (ret.returnType === "Sale Return" && it.condition === "Restockable") {
          returnsMap.set(key, (returnsMap.get(key) || 0) + qty);
        } else if (ret.returnType === "Purchase Return") {
          returnsMap.set(key, (returnsMap.get(key) || 0) - qty);
        }
      });
    });
    dataset.stockAdjustments.forEach((adj) => {
      const key = normalizeStockKey(adj.productName);
      if (!key) return;
      const qty = Number(adj.quantity) || 0;
      adjMap.set(key, (adjMap.get(key) || 0) + (adj.type === "Increase" ? qty : -qty));
    });

    const allKeys = new Set<string>([
      ...productsList.map((p) => normalizeStockKey(p.name)).filter(Boolean),
      ...purchasedMap.keys(),
      ...adjMap.keys(),
    ]);

    let inStockCount = 0;
    let totalStockUnits = 0;
    allKeys.forEach((key) => {
      const net = Math.max(
        0,
        (purchasedMap.get(key) || 0) -
          (soldMap.get(key) || 0) +
          (returnsMap.get(key) || 0) +
          (adjMap.get(key) || 0)
      );
      if (net > 0) {
        inStockCount++;
        totalStockUnits += net;
      }
    });

    const totalSalesAmount = dataset.orders.reduce((sum, o) => sum + (Number(o.grandTotal) || 0), 0);
    const totalPendingDues = dataset.orders.reduce((sum, o) => sum + (Number(o.pendingAmount) || 0), 0);

    return {
      productCount: productsList.length,
      inStockCount,
      totalStockUnits,
      ordersCount: dataset.orders.length,
      purchasesCount: dataset.purchases.length,
      customersCount: dataset.customers.length,
      totalSalesAmount,
      totalPendingDues,
      pharmacyName: dataset.settings.pharmacyName,
    };
  };

  const getAccountSummaryStats = (accountId: string): AccountSummaryStats => {
    if (accountId === loadedAccountIdRef.current) {
      return computeStatsForDataset({
        settings,
        priceListVersions,
        activeVersionId,
        orders,
        purchases,
        returns,
        customers,
        expenses,
        investors,
        distributions,
        quotations,
        stockAdjustments,
        recoveries,
      });
    }
    return computeStatsForDataset(loadAccountDatasetFromStorage(accountId));
  };

  const exportAccountBackupJson = (accountId: string): string => {
    if (accountId === loadedAccountIdRef.current) {
      return exportDatabaseJson();
    }
    const ds = loadAccountDatasetFromStorage(accountId);
    return JSON.stringify(
      {
        ...ds,
        exportedAt: new Date().toISOString(),
        version: "2.4",
      },
      null,
      2
    );
  };

  const importBackupIntoAccount = (
    accountId: string,
    jsonStr: string
  ): { success: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== "object") {
        return { success: false, error: "Invalid JSON backup file." };
      }
      if (accountId === loadedAccountIdRef.current) {
        const ok = importDatabaseJson(jsonStr);
        return ok ? { success: true } : { success: false, error: "Failed to restore backup." };
      }

      const currentDs = loadAccountDatasetFromStorage(accountId);
      const rawUpdatedDs: AccountDataset = {
        settings: parsed.settings ? { ...currentDs.settings, ...parsed.settings } : currentDs.settings,
        priceListVersions:
          Array.isArray(parsed.priceListVersions) && parsed.priceListVersions.length > 0
            ? parsed.priceListVersions.map((v: PriceListVersion) => ({
                ...v,
                products: sanitizeProductsWithCodes(v.products || []),
              }))
            : currentDs.priceListVersions,
        activeVersionId: parsed.activeVersionId || currentDs.activeVersionId,
        orders: Array.isArray(parsed.orders) ? parsed.orders : currentDs.orders,
        purchases: Array.isArray(parsed.purchases) ? parsed.purchases : currentDs.purchases,
        returns: Array.isArray(parsed.returns) ? parsed.returns : currentDs.returns,
        customers: Array.isArray(parsed.customers) ? parsed.customers : currentDs.customers,
        expenses: Array.isArray(parsed.expenses) ? parsed.expenses : currentDs.expenses,
        investors: Array.isArray(parsed.investors) ? parsed.investors : currentDs.investors,
        distributions: Array.isArray(parsed.distributions) ? parsed.distributions : currentDs.distributions,
        quotations: Array.isArray(parsed.quotations) ? parsed.quotations : currentDs.quotations,
        stockAdjustments: Array.isArray(parsed.stockAdjustments) ? parsed.stockAdjustments : currentDs.stockAdjustments,
        recoveries: Array.isArray(parsed.recoveries) ? parsed.recoveries : currentDs.recoveries,
      };
      const updatedDs = normalizeAccountDatasetDocNumbers(rawUpdatedDs);
      if (
        updatedDs.priceListVersions.length > 0 &&
        !updatedDs.priceListVersions.some((v) => v.id === updatedDs.activeVersionId)
      ) {
        updatedDs.activeVersionId = updatedDs.priceListVersions[0].id;
      }
      writeAccountDatasetToStorage(accountId, updatedDs);
      markCloudWorkspaceAllDirty(accountId);
      return { success: true };
    } catch {
      return { success: false, error: "Invalid JSON backup file." };
    }
  };

  return (
    <AppContext.Provider
      value={{
        settings,
        updateSettings,
        priceListVersions,
        activeVersionId,
        setActiveVersionId,
        currentProducts,
        saveNewPriceListVersion,
        addProductToMaster,
        updateProductInMaster,
        deleteProductFromMaster,
        deleteMultipleProducts,
        resetToDefaultCatalog,
        recalculateOrder,
        orders,
        saveOrder,
        duplicateOrder,
        loadOrderIntoDraft,
        loadPreviousInvoiceIntoNewOrder,
        deleteOrder,
        deleteMultipleOrders,
        recordOrderPayment,
        updateOrderPayment,
        draftOrder,
        setDraftOrder,
        saleDocSelectionMode,
        setSaleDocSelectionMode,
        setDraftDocumentType,
        syncDraftAutoDocType,
        updateOrderDocumentMeta,
        resetDraftOrder,
        addItemToDraft,
        updateDraftItem,
        removeDraftItem,
        deleteMultipleDraftItems,
        customers,
        saveCustomer,
        deleteCustomer,
        deleteMultipleCustomers,
        getCustomerPendingDues,
        findMatchingCustomers,
        startNewOrderWithCustomer,
        resetCustomersToDefault,
        purchases,
        savePurchase,
        deletePurchase,
        deleteMultiplePurchases,
        generateNextPurchaseNumber,
        returns,
        saveReturn,
        deleteReturn,
        deleteMultipleReturns,
        generateNextReturnNumber,
        preselectedReturnOrderNumber,
        setPreselectedReturnOrderNumber,
        preselectedReturnPurchaseRef,
        setPreselectedReturnPurchaseRef,
        expenses,
        saveExpense,
        deleteExpense,
        deleteMultipleExpenses,
        generateNextExpenseNumber,
        resetExpensesToDefault,
        investors,
        saveInvestor,
        deleteInvestor,
        resetInvestorsToDefault,
        distributions,
        saveDistribution,
        deleteDistribution,
        quotations,
        saveQuotation,
        deleteQuotation,
        deleteMultipleQuotations,
        generateNextQuotationNumber,
        convertQuotationToOrder,
        convertQuotationToPurchase,
        loadQuotationIntoDraft,
        duplicateQuotation,
        resetQuotationsToDefault,
        stockAdjustments,
        saveStockAdjustment,
        deleteStockAdjustment,
        deleteMultipleStockAdjustments,
        generateNextAdjustmentNumber,
        resetStockAdjustmentsToDefault,
        recoveries,
        saveRecovery,
        deleteRecovery,
        deleteMultipleRecoveries,
        generateNextReceiptNumber,
        preselectedRecoveryCustomer,
        setPreselectedRecoveryCustomer,
        getStockSummaries,
        getItemAvailableStock,
        zeroOutItemStock,
        generateProductCode,
        getProductMovementHistory,
        exportDatabaseJson,
        importDatabaseJson,
        selectedPreviewOrder,
        setSelectedPreviewOrder,
        activeNavTab,
        setActiveNavTab,
        accounts,
        activeAccountId,
        activeAccount,
        switchAccount,
        createAccount,
        updateAccount,
        deleteAccount,
        getAccountSummaryStats,
        exportAccountBackupJson,
        importBackupIntoAccount,
        authUser,
        authReady,
        cloudSyncStatus,
        lastCloudSyncAt,
        cloudSyncError,
        signInWithGoogle,
        signInWithGithub,
        signInWithMicrosoft,
        signInWithEmailPassword,
        signUpWithEmailPassword,
        sendPasswordReset,
        resendEmailVerification,
        refreshAuthVerification,
        signOutGoogle,
        syncNowToCloud,
        restoreFromCloud,
        deleteCloudAccountAndData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
};

