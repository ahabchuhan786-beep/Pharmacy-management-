import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db, handleFirestoreError, OperationType } from "../firebase";
import type {
  Customer,
  DistributionAccount,
  Expense,
  Investor,
  MonthlyProfitDistribution,
  Order,
  PharmacySettings,
  PriceListVersion,
  PurchaseOrder,
  Quotation,
  RecoveryRecord,
  ReturnRecord,
  StockAdjustment,
} from "../types";

export interface CloudAccountDataset {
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

export type DatasetKey =
  | "settings"
  | "catalog"
  | "orders"
  | "purchases"
  | "returns"
  | "customers"
  | "expenses"
  | "investors"
  | "distributions"
  | "quotations"
  | "stockAdjustments"
  | "recoveries"
  | "sheetSlots";

export const ALL_DATASET_KEYS: DatasetKey[] = [
  "settings",
  "catalog",
  "orders",
  "purchases",
  "returns",
  "customers",
  "expenses",
  "investors",
  "distributions",
  "quotations",
  "stockAdjustments",
  "recoveries",
  "sheetSlots",
];

export interface CloudRestoreBundle {
  exists: boolean;
  activeAccountId: string;
  accounts: DistributionAccount[];
  datasetsByAccountId: Record<string, CloudAccountDataset>;
  sheetSlotsByAccountId: Record<string, unknown[]>;
  lastSyncClientId?: string;
}

const MAX_CHUNK_BYTES = 340_000;

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = (raw || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  return cleaned || "item";
}

export function sanitizeForFirestore<T>(val: T): T {
  if (val === undefined) return null as unknown as T;
  if (val === null) return val;
  if (typeof val === "number") {
    return (Number.isFinite(val) ? val : 0) as unknown as T;
  }
  if (typeof val !== "object") return val;
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
    if (v !== undefined) {
      out[k] = sanitizeForFirestore(v);
    }
  });
  return out as T;
}

function estimateBytes(obj: unknown): number {
  try {
    return new Blob([JSON.stringify(obj)]).size;
  } catch {
    return JSON.stringify(obj)?.length || 0;
  }
}

function chunkArrayByBytes<T>(items: T[], maxBytes: number = MAX_CHUNK_BYTES): T[][] {
  if (!items || items.length === 0) return [[]];
  const chunks: T[][] = [];
  let current: T[] = [];
  let currentBytes = 2;

  for (const item of items) {
    const clean = sanitizeForFirestore(item);
    const itemBytes = estimateBytes(clean) + 2;
    if (current.length > 0 && currentBytes + itemBytes > maxBytes) {
      chunks.push(current);
      current = [clean];
      currentBytes = 2 + itemBytes;
    } else {
      current.push(clean);
      currentBytes += itemBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

function chunkCatalogVersions(
  versions: PriceListVersion[],
  activeVersionId: string
): Array<Record<string, unknown>> {
  const sanitizedVersions = sanitizeForFirestore(versions || []);
  const singlePayload = {
    activeVersionId: activeVersionId || sanitizedVersions[0]?.id || "ver-1",
    priceListVersions: sanitizedVersions,
    isSplitProducts: false,
  };
  if (estimateBytes(singlePayload) <= MAX_CHUNK_BYTES) {
    return [singlePayload];
  }

  // Split large product arrays across chunks while preserving all version metadata
  const chunks: Array<Record<string, unknown>> = [];
  const metaVersions = sanitizedVersions.map((v) => ({ ...v, products: [] }));
  let currentSegments: Array<{ versionId: string; products: unknown[] }> = [];
  let currentBytes = estimateBytes({ activeVersionId, metaVersions }) + 200;

  for (const ver of sanitizedVersions) {
    const prods = ver.products || [];
    if (prods.length === 0) continue;
    let prodBatch: unknown[] = [];
    for (const prod of prods) {
      const pBytes = estimateBytes(prod) + 4;
      if (prodBatch.length > 0 && currentBytes + pBytes > MAX_CHUNK_BYTES) {
        currentSegments.push({ versionId: ver.id, products: prodBatch });
        chunks.push({
          activeVersionId: activeVersionId || sanitizedVersions[0]?.id || "ver-1",
          isSplitProducts: true,
          ...(chunks.length === 0 ? { metaVersions } : {}),
          segments: currentSegments,
        });
        currentSegments = [];
        prodBatch = [prod];
        currentBytes = pBytes + 512;
      } else {
        prodBatch.push(prod);
        currentBytes += pBytes;
      }
    }
    if (prodBatch.length > 0) {
      currentSegments.push({ versionId: ver.id, products: prodBatch });
    }
  }

  if (currentSegments.length > 0 || chunks.length === 0) {
    chunks.push({
      activeVersionId: activeVersionId || sanitizedVersions[0]?.id || "ver-1",
      isSplitProducts: true,
      ...(chunks.length === 0 ? { metaVersions } : {}),
      segments: currentSegments,
    });
  }

  return chunks;
}

function buildDatasetPayloads(
  datasetKey: DatasetKey,
  dataset: CloudAccountDataset,
  sheetSlots: unknown[]
): Array<Record<string, unknown>> {
  if (datasetKey === "settings") {
    const cleanSettings = sanitizeForFirestore({ ...dataset.settings });
    if (estimateBytes(cleanSettings) > MAX_CHUNK_BYTES && cleanSettings.logoUrl) {
      // Split oversized logo data URL if needed so document never exceeds 1 MiB
      const logo = cleanSettings.logoUrl;
      const trimmed = { ...cleanSettings };
      delete trimmed.logoUrl;
      if (estimateBytes(logo) <= 650_000) {
        return [{ settings: trimmed }, { logoUrlOnly: logo }];
      }
      return [{ settings: trimmed }];
    }
    return [{ settings: cleanSettings }];
  }

  if (datasetKey === "catalog") {
    return chunkCatalogVersions(dataset.priceListVersions, dataset.activeVersionId);
  }

  if (datasetKey === "sheetSlots") {
    return chunkArrayByBytes(sheetSlots || []).map((items) => ({ items }));
  }

  const arrayMap: Record<
    Exclude<DatasetKey, "settings" | "catalog" | "sheetSlots">,
    unknown[]
  > = {
    orders: dataset.orders || [],
    purchases: dataset.purchases || [],
    returns: dataset.returns || [],
    customers: dataset.customers || [],
    expenses: dataset.expenses || [],
    investors: dataset.investors || [],
    distributions: dataset.distributions || [],
    quotations: dataset.quotations || [],
    stockAdjustments: dataset.stockAdjustments || [],
    recoveries: dataset.recoveries || [],
  };

  return chunkArrayByBytes(arrayMap[datasetKey]).map((items) => ({ items }));
}

export async function syncUserProfileAndWorkspaces(params: {
  user: User;
  accounts: DistributionAccount[];
  activeAccountId: string;
  datasetsByAccountId: Record<string, CloudAccountDataset>;
  sheetSlotsByAccountId: Record<string, unknown[]>;
  syncClientId: string;
  dirtyMap?: Map<string, Set<DatasetKey>> | null;
}): Promise<void> {
  const {
    user,
    accounts,
    activeAccountId,
    datasetsByAccountId,
    sheetSlotsByAccountId,
    syncClientId,
    dirtyMap,
  } = params;

  const uid = user.uid;
  const userDocPath = `users/${uid}`;
  const validWorkspaceIds = accounts.map((a) => sanitizeFirestoreId(a.id)).slice(0, 50);

  // 1. Check / Upsert User Profile Root Doc
  let existingCreatedAt = new Date().toISOString();
  try {
    const userSnap = await getDoc(doc(db, "users", uid));
    if (userSnap.exists()) {
      const existingData = userSnap.data();
      if (typeof existingData?.createdAt === "string" && existingData.createdAt) {
        existingCreatedAt = existingData.createdAt;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userDocPath);
  }

  const profilePayload: Record<string, unknown> = {
    uid,
    email: user.email || user.phoneNumber || "user@pharmaflow.app",
    activeAccountId: sanitizeFirestoreId(activeAccountId),
    workspaceIds: validWorkspaceIds,
    lastSyncClientId: syncClientId,
    createdAt: existingCreatedAt,
    updatedAt: serverTimestamp(),
  };
  if (user.displayName && user.displayName.trim()) {
    profilePayload.displayName = user.displayName.trim().slice(0, 128);
  }
  if (user.photoURL && user.photoURL.trim()) {
    profilePayload.photoURL = user.photoURL.trim().slice(0, 1024);
  }

  try {
    await setDoc(doc(db, "users", uid), profilePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userDocPath);
  }

  // 2. Determine which workspaces & dataset keys to sync
  const syncAll = !dirtyMap || dirtyMap.size === 0;

  // Remove any deleted workspaces in Firestore that are no longer in `accounts`
  try {
    const wsQuery = query(
      collection(db, "users", uid, "workspaces"),
      where("ownerUid", "==", uid),
      limit(100)
    );
    const existingWsSnap = await getDocs(wsQuery);
    const currentWsIdSet = new Set(validWorkspaceIds);
    for (const wsDoc of existingWsSnap.docs) {
      if (!currentWsIdSet.has(wsDoc.id)) {
        const dsQuery = query(
          collection(db, "users", uid, "workspaces", wsDoc.id, "datasets"),
          where("ownerUid", "==", uid),
          limit(300)
        );
        const dsSnap = await getDocs(dsQuery);
        for (const dsDoc of dsSnap.docs) {
          await deleteDoc(dsDoc.ref);
        }
        await deleteDoc(wsDoc.ref);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/workspaces`);
  }

  // 3. Upsert each workspace & its dirty datasets
  for (const acc of accounts) {
    const wsId = sanitizeFirestoreId(acc.id);
    const wsPath = `users/${uid}/workspaces/${wsId}`;
    const keysToSync = syncAll
      ? ALL_DATASET_KEYS
      : Array.from(dirtyMap?.get(acc.id) || []);

    // Always ensure workspace metadata document exists before writing datasets
    const wsDocData: Record<string, unknown> = {
      id: wsId,
      ownerUid: uid,
      name: (acc.name || "Pharmacy Workspace").slice(0, 200),
      businessType: (acc.businessType || "Distribution").slice(0, 100),
      isDefault: Boolean(acc.isDefault),
      createdAt: (acc.createdAt || new Date().toISOString()).slice(0, 64),
      updatedAt: serverTimestamp(),
    };
    if (acc.city) wsDocData.city = acc.city.slice(0, 120);
    if (acc.phone) wsDocData.phone = acc.phone.slice(0, 100);
    if (acc.address) wsDocData.address = acc.address.slice(0, 300);
    if (acc.salesman) wsDocData.salesman = acc.salesman.slice(0, 100);
    if (acc.notes) wsDocData.notes = acc.notes.slice(0, 1000);
    if (acc.colorTag) wsDocData.colorTag = acc.colorTag.slice(0, 32);

    try {
      await setDoc(doc(db, "users", uid, "workspaces", wsId), wsDocData);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, wsPath);
    }

    if (keysToSync.length === 0) continue;

    const ds = datasetsByAccountId[acc.id];
    if (!ds) continue;
    const sheetSlots = sheetSlotsByAccountId[acc.id] || [];

    // Fetch existing dataset IDs once so we can prune obsolete multi-part shards cleanly
    let existingDsIds: string[] = [];
    try {
      const dsSnap = await getDocs(
        query(
          collection(db, "users", uid, "workspaces", wsId, "datasets"),
          where("ownerUid", "==", uid),
          limit(300)
        )
      );
      existingDsIds = dsSnap.docs.map((d) => d.id);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `${wsPath}/datasets`);
    }

    for (const key of keysToSync) {
      const payloads = buildDatasetPayloads(key, ds, sheetSlots);
      const totalParts = payloads.length;
      const writtenIds = new Set<string>();

      for (let partIdx = 0; partIdx < totalParts; partIdx++) {
        const docId = `${key}__p${partIdx}`;
        writtenIds.add(docId);
        const dsPath = `${wsPath}/datasets/${docId}`;
        try {
          await setDoc(doc(db, "users", uid, "workspaces", wsId, "datasets", docId), {
            ownerUid: uid,
            workspaceId: wsId,
            datasetKey: key,
            partIndex: partIdx,
            totalParts,
            syncClientId,
            payload: payloads[partIdx],
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, dsPath);
        }
      }

      // Prune stale shard documents for this datasetKey if totalParts shrunk
      const prefix = `${key}__p`;
      for (const oldId of existingDsIds) {
        if (oldId.startsWith(prefix) && !writtenIds.has(oldId)) {
          try {
            await deleteDoc(doc(db, "users", uid, "workspaces", wsId, "datasets", oldId));
          } catch (error) {
            handleFirestoreError(error, OperationType.DELETE, `${wsPath}/datasets/${oldId}`);
          }
        }
      }
    }
  }
}

export async function fetchCloudState(uid: string): Promise<CloudRestoreBundle> {
  const userPath = `users/${uid}`;
  let activeAccountId = "acc-default";
  let lastSyncClientId: string | undefined;
  let hasProfile = false;

  try {
    const userSnap = await getDoc(doc(db, "users", uid));
    if (userSnap.exists()) {
      hasProfile = true;
      const data = userSnap.data();
      if (typeof data?.activeAccountId === "string" && data.activeAccountId) {
        activeAccountId = data.activeAccountId;
      }
      if (typeof data?.lastSyncClientId === "string") {
        lastSyncClientId = data.lastSyncClientId;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let wsDocs: Array<{ id: string; data: Record<string, any> }> = [];
  try {
    const wsSnap = await getDocs(
      query(
        collection(db, "users", uid, "workspaces"),
        where("ownerUid", "==", uid),
        limit(100)
      )
    );
    wsDocs = wsSnap.docs.map((d) => ({ id: d.id, data: d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/workspaces`);
  }

  if (!hasProfile && wsDocs.length === 0) {
    return {
      exists: false,
      activeAccountId: "acc-default",
      accounts: [],
      datasetsByAccountId: {},
      sheetSlotsByAccountId: {},
    };
  }

  if (wsDocs.length === 0) {
    return {
      exists: false,
      activeAccountId,
      accounts: [],
      datasetsByAccountId: {},
      sheetSlotsByAccountId: {},
      lastSyncClientId,
    };
  }

  const accounts: DistributionAccount[] = wsDocs.map(({ id, data }) => ({
    id,
    name: data.name || "Pharmacy Workspace",
    businessType: data.businessType || "Distribution",
    city: data.city || "",
    phone: data.phone || "",
    address: data.address || "",
    salesman: data.salesman || "",
    notes: data.notes || "",
    colorTag: data.colorTag || "blue",
    isDefault: Boolean(data.isDefault),
    createdAt: data.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));

  accounts.sort((a, b) => {
    if (a.isDefault && !b.isDefault) return -1;
    if (!a.isDefault && b.isDefault) return 1;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const datasetsByAccountId: Record<string, CloudAccountDataset> = {};
  const sheetSlotsByAccountId: Record<string, unknown[]> = {};

  for (const acc of accounts) {
    const dsColPath = `users/${uid}/workspaces/${acc.id}/datasets`;
    let docsData: Array<Record<string, any>> = [];
    try {
      const dsSnap = await getDocs(
        query(collection(db, dsColPath), where("ownerUid", "==", uid), limit(300))
      );
      docsData = dsSnap.docs.map((d) => d.data());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, dsColPath);
    }

    const grouped = new Map<string, Array<{ partIndex: number; payload: Record<string, any> }>>();
    for (const d of docsData) {
      const key = String(d.datasetKey || "");
      if (!key) continue;
      const arr = grouped.get(key) || [];
      arr.push({ partIndex: Number(d.partIndex) || 0, payload: d.payload || {} });
      grouped.set(key, arr);
    }

    const getOrderedParts = (key: DatasetKey) =>
      (grouped.get(key) || []).sort((a, b) => a.partIndex - b.partIndex).map((x) => x.payload);

    // Reassemble settings
    const settingsParts = getOrderedParts("settings");
    let restoredSettings: PharmacySettings = {
      pharmacyName: acc.name || "Al Barkat distribution",
      address: acc.address || "",
      phone: acc.phone || "",
      licenseNo: "",
      ntn: "",
      defaultSalesman: acc.salesman || "ADNAN",
      preparedBy: acc.salesman || "ADNAN",
      printedBy: acc.salesman || "ADNAN",
      footerRemarks: "",
      defaultPdfTemplate: "nafees_ak",
      currencySymbol: "Rs.",
    };
    if (settingsParts.length > 0) {
      const baseSettings = settingsParts[0]?.settings;
      if (baseSettings && typeof baseSettings === "object") {
        restoredSettings = { ...restoredSettings, ...baseSettings };
      }
      if (settingsParts[1]?.logoUrlOnly) {
        restoredSettings.logoUrl = settingsParts[1].logoUrlOnly;
      }
    }

    // Reassemble catalog
    const catalogParts = getOrderedParts("catalog");
    let priceListVersions: PriceListVersion[] = [];
    let activeVersionId = "ver-1";
    if (catalogParts.length > 0) {
      if (catalogParts[0]?.activeVersionId) {
        activeVersionId = String(catalogParts[0].activeVersionId);
      }
      if (catalogParts[0]?.isSplitProducts) {
        const metaVersions: PriceListVersion[] = Array.isArray(catalogParts[0].metaVersions)
          ? catalogParts[0].metaVersions.map((v: PriceListVersion) => ({ ...v, products: [] }))
          : [];
        const versionMap = new Map<string, PriceListVersion>();
        metaVersions.forEach((v) => versionMap.set(v.id, v));

        for (const part of catalogParts) {
          const segments = Array.isArray(part.segments) ? part.segments : [];
          for (const seg of segments) {
            const ver = versionMap.get(seg.versionId);
            if (ver && Array.isArray(seg.products)) {
              ver.products.push(...seg.products);
            }
          }
        }
        priceListVersions = metaVersions;
      } else if (Array.isArray(catalogParts[0]?.priceListVersions)) {
        priceListVersions = catalogParts[0].priceListVersions;
      }
    }

    const mergeArrayParts = <T,>(key: DatasetKey): T[] => {
      const parts = getOrderedParts(key);
      const merged: T[] = [];
      for (const p of parts) {
        if (Array.isArray(p.items)) merged.push(...(p.items as T[]));
      }
      return merged;
    };

    datasetsByAccountId[acc.id] = {
      settings: restoredSettings,
      priceListVersions,
      activeVersionId,
      orders: mergeArrayParts<Order>("orders"),
      purchases: mergeArrayParts<PurchaseOrder>("purchases"),
      returns: mergeArrayParts<ReturnRecord>("returns"),
      customers: mergeArrayParts<Customer>("customers"),
      expenses: mergeArrayParts<Expense>("expenses"),
      investors: mergeArrayParts<Investor>("investors"),
      distributions: mergeArrayParts<MonthlyProfitDistribution>("distributions"),
      quotations: mergeArrayParts<Quotation>("quotations"),
      stockAdjustments: mergeArrayParts<StockAdjustment>("stockAdjustments"),
      recoveries: mergeArrayParts<RecoveryRecord>("recoveries"),
    };

    sheetSlotsByAccountId[acc.id] = mergeArrayParts<unknown>("sheetSlots");
  }

  return {
    exists: true,
    activeAccountId: accounts.some((a) => a.id === activeAccountId)
      ? activeAccountId
      : accounts[0].id,
    accounts,
    datasetsByAccountId,
    sheetSlotsByAccountId,
    lastSyncClientId,
  };
}

export async function deleteAllUserCloudData(uid: string): Promise<void> {
  // 1. Delete all datasets inside all workspaces first (parent workspace must exist during dataset list rule)
  try {
    const wsSnap = await getDocs(
      query(
        collection(db, "users", uid, "workspaces"),
        where("ownerUid", "==", uid),
        limit(100)
      )
    );

    for (const wsDoc of wsSnap.docs) {
      const dsSnap = await getDocs(
        query(
          collection(db, "users", uid, "workspaces", wsDoc.id, "datasets"),
          where("ownerUid", "==", uid),
          limit(400)
        )
      );

      // Batch delete up to 350 docs per batch
      for (let i = 0; i < dsSnap.docs.length; i += 350) {
        const batch = writeBatch(db);
        dsSnap.docs.slice(i, i + 350).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    // 2. Delete all workspace docs
    for (let i = 0; i < wsSnap.docs.length; i += 350) {
      const batch = writeBatch(db);
      wsSnap.docs.slice(i, i + 350).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/workspaces`);
  }

  // 3. Clean up any legacy subcollections if any exist
  const legacyCollections = [
    "settings",
    "products",
    "orders",
    "purchases",
    "customers",
    "quotations",
    "returns",
    "expenses",
    "stockAdjustments",
    "investors",
    "distributions",
    "recoveries",
  ];
  for (const colName of legacyCollections) {
    try {
      const snap = await getDocs(query(collection(db, "users", uid, colName), limit(300)));
      if (!snap.empty) {
        for (let i = 0; i < snap.docs.length; i += 350) {
          const batch = writeBatch(db);
          snap.docs.slice(i, i + 350).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
    } catch {
      // Ignore if unused legacy collection
    }
  }

  // 4. Delete root user profile document
  try {
    await deleteDoc(doc(db, "users", uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
