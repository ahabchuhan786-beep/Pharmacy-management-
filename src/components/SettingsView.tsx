import React, { useState, useRef, useEffect } from "react";
import { useApp } from "../context/AppContext";
import { PharmacySettings, SaleDocumentAutoMode, PdfTemplateId } from "../types";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";
import { downloadTextFileSafely } from "../utils/pdfGenerator";
import {
  Building,
  FileBadge,
  Shield,
  Save,
  Download,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Image as ImageIcon,
  PenTool,
  Trash2,
  RotateCcw,
  Copy,
  Cloud,
  CloudOff,
  LogOut,
  UserX,
  X,
} from "lucide-react";

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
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
    resetToDefaultCatalog,
    importDatabaseJson,
    activeAccountId,
    activeAccount,
    authUser,
    authReady,
    cloudSyncStatus,
    lastCloudSyncAt,
    cloudSyncError,
    signInWithGoogle,
    signOutGoogle,
    syncNowToCloud,
    restoreFromCloud,
    deleteCloudAccountAndData,
  } = useApp();
  const [form, setForm] = useState<PharmacySettings>({ ...settings });
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [cloudActionBusy, setCloudActionBusy] = useState<"signin" | "sync" | "restore" | "signout" | null>(null);
  const [cloudNotice, setCloudNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [deleteAccountModalOpen, setDeleteAccountModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteReauthPassword, setDeleteReauthPassword] = useState("");
  const [needsPasswordReauth, setNeedsPasswordReauth] = useState(false);
  const [deleteAccountBusy, setDeleteAccountBusy] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);

  useEffect(() => {
    setForm({ ...settings });
    setSaveSuccess(false);
    setBackupStatus(null);
  }, [settings, activeAccountId]);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [signatureError, setSignatureError] = useState<string | null>(null);
  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const logoFileInputRef = useRef<HTMLInputElement>(null);
  const signatureFileInputRef = useRef<HTMLInputElement>(null);

  // Confirm delete modal state
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    itemDescription?: string;
    confirmButtonText?: string;
    onConfirm: () => void;
  } | null>(null);

  const handleLogoFileChange = (file: File) => {
    setLogoError(null);
    if (!file.type.startsWith("image/")) {
      setLogoError("Please upload a valid image file (PNG, JPG, SVG, WebP).");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError("Logo image size should be under 2MB for optimal performance.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
    };
    reader.onerror = () => {
      setLogoError("Failed to read image file.");
    };
    reader.readAsDataURL(file);
  };

  const handleLogoDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleLogoFileChange(file);
  };

  const handleRemoveLogo = () => {
    setForm((prev) => ({ ...prev, logoUrl: undefined }));
    if (logoFileInputRef.current) logoFileInputRef.current.value = "";
  };

  const handleSignatureFileChange = (file: File) => {
    setSignatureError(null);
    if (!file.type.startsWith("image/")) {
      setSignatureError("Please upload a valid image file (PNG, JPG, SVG, WebP).");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setSignatureError("Signature image size should be under 2MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const rawDataUrl = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        try {
          const maxW = 600;
          const maxH = 240;
          const ratio = Math.min(1, maxW / (img.width || maxW), maxH / (img.height || maxH));
          const targetW = Math.max(1, Math.round((img.width || 300) * ratio));
          const targetH = Math.max(1, Math.round((img.height || 120) * ratio));
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const pngDataUrl = canvas.toDataURL("image/png");
            setForm((prev) => ({ ...prev, signatureUrl: pngDataUrl }));
            updateSettings({ ...settings, signatureUrl: pngDataUrl });
            return;
          }
        } catch {
          // Fallback to raw data URL if canvas export fails
        }
        setForm((prev) => ({ ...prev, signatureUrl: rawDataUrl }));
        updateSettings({ ...settings, signatureUrl: rawDataUrl });
      };
      img.onerror = () => {
        setSignatureError("Could not process signature image file.");
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => {
      setSignatureError("Failed to read signature image file.");
    };
    reader.readAsDataURL(file);
  };

  const handleSignatureDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleSignatureFileChange(file);
  };

  const handleRemoveSignature = () => {
    setSignatureError(null);
    setForm((prev) => ({ ...prev, signatureUrl: undefined }));
    updateSettings({ ...settings, signatureUrl: undefined });
    if (signatureFileInputRef.current) signatureFileInputRef.current.value = "";
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(form);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const buildFullBackupPayload = () => ({
    version: "2.4",
    appName: "PharmaFlow",
    exportDate: new Date().toISOString(),
    settings: form,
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

  // Full backup JSON export (all 13 app collections)
  const handleExportBackup = async () => {
    try {
      const backupData = buildFullBackupPayload();
      const filename = `PharmaFlow_Full_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      const ok = await downloadTextFileSafely(
        JSON.stringify(backupData, null, 2),
        filename,
        "application/json"
      );

      if (ok) {
        setBackupStatus({
          type: "success",
          message: `Full backup exported (${orders.length} orders, ${purchases.length} purchases, ${customers.length} customers, ${recoveries.length} recoveries).`,
        });
        setTimeout(() => setBackupStatus(null), 5000);
      } else {
        setBackupStatus({
          type: "error",
          message: "Failed to export backup file.",
        });
      }
    } catch {
      setBackupStatus({
        type: "error",
        message: "Failed to generate backup file.",
      });
    }
  };

  // Copy full JSON backup to clipboard
  const handleCopyBackup = async () => {
    try {
      const jsonText = JSON.stringify(buildFullBackupPayload());
      await navigator.clipboard.writeText(jsonText);
      setBackupStatus({
        type: "success",
        message: `Full JSON backup copied to clipboard (${orders.length} orders, ${purchases.length} purchases, ${customers.length} customers). You can paste it directly in chat!`,
      });
      setTimeout(() => setBackupStatus(null), 6000);
    } catch {
      setBackupStatus({
        type: "error",
        message: "Clipboard access blocked. Please use 'Export Full JSON Backup' to download the .json file.",
      });
    }
  };

  // Backup restore (scoped to active account)
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const rawText = event.target?.result as string;
        const ok = importDatabaseJson(rawText);
        if (!ok) {
          throw new Error("Invalid backup object");
        }

        setBackupStatus({
          type: "success",
          message: `Full backup restored into "${activeAccount?.name || "Active Account"}"! All ledgers and inventory are now active.`,
        });
        setTimeout(() => setBackupStatus(null), 5000);
      } catch (err) {
        const isQuota =
          err instanceof DOMException &&
          (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");
        setBackupStatus({
          type: "error",
          message: isQuota
            ? "Browser/device storage limit reached while restoring backup. Please free up space or remove oversized images."
            : "Failed to parse backup JSON file. Ensure it is a valid PharmaFlow backup.",
        });
      } finally {
        if (jsonFileInputRef.current) jsonFileInputRef.current.value = "";
      }
    };
    reader.readAsText(file);
  };

  return (
    <div id="settings-view" className="max-w-4xl mx-auto space-y-4 pb-20 md:pb-12">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight">Pharmacy & System Settings</h2>
          <p className="text-xs text-slate-500 mt-1">
            Configure Google cloud backup, header credentials, licenses, default salesman, and PDF formatting.
          </p>
        </div>
        {saveSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold rounded-lg animate-fadeIn">
            <CheckCircle2 className="w-4 h-4" />
            <span>Saved Successfully!</span>
          </div>
        )}
      </div>

      {/* Google Account & Automatic Cloud Backup */}
      <div id="cloud-account-section" className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-xs uppercase tracking-wider">
            <Cloud className="w-4 h-4 text-blue-600" />
            <span>Cloud Account &amp; Automatic Backup</span>
          </div>
          {authUser && (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                cloudSyncStatus === "syncing"
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : cloudSyncStatus === "offline"
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : cloudSyncStatus === "error"
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : "bg-emerald-50 text-emerald-700 border-emerald-200"
              }`}
            >
              {cloudSyncStatus === "syncing" ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : cloudSyncStatus === "offline" ? (
                <CloudOff className="w-3.5 h-3.5" />
              ) : cloudSyncStatus === "error" ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                {cloudSyncStatus === "syncing"
                  ? "Syncing..."
                  : cloudSyncStatus === "offline"
                    ? "Offline (Queued)"
                    : cloudSyncStatus === "error"
                      ? "Sync Needs Attention"
                      : "Auto-Synced"}
              </span>
            </span>
          )}
        </div>

        {(cloudNotice || cloudSyncError) && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              cloudNotice?.type === "success" && !cloudSyncError
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {cloudNotice?.type === "success" && !cloudSyncError ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{cloudSyncError || cloudNotice?.message}</span>
          </div>
        )}

        {authUser ? (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="flex items-center gap-3 min-w-0">
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-slate-300 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-blue-600 text-white font-bold text-base flex items-center justify-center shrink-0">
                    {(authUser.displayName || authUser.email || "U").charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">{authUser.displayName}</div>
                  <div className="text-xs text-slate-600 truncate">{authUser.email}</div>
                  {lastCloudSyncAt && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Last cloud backup: {new Date(lastCloudSyncAt).toLocaleString()}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  id="btn-cloud-sync-now"
                  disabled={cloudActionBusy !== null}
                  onClick={async () => {
                    setCloudNotice(null);
                    setCloudActionBusy("sync");
                    const res = await syncNowToCloud();
                    setCloudActionBusy(null);
                    if (res.success) {
                      setCloudNotice({
                        type: "success",
                        message: "All invoices, stock, customers, recoveries, and settings are backed up to your Google cloud account.",
                      });
                    } else {
                      setCloudNotice({ type: "error", message: res.error || "Cloud backup failed." });
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudActionBusy === "sync" ? "animate-spin" : ""}`} />
                  <span>{cloudActionBusy === "sync" ? "Backing up..." : "Backup Now"}</span>
                </button>

                <button
                  type="button"
                  id="btn-cloud-restore-now"
                  disabled={cloudActionBusy !== null}
                  onClick={async () => {
                    setCloudNotice(null);
                    setCloudActionBusy("restore");
                    const res = await restoreFromCloud();
                    setCloudActionBusy(null);
                    if (res.success) {
                      setCloudNotice({
                        type: "success",
                        message: "All cloud billing records, catalogs, customers, and settings restored for this Gmail account.",
                      });
                    } else {
                      setCloudNotice({ type: "error", message: res.error || "Cloud restore failed." });
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span>{cloudActionBusy === "restore" ? "Restoring..." : "Restore from Cloud"}</span>
                </button>

                <button
                  type="button"
                  id="btn-google-signout"
                  disabled={cloudActionBusy !== null}
                  onClick={async () => {
                    setCloudNotice(null);
                    setCloudActionBusy("signout");
                    await signOutGoogle();
                    setCloudActionBusy(null);
                  }}
                  className="px-3 py-1.5 text-xs font-bold bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Every invoice, bill, purchase, quotation, stock item, recovery, expense, customer, and setting is automatically synced to your private Google cloud account ({authUser.email}). Signing in with this same Gmail on another device restores your data automatically.
            </p>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-blue-50/60 border border-blue-200 rounded-xl">
            <div className="space-y-1">
              <div className="text-sm font-bold text-slate-900">
                Sign in with Google for Permanent Cloud Backup
              </div>
              <p className="text-xs text-slate-600 leading-relaxed max-w-xl">
                Link your billing data to your Gmail account. When you create, edit, or delete records, changes back up automatically and restore when signing in on any device or after reinstalling.
              </p>
            </div>
            <button
              type="button"
              id="btn-google-signin"
              disabled={!authReady || cloudActionBusy !== null}
              onClick={async () => {
                setCloudNotice(null);
                setCloudActionBusy("signin");
                const res = await signInWithGoogle();
                setCloudActionBusy(null);
                if (!res.success && res.error) {
                  setCloudNotice({ type: "error", message: res.error });
                }
              }}
              className="px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 rounded-xl font-bold text-xs shadow-xs flex items-center justify-center gap-2.5 transition-colors cursor-pointer shrink-0 disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{cloudActionBusy === "signin" ? "Connecting to Google..." : "Sign in with Google"}</span>
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        {/* Pharmacy Details */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-xs uppercase tracking-wider border-b border-slate-100 pb-2">
            <Building className="w-4 h-4 text-blue-600" />
            <span>Pharmacy Business Identity & Header</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pharmacy / Business Name *
              </label>
              <input
                type="text"
                required
                value={form.pharmacyName}
                onChange={(e) => setForm({ ...form, pharmacyName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-900 font-bold focus:outline-none focus:border-blue-500 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone / Contact Numbers
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500 text-xs sm:text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Full Business Address (Printed on Invoice Header)
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Drug License Number (Lic. No)
              </label>
              <input
                type="text"
                value={form.licenseNo}
                onChange={(e) => setForm({ ...form, licenseNo: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 font-mono text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NTN / Tax Registration Number
              </label>
              <input
                type="text"
                value={form.ntn}
                onChange={(e) => setForm({ ...form, ntn: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 font-mono text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Logo Upload Component */}
            <div className="md:col-span-2 pt-2 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Pharmacy Brand Logo (Printed on Invoices & Header)
              </label>

              <input
                ref={logoFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleLogoFileChange(file);
                }}
                className="hidden"
                id="pharmacy-logo-input"
              />

              {form.logoUrl ? (
                <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="w-20 h-20 bg-white rounded-lg border border-slate-200 p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                    <img
                      src={form.logoUrl}
                      alt="Pharmacy Logo"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="flex-1 text-center sm:text-left space-y-1">
                    <p className="text-xs font-bold text-slate-800">Logo Uploaded & Active</p>
                    <p className="text-[11px] text-slate-500">
                      This logo is automatically displayed on your invoice headers and embedded in generated A4 PDFs.
                    </p>
                    <div className="flex items-center justify-center sm:justify-start gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => logoFileInputRef.current?.click()}
                        className="px-2.5 py-1 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-md transition-colors cursor-pointer"
                      >
                        Change Logo
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        className="px-2.5 py-1 text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleLogoDrop}
                  onClick={() => logoFileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-200 hover:border-blue-400 hover:bg-slate-50/70 rounded-xl p-4 text-center cursor-pointer transition-colors"
                >
                  <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-2">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold text-slate-800">
                    Click to upload or drag and drop pharmacy logo
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    PNG, JPG, SVG or WebP (Max 2MB) &bull; Transparent PNG recommended
                  </p>
                </div>
              )}

              {logoError && (
                <p className="text-xs text-red-600 font-medium mt-1.5 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{logoError}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Invoice Signatures & Operational Defaults */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-xs uppercase tracking-wider border-b border-slate-100 pb-2">
            <FileBadge className="w-4 h-4 text-blue-600" />
            <span>Invoice Signatures & Personnel</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Salesman Name
              </label>
              <input
                type="text"
                value={form.defaultSalesman}
                onChange={(e) => setForm({ ...form, defaultSalesman: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 font-semibold focus:outline-none focus:border-blue-500 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Prepared By (Signatory)
              </label>
              <input
                type="text"
                value={form.preparedBy}
                onChange={(e) => setForm({ ...form, preparedBy: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Printed By (Signatory)
              </label>
              <input
                type="text"
                value={form.printedBy}
                onChange={(e) => setForm({ ...form, printedBy: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500 text-xs sm:text-sm"
              />
            </div>

            <div className="sm:col-span-3 pt-2 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Authorized Signature (Shown on Invoices &amp; Quotations)
              </label>

              <input
                ref={signatureFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleSignatureFileChange(file);
                }}
                className="hidden"
                id="authorized-signature-input"
              />

              {form.signatureUrl ? (
                <div className="flex flex-col sm:flex-row items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="w-44 h-20 bg-white rounded-lg border border-slate-200 p-2 flex items-center justify-center overflow-hidden shrink-0">
                    <img
                      src={form.signatureUrl}
                      alt="Authorized Signature"
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="flex-1 text-center sm:text-left space-y-1">
                    <p className="text-xs font-bold text-slate-800">Authorized Signature Active</p>
                    <p className="text-[11px] text-slate-500">
                      Automatically appears in the Authorized Signature section on invoice previews and generated PDFs.
                    </p>
                    <div className="flex items-center justify-center sm:justify-start gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => signatureFileInputRef.current?.click()}
                        className="px-2.5 py-1 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-md transition-colors cursor-pointer"
                      >
                        Change Signature
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveSignature}
                        className="px-2.5 py-1 text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleSignatureDrop}
                  onClick={() => signatureFileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-200 hover:border-blue-400 hover:bg-slate-50/70 rounded-xl p-4 text-center cursor-pointer transition-colors"
                >
                  <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-2">
                    <PenTool className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold text-slate-800">
                    Click to upload or drag and drop authorized signature
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    PNG, JPG, SVG or WebP (Max 2MB) &bull; Transparent PNG recommended
                  </p>
                </div>
              )}

              {signatureError && (
                <p className="text-xs text-red-600 font-medium mt-1.5 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{signatureError}</span>
                </p>
              )}
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Footer Terms / Remarks (Printed on bottom of Invoice)
              </label>
              <textarea
                rows={3}
                value={form.footerRemarks}
                onChange={(e) => setForm({ ...form, footerRemarks: e.target.value })}
                placeholder="Enter custom remarks or surgical items verification terms..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500 text-xs sm:text-sm leading-relaxed resize-y"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                This remark statement appears at the bottom of all generated invoice PDFs and preview summaries.
              </p>
            </div>

            <div className="sm:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bill / Invoice Auto-Select Default Mode
                </label>
                <select
                  id="select-default-sale-doc-mode"
                  value={form.defaultSaleDocumentMode || "auto"}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      defaultSaleDocumentMode: e.target.value as SaleDocumentAutoMode,
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-blue-500"
                >
                  <option value="auto">
                    Auto-Select (Cash/Counter → 80mm Bill, Pharmacy/Credit → A4 Invoice)
                  </option>
                  <option value="bill">Always Default to Bill (80mm Thermal Receipt)</option>
                  <option value="invoice">Always Default to Invoice (A4 Layout)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Controls whether New Sale starts in Auto detection, Bill, or Invoice mode.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Invoice PDF Template
                </label>
                <select
                  id="select-default-pdf-template"
                  value={form.defaultPdfTemplate || "nafees_ak"}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      defaultPdfTemplate: e.target.value as PdfTemplateId,
                    })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-blue-500"
                >
                  <option value="nafees_ak">AK Pharmacy / Nafees Commercial (A4)</option>
                  <option value="simple_list">Simple Purchase Order Slip (A4)</option>
                  <option value="professional_po">Formal Institutional PO (A4)</option>
                  <option value="thermal_bill">Thermal Receipt Bill (80mm)</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Thermal Bill (80mm) Footer Line
                </label>
                <textarea
                  id="input-thermal-footer-text"
                  rows={2}
                  value={form.thermalFooterText || ""}
                  onChange={(e) => setForm({ ...form, thermalFooterText: e.target.value })}
                  placeholder={`(Thank you for your business! ${form.pharmacyName || "Pharmacy"}\nPh ${form.phone || "0300-1514485"})`}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500 text-xs leading-relaxed resize-y"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Optional 2-line footer printed at the bottom of 80mm thermal bills. Leave blank for the default pharmacy thank-you line.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Sale Invoice Return Settings */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-xs uppercase tracking-wider border-b border-slate-100 pb-2">
            <RotateCcw className="w-4 h-4 text-rose-600" />
            <span>Sale Invoice Return Settings</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <label className="flex items-start gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:border-rose-300 transition-colors">
              <input
                type="checkbox"
                checked={form.fullInvoiceReturnByDefault !== false}
                onChange={(e) =>
                  setForm({ ...form, fullInvoiceReturnByDefault: e.target.checked })
                }
                className="w-4 h-4 mt-0.5 rounded text-rose-600 border-slate-300 focus:ring-rose-500 cursor-pointer"
              />
              <div>
                <div className="text-xs font-bold text-slate-800">
                  Full Invoice Return by Invoice # (Default Mode)
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  When returning a sale invoice, entering or selecting an Invoice # automatically loads all products, quantities, rates, and customer details for 1-click full return instead of adding items one by one.
                </p>
              </div>
            </label>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">
                Default Stock Condition on Sale Return
              </label>
              <select
                value={form.defaultSaleReturnCondition || "Restockable"}
                onChange={(e) =>
                  setForm({
                    ...form,
                    defaultSaleReturnCondition: e.target.value as
                      | "Restockable"
                      | "Damaged / Quarantine",
                  })
                }
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-semibold focus:outline-none focus:border-rose-500"
              >
                <option value="Restockable">
                  Restockable (Add returned items back to sellable stock)
                </option>
                <option value="Damaged / Quarantine">
                  Damaged / Quarantine (Keep out of sellable stock)
                </option>
              </select>
              <p className="text-[11px] text-slate-500">
                Can still be overridden per invoice or per item during return entry.
              </p>
            </div>
          </div>
        </div>

        {/* Save Settings Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            id="btn-save-settings"
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-lg shadow-sm transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Configuration</span>
          </button>
        </div>
      </form>

      {/* Backup & System Maintenance */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-slate-800 font-bold text-xs uppercase tracking-wider border-b border-slate-100 pb-2">
          <Shield className="w-4 h-4 text-blue-600" />
          <span>Data Backup, Export & Factory Reset</span>
        </div>

        {backupStatus && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              backupStatus.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {backupStatus.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            )}
            <span>{backupStatus.message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left space-y-1 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 text-slate-900 font-bold text-xs">
              <Download className="w-4 h-4 text-blue-600" />
              <span>Export Full JSON Backup</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Download all products, orders, purchases, customers, recoveries, expenses, returns, adjustments, quotations, investors, and settings.
            </p>
          </button>

          <button
            type="button"
            onClick={handleCopyBackup}
            className="p-3.5 bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200 rounded-xl text-left space-y-1 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-xs">
              <Copy className="w-4 h-4 text-emerald-600" />
              <span>Copy Full JSON Backup</span>
            </div>
            <p className="text-[11px] text-emerald-700">
              Copy all app data as JSON text in 1 tap so you can paste or share it easily.
            </p>
          </button>

          <div
            onClick={() => jsonFileInputRef.current?.click()}
            className="p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-left space-y-1 transition-colors cursor-pointer"
          >
            <input
              ref={jsonFileInputRef}
              type="file"
              accept=".json"
              onChange={handleImportBackup}
              className="hidden"
            />
            <div className="flex items-center gap-2 text-slate-900 font-bold text-xs">
              <Upload className="w-4 h-4 text-blue-600" />
              <span>Restore from JSON Backup</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Restore all saved catalogs, invoices, purchases, customers, ledgers, and settings from a backup file.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setConfirmDeleteModal({
                isOpen: true,
                title: "Reset Catalog to 0 Items",
                message: "Are you sure you want to clear the master price list to 0 items? You can add new products or upload a fresh price list anytime.",
                confirmButtonText: "Yes, Reset to 0 Items",
                onConfirm: () => {
                  resetToDefaultCatalog();
                  setConfirmDeleteModal(null);
                },
              });
            }}
            className="p-3.5 bg-red-50 hover:bg-red-100/70 border border-red-200 rounded-xl text-left space-y-1 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 text-red-700 font-bold text-xs">
              <RefreshCw className="w-4 h-4" />
              <span>Reset Catalog (0 Items)</span>
            </div>
            <p className="text-[11px] text-red-600">
              Clears the master product catalog to 0 items for a fresh start.
            </p>
          </button>
        </div>
      </div>

      {/* Account Deletion (Danger Zone) */}
      <div id="delete-account-section" className="bg-white p-5 rounded-xl border border-red-200 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-red-700 font-bold text-xs uppercase tracking-wider border-b border-red-100 pb-2">
          <UserX className="w-4 h-4 text-red-600" />
          <span>Delete My Account (Permanent)</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-900">
              {authUser
                ? `Signed in as ${authUser.email}`
                : "Sign in with Google first to delete your cloud account"}
            </p>
            <p className="text-[11px] text-slate-600 leading-relaxed max-w-xl">
              Permanently deletes your billing account and removes all cloud-stored invoices, bills, purchases, quotations, products, stock, customers, expenses, recoveries, and settings. This action cannot be undone.
            </p>
          </div>

          <button
            type="button"
            id="btn-delete-my-account"
            disabled={!authUser}
            onClick={() => {
              setDeleteConfirmText("");
              setDeleteReauthPassword("");
              setNeedsPasswordReauth(false);
              setDeleteAccountError(null);
              setDeleteAccountModalOpen(true);
            }}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-200 disabled:text-slate-500 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete My Account</span>
          </button>
        </div>
      </div>

      {/* PERMANENT ACCOUNT DELETION CONFIRMATION MODAL */}
      {deleteAccountModalOpen && authUser && (
        <div
          id="delete-account-confirm-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-red-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-4 sm:p-5 bg-red-50 border-b border-red-100 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-red-900">Delete My Account Permanently?</h3>
                  <p className="text-xs text-red-700 mt-0.5">{authUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleteAccountBusy}
                onClick={() => setDeleteAccountModalOpen(false)}
                className="p-1 text-red-400 hover:text-red-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-xs text-slate-700">
              <div className="p-3 bg-red-50/70 border border-red-200 rounded-xl text-red-800 space-y-1.5 leading-relaxed">
                <p className="font-bold">Warning: This will permanently erase:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>Your cloud billing account and authentication access</li>
                  <li>All saved workspaces, invoices, bills, purchases, and quotations</li>
                  <li>All customer directories, stock catalogs, expenses, and recoveries</li>
                </ul>
                <p className="font-semibold pt-1">
                  This action is irreversible and you will be signed out immediately.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Type <span className="font-mono text-red-600">DELETE</span> to confirm permanent account deletion:
                </label>
                <input
                  id="input-confirm-delete-account"
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  disabled={deleteAccountBusy}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-mono text-xs focus:outline-none focus:border-red-500"
                />
              </div>

              {needsPasswordReauth && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Enter your current password to verify deletion:
                  </label>
                  <input
                    id="input-reauth-password-delete"
                    type="password"
                    value={deleteReauthPassword}
                    onChange={(e) => setDeleteReauthPassword(e.target.value)}
                    placeholder="Current account password"
                    disabled={deleteAccountBusy}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:outline-none focus:border-red-500"
                  />
                </div>
              )}

              {deleteAccountError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{deleteAccountError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={deleteAccountBusy}
                  onClick={() => setDeleteAccountModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  id="btn-confirm-delete-account"
                  disabled={
                    deleteAccountBusy ||
                    deleteConfirmText.trim().toUpperCase() !== "DELETE" ||
                    (needsPasswordReauth && !deleteReauthPassword)
                  }
                  onClick={async () => {
                    setDeleteAccountError(null);
                    setDeleteAccountBusy(true);
                    const res = await deleteCloudAccountAndData(
                      needsPasswordReauth ? deleteReauthPassword : undefined
                    );
                    setDeleteAccountBusy(false);
                    if (res.success) {
                      setDeleteAccountModalOpen(false);
                      setCloudNotice({
                        type: "success",
                        message: "Your account and all cloud billing data have been permanently deleted, and you have been signed out.",
                      });
                    } else {
                      if (res.requiresPasswordReauth) {
                        setNeedsPasswordReauth(true);
                      }
                      setDeleteAccountError(res.error || "Failed to delete account.");
                    }
                  }}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold rounded-lg cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deleteAccountBusy ? "Deleting Account..." : "Permanently Delete Account"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE MODAL */}
      {confirmDeleteModal && (
        <ConfirmDeleteModal
          isOpen={confirmDeleteModal.isOpen}
          title={confirmDeleteModal.title}
          message={confirmDeleteModal.message}
          itemDescription={confirmDeleteModal.itemDescription}
          confirmButtonText={confirmDeleteModal.confirmButtonText}
          onConfirm={confirmDeleteModal.onConfirm}
          onCancel={() => setConfirmDeleteModal(null)}
        />
      )}
    </div>
  );
};
