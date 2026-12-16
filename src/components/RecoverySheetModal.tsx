import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "../context/AppContext";
import {
  DailyRecoverySheetOptions,
  DailyRecoverySheetPrefillParty,
  downloadPdfSafely,
  generateDailyRecoverySheetPdf,
} from "../utils/pdfGenerator";
import {
  BookmarkPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Minus,
  Plus,
  Printer,
  Trash2,
  X,
} from "lucide-react";

interface SavedRecoverySheetSlot {
  id: string;
  slotName: string;
  options: DailyRecoverySheetOptions;
  createdAt: string;
}

interface RecoverySheetModalProps {
  defaultDate: string;
  pendingParties: DailyRecoverySheetPrefillParty[];
  onClose: () => void;
}

const SLOTS_STORAGE_BASE_KEY = "ak_pharmacy_recovery_sheet_slots_v1";

export const RecoverySheetModal: React.FC<RecoverySheetModalProps> = ({
  defaultDate,
  pendingParties,
  onClose,
}) => {
  const { settings, activeAccountId } = useApp();
  const currency = settings.currencySymbol || "Rs.";
  const storageKey = `${SLOTS_STORAGE_BASE_KEY}__${activeAccountId}`;

  const [sheetTitle, setSheetTitle] = useState("DAILY HANDWRITTEN RECOVERY SHEET");
  const [totalPagesInput, setTotalPagesInput] = useState<string>("10");
  const [startPageInput, setStartPageInput] = useState<string>("1");
  const [rowsPerPage, setRowsPerPage] = useState<number>(24);
  const [serialMode, setSerialMode] = useState<"continuous" | "per-page">("continuous");
  const [dateMode, setDateMode] = useState<"blank" | "fixed">("blank");
  const [sheetDate, setSheetDate] = useState<string>(defaultDate);
  const [collectorName, setCollectorName] = useState<string>(settings.defaultSalesman || "");
  const [customerPharmacy, setCustomerPharmacy] = useState<string>("");
  const [receivableAmount, setReceivableAmount] = useState<string>("");
  const [includePendingParties, setIncludePendingParties] = useState<boolean>(false);

  const [previewPageIndex, setPreviewPageIndex] = useState<number>(0);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [downloadSuccess, setDownloadSuccess] = useState<boolean>(false);

  // Saved sheet slots
  const [slotNameInput, setSlotNameInput] = useState<string>("");
  const [savedSlots, setSavedSlots] = useState<SavedRecoverySheetSlot[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const slotsMountedRef = React.useRef(false);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(savedSlots));
      if (slotsMountedRef.current) {
        window.dispatchEvent(new CustomEvent("ak_recovery_sheet_slots_updated", { detail: { accountId: activeAccountId } }));
      } else {
        slotsMountedRef.current = true;
      }
    } catch {
      // ignore
    }
  }, [savedSlots, storageKey, activeAccountId]);

  const totalPages = useMemo(() => {
    const n = parseInt(totalPagesInput, 10);
    if (isNaN(n)) return 1;
    return Math.max(1, Math.min(100, n));
  }, [totalPagesInput]);

  const startPageNumber = useMemo(() => {
    const n = parseInt(startPageInput, 10);
    if (isNaN(n)) return 1;
    return Math.max(1, n);
  }, [startPageInput]);

  useEffect(() => {
    if (previewPageIndex >= totalPages) {
      setPreviewPageIndex(Math.max(0, totalPages - 1));
    }
  }, [totalPages, previewPageIndex]);

  const currentOptions: DailyRecoverySheetOptions = useMemo(
    () => ({
      sheetTitle: sheetTitle.trim() || "DAILY HANDWRITTEN RECOVERY SHEET",
      totalPages,
      startPageNumber,
      rowsPerPage,
      serialMode,
      dateMode,
      sheetDate,
      collectorName,
      customerPharmacy,
      receivableAmount,
      includePendingParties,
    }),
    [
      sheetTitle,
      totalPages,
      startPageNumber,
      rowsPerPage,
      serialMode,
      dateMode,
      sheetDate,
      collectorName,
      customerPharmacy,
      receivableAmount,
      includePendingParties,
    ]
  );

  const handleSetPages = (val: number) => {
    const clamped = Math.max(1, Math.min(100, Math.floor(val)));
    setTotalPagesInput(String(clamped));
  };

  const handleCustomerPharmacyChange = (val: string) => {
    setCustomerPharmacy(val);
    const trimmed = val.trim().toLowerCase();
    if (!trimmed) return;
    const match = pendingParties.find(
      (p) =>
        p.name.trim().toLowerCase() === trimmed ||
        (p.city ? `${p.name} (${p.city})`.trim().toLowerCase() === trimmed : false)
    );
    if (match && match.pendingDues > 0) {
      setReceivableAmount(String(match.pendingDues));
    }
  };

  const handleSaveSlot = () => {
    const cleanName =
      slotNameInput.trim() ||
      `${customerPharmacy.trim() || collectorName.trim() || "Daily Sheet"} (${totalPages}p)`;
    const newSlot: SavedRecoverySheetSlot = {
      id: `slot-${Date.now()}`,
      slotName: cleanName,
      options: currentOptions,
      createdAt: new Date().toISOString(),
    };
    setSavedSlots((prev) => [newSlot, ...prev]);
    setSlotNameInput("");
  };

  const handleApplySlot = (slot: SavedRecoverySheetSlot) => {
    const o = slot.options;
    setSheetTitle(o.sheetTitle);
    setTotalPagesInput(String(Math.max(1, Math.min(100, o.totalPages || 1))));
    setStartPageInput(String(Math.max(1, o.startPageNumber || 1)));
    setRowsPerPage(o.rowsPerPage || 24);
    setSerialMode(o.serialMode || "continuous");
    setDateMode(o.dateMode || "blank");
    setSheetDate(o.sheetDate || defaultDate);
    setCollectorName(o.collectorName || "");
    setCustomerPharmacy(o.customerPharmacy ?? o.areaRoute ?? "");
    setReceivableAmount(o.receivableAmount || "");
    setIncludePendingParties(Boolean(o.includePendingParties));
    setPreviewPageIndex(0);
  };

  const handleDeleteSlot = (id: string) => {
    setSavedSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const handleDownloadPdf = async () => {
    try {
      setIsDownloading(true);
      const doc = generateDailyRecoverySheetPdf(currentOptions, settings, pendingParties);
      const endPage = startPageNumber + totalPages - 1;
      const customerSlug = customerPharmacy.trim()
        ? `_${customerPharmacy.trim().replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 24)}`
        : "";
      const fileName = `Daily_Recovery_Sheet${customerSlug}_P${startPageNumber}-P${endPage}.pdf`;
      const ok = await downloadPdfSafely(doc, fileName);
      if (ok) {
        setDownloadSuccess(true);
        setTimeout(() => setDownloadSuccess(false), 3000);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const renderSheetPage = (pIdx: number, isPrintAll: boolean) => {
    const pageNo = startPageNumber + pIdx;
    const endPage = startPageNumber + totalPages - 1;
    const pharmacyName = (settings.pharmacyName || "AL BARKAT DISTRIBUTION").trim().toUpperCase();
    const addressPhone = [settings.address?.trim(), settings.phone ? `Tel: ${settings.phone}` : ""]
      .filter(Boolean)
      .join("  |  ");
    const dateDisplay =
      dateMode === "fixed" && sheetDate ? sheetDate : "____ / ____ / 202__";
    const collectorDisplay = collectorName.trim() || "__________________";
    const customerDisplay = customerPharmacy.trim() || "________________________";
    const rawRecvAmt = receivableAmount.trim();
    const numericRecvAmt = Number(rawRecvAmt.replace(/,/g, ""));
    const receivableDisplay = rawRecvAmt
      ? !isNaN(numericRecvAmt) && numericRecvAmt >= 0
        ? `${currency} ${numericRecvAmt.toLocaleString("en-PK")}`
        : `${currency} ${rawRecvAmt}`
      : `${currency} __________________`;

    const pageRows = Array.from({ length: rowsPerPage }, (_, rIdx) => {
      const globalIdx = pIdx * rowsPerPage + rIdx;
      const serialNo = serialMode === "per-page" ? rIdx + 1 : globalIdx + 1;
      const party =
        includePendingParties && globalIdx < pendingParties.length
          ? pendingParties[globalIdx]
          : null;
      return { serialNo, party };
    });

    return (
      <div
        key={`${isPrintAll ? "print" : "preview"}-${pIdx}`}
        className={`recovery-sheet-page bg-white text-slate-900 w-[210mm] min-h-[282mm] mx-auto px-[8mm] py-[7mm] border border-slate-300 shadow-lg flex flex-col justify-between ${
          isPrintAll && pIdx < totalPages - 1 ? "recovery-sheet-page-break" : ""
        }`}
        style={{ fontFamily: "Arial, Helvetica, sans-serif" }}
      >
        <div>
          {/* Top Pharmacy Header */}
          <div className="text-center pb-1.5">
            <h1 className="text-[16px] font-bold tracking-wide text-slate-950 uppercase leading-tight">
              {pharmacyName}
            </h1>
            {addressPhone && (
              <p className="text-[10px] text-slate-600 mt-0.5">{addressPhone}</p>
            )}
          </div>

          {/* Sheet Title Bar */}
          <div className="border border-slate-800 bg-slate-100 rounded px-3 py-1 text-center mb-2">
            <span className="text-[11.5px] font-bold tracking-wider uppercase text-slate-950">
              {sheetTitle.trim() || "DAILY HANDWRITTEN RECOVERY SHEET"}
            </span>
          </div>

          {/* Metadata Strip */}
          <div className="border border-slate-400 rounded px-3 py-1.5 mb-2 flex items-center justify-between gap-3 text-[10.5px] text-slate-800 text-center">
            <div className="flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-0.5">
                <div>
                  <span className="font-bold">Date: </span>
                  <span>{dateDisplay}</span>
                </div>
                <div>
                  <span className="font-bold">Collector: </span>
                  <span>{collectorDisplay}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-0.5">
                <div>
                  <span className="font-bold">Customer / Pharmacy: </span>
                  <span>{customerDisplay}</span>
                </div>
                <div>
                  <span className="font-bold">Receivable Amount: </span>
                  <span className="font-mono font-semibold text-slate-950">{receivableDisplay}</span>
                </div>
              </div>
            </div>
            <div className="text-center font-bold text-[12px] text-slate-950 whitespace-nowrap border-l border-slate-300 pl-3 min-w-[90px]">
              {totalPages > 1 ? `Page ${pageNo} of ${endPage}` : `Page ${pageNo}`}
            </div>
          </div>

          {/* Handwritten Recovery Table */}
          <table className="w-full border-collapse border border-slate-700 text-[10px] text-center">
            <thead>
              <tr className="bg-slate-200 text-slate-950 font-bold">
                <th className="border border-slate-600 py-1.5 px-1 text-center w-[5%]">Sr.</th>
                <th className="border border-slate-600 py-1.5 px-1.5 text-center w-[21%]">
                  Amount / Balance
                </th>
                <th className="border border-slate-600 py-1.5 px-1 text-center w-[11%]">
                  Date
                </th>
                <th className="border border-slate-600 py-1.5 px-1 text-center w-[14%]">
                  Prev. Balance
                </th>
                <th className="border border-slate-600 py-1.5 px-1 text-center w-[16%]">
                  Recv. Amount
                </th>
                <th className="border border-slate-600 py-1.5 px-1 text-center w-[14%]">
                  Rem. Balance
                </th>
                <th className="border border-slate-600 py-1.5 px-1 text-center w-[19%]">
                  Sign / Remark
                </th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map(({ serialNo, party }, rIdx) => (
                <tr
                  key={rIdx}
                  className={rIdx % 2 === 1 ? "bg-slate-50/70" : "bg-white"}
                  style={{ height: `${Math.min(11, 210 / rowsPerPage)}mm` }}
                >
                  <td className="border border-slate-400 px-1 text-center font-bold text-slate-600">
                    {serialNo}
                  </td>
                  <td className="border border-slate-400 px-1.5 text-center"></td>
                  <td className="border border-slate-400 px-1 text-center"></td>
                  <td className="border border-slate-400 px-1 text-center font-mono text-slate-900">
                    {party ? `${currency} ${Number(party.pendingDues || 0).toLocaleString("en-PK")}` : ""}
                  </td>
                  <td className="border border-slate-400 px-1 text-center"></td>
                  <td className="border border-slate-400 px-1 text-center"></td>
                  <td className="border border-slate-400 px-1 text-center"></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer Totals & Signatures */}
        <div className="mt-2">
          <div className="border border-slate-400 bg-slate-50 rounded px-3 py-2 text-[10px] space-y-1.5 text-slate-900 text-center">
            <div className="flex items-center justify-center font-bold gap-6">
              <span>Page Total Recv.: Rs. ________________</span>
              <span>Cash: Rs. ______________</span>
              <span>Bank/Online: Rs. ______________</span>
            </div>
            <div className="flex items-center justify-center gap-12 text-slate-700 pt-0.5">
              <span>Collector Signature: ________________________</span>
              <span>Verified / Manager Sign: ________________________</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-[9px] text-slate-500 mt-1">
            <span>{pharmacyName} &bull; Handwritten Daily Recovery Sheet</span>
            <span>
              Sheet {pageNo} / {endPage}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return createPortal(
    <div
      id="recovery-sheet-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="recovery-sheet-dialog bg-slate-100 sm:rounded-2xl border border-slate-200 shadow-2xl w-full max-w-7xl h-full sm:h-[92vh] flex flex-col overflow-hidden animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Action Bar (Hidden in Print) */}
        <div className="bg-slate-900 text-white px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-white">
                Handwritten Daily Recovery Sheet (1–100 Pages)
              </h3>
              <p className="text-[11px] text-slate-400">
                Create printable handwritten recovery sheets &amp; export multi-page PDF ({totalPages}{" "}
                {totalPages === 1 ? "page" : "pages"}, {totalPages * rowsPerPage} entry slots)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {downloadSuccess && (
              <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-lg text-xs font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>PDF Saved ({totalPages}p)</span>
              </span>
            )}

            <button
              type="button"
              id="btn-download-recovery-sheet-pdf"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isDownloading ? "Generating..." : `Download PDF (${totalPages}p)`}</span>
            </button>

            <button
              type="button"
              id="btn-print-recovery-sheet"
              onClick={handlePrint}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Sheet</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Recovery Sheet Builder"
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Split Body */}
        <div className="recovery-sheet-scroll flex-1 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Configuration Sidebar (Hidden in Print) */}
          <div className="w-full lg:w-88 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-4 space-y-4 overflow-y-auto shrink-0 print:hidden">
            {/* Page Count Selector (1 to 100) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="input-recovery-sheet-pages"
                  className="text-xs font-bold text-slate-800"
                >
                  Total Pages (1 – 100)
                </label>
                <span className="text-xs font-mono font-bold text-emerald-700">
                  {totalPages * rowsPerPage} rows total
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSetPages(totalPages - 1)}
                  disabled={totalPages <= 1}
                  className="p-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                  aria-label="Decrease pages"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="input-recovery-sheet-pages"
                  type="number"
                  min={1}
                  max={100}
                  value={totalPagesInput}
                  onChange={(e) => setTotalPagesInput(e.target.value)}
                  onBlur={() => setTotalPagesInput(String(totalPages))}
                  className="w-full px-3 py-2 text-center font-mono font-black text-base text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => handleSetPages(totalPages + 1)}
                  disabled={totalPages >= 100}
                  className="p-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                  aria-label="Increase pages"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Page Presets */}
              <div className="grid grid-cols-6 gap-1.5">
                {[1, 5, 10, 25, 50, 100].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleSetPages(num)}
                    className={`py-1.5 rounded-md text-xs font-mono font-bold border transition-colors cursor-pointer ${
                      totalPages === num
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            {/* Start Page & Rows Per Page */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label
                  htmlFor="input-sheet-start-page"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Start Page #
                </label>
                <input
                  id="input-sheet-start-page"
                  type="number"
                  min={1}
                  value={startPageInput}
                  onChange={(e) => setStartPageInput(e.target.value)}
                  onBlur={() => setStartPageInput(String(startPageNumber))}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold text-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="select-sheet-rows-per-page"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Slots / Page
                </label>
                <select
                  id="select-sheet-rows-per-page"
                  value={rowsPerPage}
                  onChange={(e) => setRowsPerPage(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <option value={18}>18 rows (Extra Tall)</option>
                  <option value={22}>22 rows (Wide Pen)</option>
                  <option value={24}>24 rows (Standard)</option>
                  <option value={28}>28 rows (Compact)</option>
                </select>
              </div>
            </div>

            {/* Sheet Details */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Sheet Heading
                </label>
                <input
                  type="text"
                  value={sheetTitle}
                  onChange={(e) => setSheetTitle(e.target.value)}
                  placeholder="DAILY HANDWRITTEN RECOVERY SHEET"
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800"
                />
              </div>

              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor="input-sheet-customer-pharmacy"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Customer / Pharmacy
                  </label>
                  <input
                    id="input-sheet-customer-pharmacy"
                    type="text"
                    list="recovery-sheet-customer-list"
                    value={customerPharmacy}
                    onChange={(e) => handleCustomerPharmacyChange(e.target.value)}
                    placeholder="Select or type customer / pharmacy"
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                  />
                  <datalist id="recovery-sheet-customer-list">
                    {pendingParties.map((p, idx) => (
                      <option
                        key={`${p.name}-${idx}`}
                        value={p.city ? `${p.name} (${p.city})` : p.name}
                      />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="input-sheet-receivable-amount"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Receivable Amount
                    </label>
                    <input
                      id="input-sheet-receivable-amount"
                      type="text"
                      value={receivableAmount}
                      onChange={(e) => setReceivableAmount(e.target.value)}
                      placeholder="Amount to receive"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Collector / Salesman
                    </label>
                    <input
                      type="text"
                      value={collectorName}
                      onChange={(e) => setCollectorName(e.target.value)}
                      placeholder="Blank line if empty"
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Date Header
                  </label>
                  <select
                    value={dateMode}
                    onChange={(e) => setDateMode(e.target.value as "blank" | "fixed")}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    <option value="blank">Blank Date Line</option>
                    <option value="fixed">Selected Date</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Serial Numbering
                  </label>
                  <select
                    value={serialMode}
                    onChange={(e) =>
                      setSerialMode(e.target.value as "continuous" | "per-page")
                    }
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    <option value="continuous">Continuous (1..N)</option>
                    <option value="per-page">Per Page (1..{rowsPerPage})</option>
                  </select>
                </div>
              </div>

              {dateMode === "fixed" && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Sheet Date
                  </label>
                  <input
                    type="date"
                    value={sheetDate}
                    onChange={(e) => setSheetDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800"
                  />
                </div>
              )}

              {pendingParties.length > 0 && (
                <label className="flex items-start gap-2 pt-1 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includePendingParties}
                    onChange={(e) => setIncludePendingParties(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 text-emerald-600 cursor-pointer"
                  />
                  <span>
                    Pre-fill {pendingParties.length} pending party balances in Prev. Balance
                  </span>
                </label>
              )}
            </div>

            {/* Save & Manage Sheet Slots */}
            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <div className="text-xs font-bold text-slate-800">
                Saved Sheet Slots ({savedSlots.length})
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  id="input-save-sheet-slot-name"
                  type="text"
                  value={slotNameInput}
                  onChange={(e) => setSlotNameInput(e.target.value)}
                  placeholder="Slot name (e.g. City Route 25p)"
                  className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800"
                />
                <button
                  type="button"
                  id="btn-save-recovery-sheet-slot"
                  onClick={handleSaveSlot}
                  className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-lg flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Add Slot</span>
                </button>
              </div>

              {savedSlots.length > 0 && (
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {savedSlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleApplySlot(slot)}
                        className="flex-1 text-left font-semibold text-slate-800 hover:text-emerald-700 truncate cursor-pointer"
                        title={`Load ${slot.slotName}`}
                      >
                        {slot.slotName}
                        <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                          ({slot.options.totalPages}p &times; {slot.options.rowsPerPage})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSlot(slot.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Remove saved slot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Live A4 Preview Pane */}
          <div className="flex-1 flex flex-col overflow-hidden bg-slate-200/80">
            {/* Preview Page Switcher Bar (Hidden in Print) */}
            <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center justify-between gap-2 shrink-0 print:hidden">
              <div className="text-xs font-semibold text-slate-600">
                A4 Portrait Preview &bull;{" "}
                <span className="font-mono font-bold text-slate-900">
                  Page {startPageNumber + previewPageIndex} of {startPageNumber + totalPages - 1}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewPageIndex((p) => Math.max(0, p - 1))}
                  disabled={previewPageIndex <= 0}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-md text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="text-xs font-mono font-bold text-slate-800 px-2">
                  {previewPageIndex + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={previewPageIndex >= totalPages - 1}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-md text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* On-screen Single Page Preview (Hidden during window.print) */}
            <div className="flex-1 overflow-auto p-3 sm:p-6 print:hidden">
              {renderSheetPage(previewPageIndex, false)}
            </div>

            {/* Print-Only Full Multi-Page Output (1..totalPages) */}
            <div className="hidden print:block">
              {Array.from({ length: totalPages }, (_, idx) => renderSheetPage(idx, true))}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
