import React, { useState, useRef, useMemo } from "react";
import { useApp } from "../context/AppContext";
import {
  AccountBusinessType,
  DistributionAccount,
  NewAccountTemplateMode,
} from "../types";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";
import { downloadTextFileSafely } from "../utils/pdfGenerator";
import {
  Building2,
  Plus,
  CheckCircle2,
  ArrowRightLeft,
  Pencil,
  Trash2,
  Download,
  Upload,
  X,
  AlertTriangle,
  Package,
  ShoppingCart,
  Users,
  Wallet,
  Boxes,
  FileJson,
} from "lucide-react";

const BUSINESS_TYPES: AccountBusinessType[] = [
  "Distribution",
  "Pharmacy / Retail",
  "Warehouse / Inventory",
  "Wholesale Branch",
];

const COLOR_TAGS: Array<{
  id: NonNullable<DistributionAccount["colorTag"]>;
  label: string;
  dotClass: string;
}> = [
  { id: "blue", label: "Blue", dotClass: "bg-blue-600" },
  { id: "emerald", label: "Emerald", dotClass: "bg-emerald-600" },
  { id: "indigo", label: "Indigo", dotClass: "bg-indigo-600" },
  { id: "amber", label: "Amber", dotClass: "bg-amber-500" },
  { id: "slate", label: "Slate", dotClass: "bg-slate-600" },
];

const getColorDotClass = (tag?: DistributionAccount["colorTag"]) => {
  return COLOR_TAGS.find((c) => c.id === tag)?.dotClass || "bg-blue-600";
};

export const AccountsView: React.FC = () => {
  const {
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
    settings,
    setActiveNavTab,
  } = useApp();

  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<DistributionAccount | null>(null);

  // Modal Form State
  const [name, setName] = useState("");
  const [businessType, setBusinessType] = useState<AccountBusinessType>("Distribution");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [salesman, setSalesman] = useState("");
  const [notes, setNotes] = useState("");
  const [colorTag, setColorTag] = useState<NonNullable<DistributionAccount["colorTag"]>>("emerald");
  const [templateMode, setTemplateMode] = useState<NewAccountTemplateMode>("empty");
  const [createJsonName, setCreateJsonName] = useState<string | null>(null);
  const [createJsonData, setCreateJsonData] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const createJsonInputRef = useRef<HTMLInputElement>(null);
  const cardImportInputRef = useRef<HTMLInputElement>(null);
  const [importTargetAccountId, setImportTargetAccountId] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<{
    isOpen: boolean;
    account: DistributionAccount;
  } | null>(null);

  const showNotice = (type: "success" | "error", message: string) => {
    setStatusBanner({ type, message });
    setTimeout(() => {
      setStatusBanner((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  // Compute summary stats per account
  const accountStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getAccountSummaryStats>>();
    accounts.forEach((acc) => {
      map.set(acc.id, getAccountSummaryStats(acc.id));
    });
    return map;
  }, [accounts, getAccountSummaryStats]);

  const activeStats = accountStatsMap.get(activeAccountId) || getAccountSummaryStats(activeAccountId);

  const openCreateModal = () => {
    setEditingAccount(null);
    setName("");
    setBusinessType("Distribution");
    setCity("Sahiwal");
    setPhone("");
    setAddress("");
    setSalesman(settings.defaultSalesman || "");
    setNotes("");
    setColorTag("emerald");
    setTemplateMode("empty");
    setCreateJsonName(null);
    setCreateJsonData(undefined);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (acc: DistributionAccount) => {
    setEditingAccount(acc);
    setName(acc.name);
    setBusinessType(acc.businessType || "Distribution");
    setCity(acc.city || "");
    setPhone(acc.phone || "");
    setAddress(acc.address || "");
    setSalesman(acc.salesman || "");
    setNotes(acc.notes || "");
    setColorTag(acc.colorTag || "blue");
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleCreateJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== "object") {
          setFormError("Invalid JSON backup file.");
          return;
        }
        setCreateJsonData(text);
        setCreateJsonName(file.name);
        if (!name.trim() && parsed.settings?.pharmacyName) {
          setName(String(parsed.settings.pharmacyName).trim());
        }
        if (!phone.trim() && parsed.settings?.phone) {
          setPhone(String(parsed.settings.phone).trim());
        }
        if (!address.trim() && parsed.settings?.address) {
          setAddress(String(parsed.settings.address).trim());
        }
        setFormError(null);
      } catch {
        setFormError("Could not read JSON file. Please select a valid PharmaFlow backup.");
      }
    };
    reader.readAsText(file);
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError("Please enter an account or distribution name.");
      return;
    }

    if (editingAccount) {
      updateAccount(editingAccount.id, {
        name: name.trim(),
        businessType,
        city: city.trim(),
        phone: phone.trim(),
        address: address.trim(),
        salesman: salesman.trim(),
        notes: notes.trim(),
        colorTag,
      });
      setIsModalOpen(false);
      showNotice("success", `Account "${name.trim()}" updated successfully.`);
      return;
    }

    const res = createAccount({
      name: name.trim(),
      businessType,
      city: city.trim(),
      phone: phone.trim(),
      address: address.trim(),
      salesman: salesman.trim(),
      notes: notes.trim(),
      colorTag,
      templateMode,
      importJsonData: createJsonData,
    });

    if (!res.success || !res.account) {
      setFormError(res.error || "Could not create account.");
      return;
    }

    setIsModalOpen(false);
    showNotice("success", `Switched to newly created workspace "${res.account.name}".`);
  };

  const handleSwitchAccount = (acc: DistributionAccount) => {
    if (acc.id === activeAccountId) return;
    switchAccount(acc.id);
    showNotice("success", `Switched workspace to "${acc.name}". All inventory, sales & ledgers updated.`);
  };

  const handleExportAccount = async (acc: DistributionAccount) => {
    try {
      const jsonStr = exportAccountBackupJson(acc.id);
      const safeName = acc.name.trim().replace(/[^a-zA-Z0-9_-]+/g, "_") || "Workspace";
      const filename = `PharmaFlow_${safeName}_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      const ok = await downloadTextFileSafely(jsonStr, filename, "application/json");
      if (ok) {
        showNotice("success", `Exported backup for "${acc.name}".`);
      } else {
        showNotice("error", `Failed to export backup for "${acc.name}".`);
      }
    } catch {
      showNotice("error", `Error generating backup for "${acc.name}".`);
    }
  };

  const triggerCardImport = (accountId: string) => {
    setImportTargetAccountId(accountId);
    if (cardImportInputRef.current) {
      cardImportInputRef.current.value = "";
      cardImportInputRef.current.click();
    }
  };

  const handleCardImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = importTargetAccountId;
    if (!file || !targetId) return;

    const targetAcc = accounts.find((a) => a.id === targetId);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const res = importBackupIntoAccount(targetId, text);
      if (res.success) {
        showNotice(
          "success",
          `Backup data imported into "${targetAcc?.name || "Account"}" without affecting other accounts.`
        );
      } else {
        showNotice("error", res.error || "Failed to import JSON backup.");
      }
      setImportTargetAccountId(null);
    };
    reader.readAsText(file);
  };

  const currency = settings.currencySymbol || "Rs.";

  return (
    <div id="accounts-view" className="max-w-7xl mx-auto space-y-5 pb-24 md:pb-12 text-slate-900">
      {/* Hidden input for per-account JSON restore */}
      <input
        ref={cardImportInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleCardImportFile}
        className="hidden"
      />

      {/* Page Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500">
            Multi-Distribution &amp; Inventory Isolation &middot; {accounts.length}{" "}
            {accounts.length === 1 ? "Workspace" : "Workspaces"}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Accounts &amp; Distribution Workspaces
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
            Manage separate distributions, branches, or warehouses with completely isolated stock, sales invoices, purchases, customers, recoveries, and reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            id="btn-create-account"
            onClick={openCreateModal}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-xl flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>New Account / Distribution</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {statusBanner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            statusBanner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{statusBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active Workspace KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Workspace</span>
            <Building2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-base sm:text-lg font-bold text-slate-900 truncate" title={activeAccount.name}>
            {activeAccount.name}
          </div>
          <div className="text-[11px] text-slate-500 truncate">
            {activeAccount.businessType}
            {activeAccount.city ? ` · ${activeAccount.city}` : ""}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Inventory</span>
            <Boxes className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
            {activeStats.totalStockUnits.toLocaleString()}{" "}
            <span className="text-xs font-medium text-slate-500">units</span>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {activeStats.inStockCount} in-stock &middot; {activeStats.productCount} catalog SKUs
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Sales Volume</span>
            <ShoppingCart className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
            {currency} {Math.round(activeStats.totalSalesAmount).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {activeStats.ordersCount} invoices &middot; {activeStats.purchasesCount} purchases
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-1">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Receivables &amp; Parties</span>
            <Wallet className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
            {currency} {Math.round(activeStats.totalPendingDues).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            Pending dues &middot; {activeStats.customersCount} customers
          </div>
        </div>
      </div>

      {/* Accounts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {accounts.map((acc) => {
          const isCurrent = acc.id === activeAccountId;
          const isDefault = Boolean(acc.isDefault || acc.id === "acc-default");
          const stats = accountStatsMap.get(acc.id) || getAccountSummaryStats(acc.id);

          return (
            <div
              key={acc.id}
              className={`bg-white rounded-xl border flex flex-col justify-between transition-colors ${
                isCurrent ? "border-blue-500 ring-1 ring-blue-500/20" : "border-slate-200 hover:border-slate-300"
              }`}
            >
              {/* Top Section */}
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${getColorDotClass(acc.colorTag)}`}
                      />
                      <h3 className="text-base font-bold text-slate-900 truncate" title={acc.name}>
                        {acc.name}
                      </h3>
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                      <span>{acc.businessType}</span>
                      {acc.city && (
                        <>
                          <span>&middot;</span>
                          <span>{acc.city}</span>
                        </>
                      )}
                      {isDefault && (
                        <>
                          <span>&middot;</span>
                          <span className="font-medium text-slate-700">Primary</span>
                        </>
                      )}
                      {isCurrent && (
                        <>
                          <span>&middot;</span>
                          <span className="font-semibold text-blue-600">Active</span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditModal(acc)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
                    title="Edit Account Details"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>

                {/* Business metadata text (clean hairline block) */}
                {(acc.salesman || acc.phone || acc.address) && (
                  <div className="text-xs text-slate-600 space-y-0.5 pt-2 border-t border-slate-100">
                    {acc.salesman && (
                      <div className="truncate">
                        <span className="text-slate-400">In-charge:</span> {acc.salesman}
                      </div>
                    )}
                    {acc.phone && (
                      <div className="truncate font-mono text-[11px]">
                        <span className="text-slate-400 font-sans">Phone:</span> {acc.phone}
                      </div>
                    )}
                    {acc.address && (
                      <div className="truncate text-[11px] text-slate-500" title={acc.address}>
                        {acc.address}
                      </div>
                    )}
                  </div>
                )}

                {/* Isolated Metrics Grid (flat single-elevation cells using hairline grid, no nested bordered cards) */}
                <div className="grid grid-cols-3 gap-y-3 gap-x-2 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Catalog SKUs</span>
                    <span className="font-bold text-slate-900 tabular-nums text-sm">
                      {stats.productCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Stock Units</span>
                    <span className="font-bold text-emerald-700 tabular-nums text-sm">
                      {stats.totalStockUnits.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Customers</span>
                    <span className="font-bold text-slate-900 tabular-nums text-sm">
                      {stats.customersCount}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 block">Invoices</span>
                    <span className="font-bold text-slate-900 tabular-nums text-sm">
                      {stats.ordersCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Purchases</span>
                    <span className="font-bold text-slate-900 tabular-nums text-sm">
                      {stats.purchasesCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Total Sales</span>
                    <span className="font-bold text-slate-900 tabular-nums text-sm">
                      {currency} {Math.round(stats.totalSalesAmount).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Action Bar */}
              <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 rounded-b-xl flex flex-wrap items-center justify-between gap-2">
                {isCurrent ? (
                  <button
                    type="button"
                    onClick={() => setActiveNavTab("dashboard")}
                    className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Currently Active</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSwitchAccount(acc)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>Switch Account</span>
                  </button>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleExportAccount(acc)}
                    className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                    title="Export JSON Backup for this Account"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerCardImport(acc.id)}
                    className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                    title="Import / Restore JSON Backup into this Account"
                  >
                    <Upload className="w-4 h-4" />
                  </button>
                  {accounts.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ isOpen: true, account: acc })}
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Delete Account"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        showNotice("error", "At least one account must remain active. Create another account first to delete this one.")
                      }
                      className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                      title="Create another account first before deleting the last remaining account"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Account Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingAccount ? "Edit Account Details" : "Create New Account / Distribution"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editingAccount
                      ? "Update workspace identity, address, and default salesman."
                      : "Each workspace has its own isolated inventory, sales, purchases & ledgers."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs sm:text-sm">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Account / Distribution Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Lahore Distribution, Surgical Branch 2, Warehouse B"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-semibold focus:outline-none focus:border-blue-500"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business / Inventory Type
                  </label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value as AccountBusinessType)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 bg-white focus:outline-none focus:border-blue-500"
                  >
                    {BUSINESS_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    City / Region
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Sahiwal, Multan, Lahore"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Default Salesman / In-charge
                  </label>
                  <input
                    type="text"
                    value={salesman}
                    onChange={(e) => setSalesman(e.target.value)}
                    placeholder="e.g. Adnan"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0300-0000000"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 font-mono text-xs focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Business Address (Printed on Invoices)
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Full branch or warehouse address..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Color Indicator
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {COLOR_TAGS.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => setColorTag(tag.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                          colorTag === tag.id
                            ? "border-blue-500 bg-blue-50 text-blue-800"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${tag.dotClass}`} />
                        <span>{tag.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Initial Data Setup for New Accounts */}
              {!editingAccount && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Initial Inventory &amp; Data Setup
                  </label>

                  <div className="space-y-2">
                    <label
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                        templateMode === "empty" && !createJsonData
                          ? "border-blue-500 bg-blue-50/50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="templateMode"
                        checked={templateMode === "empty" && !createJsonData}
                        onChange={() => {
                          setCreateJsonData(undefined);
                          setCreateJsonName(null);
                          setTemplateMode("empty");
                        }}
                        className="mt-0.5 text-blue-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Fresh Empty Workspace (0 Stock, 0 Orders)
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Best for a brand-new distribution or warehouse where you will add your own products and purchases.
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                        templateMode === "catalog_only" && !createJsonData
                          ? "border-blue-500 bg-blue-50/50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="templateMode"
                        checked={templateMode === "catalog_only" && !createJsonData}
                        onChange={() => {
                          setCreateJsonData(undefined);
                          setCreateJsonName(null);
                          setTemplateMode("catalog_only");
                        }}
                        className="mt-0.5 text-blue-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Copy Master Price List Only (0 Stock)
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Copies your current product catalog and prices, with clean 0 stock and empty sales/purchase history.
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                        templateMode === "clone_current" && !createJsonData
                          ? "border-blue-500 bg-blue-50/50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="templateMode"
                        checked={templateMode === "clone_current" && !createJsonData}
                        onChange={() => {
                          setCreateJsonData(undefined);
                          setCreateJsonName(null);
                          setTemplateMode("clone_current");
                        }}
                        className="mt-0.5 text-blue-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Duplicate Current Active Account
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Clones all products, purchases, customers, orders, and balances from the active account.
                        </p>
                      </div>
                    </label>

                    {/* Optional JSON Backup File Seed */}
                    <div className="pt-1">
                      <input
                        ref={createJsonInputRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={handleCreateJsonUpload}
                        className="hidden"
                      />
                      {createJsonData ? (
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileJson className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="font-semibold text-emerald-900 truncate">
                              Seed from backup: {createJsonName}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setCreateJsonData(undefined);
                              setCreateJsonName(null);
                              if (createJsonInputRef.current) createJsonInputRef.current.value = "";
                            }}
                            className="text-emerald-700 hover:text-emerald-900 font-semibold shrink-0 cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => createJsonInputRef.current?.click()}
                          className="w-full py-2 px-3 border border-dashed border-slate-300 hover:border-blue-400 rounded-xl text-xs font-medium text-slate-600 hover:text-blue-700 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Or import an existing PharmaFlow JSON backup directly</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
                <div>
                  {editingAccount && accounts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const accToDelete = editingAccount;
                        setIsModalOpen(false);
                        setConfirmDelete({ isOpen: true, account: accToDelete });
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Account</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {editingAccount ? "Save Changes" : "Create & Switch Account"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      {confirmDelete && (
        <ConfirmDeleteModal
          isOpen={confirmDelete.isOpen}
          title="Delete Workspace Account"
          message={`Are you sure you want to delete "${confirmDelete.account.name}"? All isolated inventory, orders, purchases, customers, and ledgers inside this account will be permanently removed.`}
          itemDescription={`${confirmDelete.account.name} (${confirmDelete.account.businessType})`}
          confirmButtonText="Delete Account"
          onConfirm={() => {
            const res = deleteAccount(confirmDelete.account.id);
            if (res.success) {
              showNotice("success", `Deleted account "${confirmDelete.account.name}".`);
            } else {
              showNotice("error", res.error || "Could not delete account.");
            }
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
};
