import React, { useState, useMemo, useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { Product, PriceListVersion, PharmacySettings, StockSummaryItem } from "../types";
import {
  generateInventoryPriceListPdf,
  downloadPdfSafely,
  getPdfBlobUrl,
  InventoryPdfPriceMode,
} from "../utils/pdfGenerator";
import {
  X,
  Download,
  Printer,
  ExternalLink,
  Search,
  FileText,
  CheckCircle2,
  Package,
} from "lucide-react";

interface InventoryPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  version: PriceListVersion;
  settings: PharmacySettings;
  stockSummaries?: StockSummaryItem[];
  initialPriceMode?: InventoryPdfPriceMode;
  initialInStockOnly?: boolean;
}

export const InventoryPdfModal: React.FC<InventoryPdfModalProps> = ({
  isOpen,
  onClose,
  products,
  version,
  settings,
  stockSummaries,
  initialPriceMode = "both",
  initialInStockOnly = false,
}) => {
  const [searchFilter, setSearchFilter] = useState("");
  const [priceMode, setPriceMode] = useState<InventoryPdfPriceMode>(initialPriceMode);
  const [inStockOnly, setInStockOnly] = useState<boolean>(initialInStockOnly);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPriceMode(initialPriceMode);
      setInStockOnly(initialInStockOnly);
      setPdfError(null);
      setDownloadSuccess(false);
    }
  }, [isOpen, initialPriceMode, initialInStockOnly]);

  const stockMap = useMemo(() => {
    const map = new Map<string, number>();
    if (stockSummaries) {
      stockSummaries.forEach((s) => {
        if (s.productId) map.set(s.productId, Number(s.currentStock) || 0);
        if (s.productName) map.set(s.productName.toLowerCase().trim(), Number(s.currentStock) || 0);
      });
    }
    return map;
  }, [stockSummaries]);

  const getStockQty = (prod: Product) =>
    stockMap.get(prod.id) ?? stockMap.get((prod.name || "").toLowerCase().trim()) ?? 0;

  const scopedProducts = useMemo(() => {
    if (!inStockOnly) return products;
    return products.filter((p) => getStockQty(p) > 0);
  }, [products, inStockOnly, stockMap]);

  const filteredProducts = useMemo(() => {
    if (!searchFilter.trim()) return scopedProducts;
    const q = searchFilter.toLowerCase().trim();
    return scopedProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.productCode && p.productCode.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q))
    );
  }, [scopedProducts, searchFilter]);

  const summaryTotals = useMemo(() => {
    let totalUnits = 0;
    let totalCostVal = 0;
    let totalSaleVal = 0;
    filteredProducts.forEach((p) => {
      const qty = getStockQty(p);
      const sale = Number(p.price) || 0;
      const cost = p.costPrice !== undefined ? Number(p.costPrice) : Math.round(sale * 0.78);
      totalUnits += qty;
      totalCostVal += qty * cost;
      totalSaleVal += qty * sale;
    });
    return {
      totalUnits,
      totalCostVal: Math.round(totalCostVal),
      totalSaleVal: Math.round(totalSaleVal),
    };
  }, [filteredProducts, stockMap]);

  if (!isOpen) return null;

  const modeSlug =
    priceMode === "stock_by_name"
      ? "Stock_By_Name"
      : priceMode === "purchase_only"
      ? "Purchase_Rate"
      : priceMode === "sale_only"
      ? "Sale_Rate"
      : "Purchase_and_Sale";
  const scopeSlug = inStockOnly ? "Current_Stock" : "All_Catalog";
  const fileName = `${(settings.pharmacyName || "PharmaFlow").replace(/\s+/g, "_")}_${scopeSlug}_${modeSlug}.pdf`;

  const bannerTitle =
    priceMode === "stock_by_name"
      ? inStockOnly
        ? "Current Stock Sheet (By Name)"
        : "Master Stock List (By Name)"
      : priceMode === "purchase_only"
      ? inStockOnly
        ? "Current Stock — Purchase Rate"
        : "Inventory Catalog — Purchase Rate"
      : priceMode === "sale_only"
      ? inStockOnly
        ? "Current Stock — Sale Rate"
        : "Inventory Catalog — Sale Rate"
      : inStockOnly
      ? "Current Stock — Purchase & Sale Rates"
      : "Master Price List & Catalog";

  const handleDownloadPdf = async () => {
    try {
      setPdfError(null);
      setIsDownloading(true);
      const doc = generateInventoryPriceListPdf(filteredProducts, version, settings, stockSummaries, {
        priceMode,
        inStockOnly: false, // already scoped & filtered above
        titleOverride: bannerTitle.toUpperCase(),
      });
      const ok = await downloadPdfSafely(doc, fileName);
      if (ok) {
        setDownloadSuccess(true);
        setTimeout(() => setDownloadSuccess(false), 3500);
      } else {
        setPdfError("Error saving PDF. Please try using the Print button as an alternative.");
      }
    } catch (err) {
      console.error("Failed to generate/download Inventory PDF:", err);
      setPdfError("Error generating PDF. Please use the Print button as an alternative.");
    } finally {
      setIsDownloading(false);
    }
  };

  const handleOpenPdfInNewTab = async () => {
    try {
      const doc = generateInventoryPriceListPdf(filteredProducts, version, settings, stockSummaries, {
        priceMode,
        inStockOnly: false,
        titleOverride: bannerTitle.toUpperCase(),
      });
      if (Capacitor.isNativePlatform()) {
        await downloadPdfSafely(doc, fileName);
        return;
      }
      const url = getPdfBlobUrl(doc);
      window.open(url, "_blank");
    } catch (err) {
      console.error("Failed to open PDF in new tab:", err);
      window.print();
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      id="inventory-pdf-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-1.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="inventory-modal-dialog w-full max-w-5xl bg-white rounded-2xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col max-h-[95vh] sm:max-h-[93vh] animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Top Header Bar (Hidden when printing) */}
        <div className="print:hidden bg-slate-900 text-white px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2 shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-white truncate">
                  Stock PDF Export
                </h3>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-400/30 shrink-0">
                  {version?.versionName || "Catalog v1"}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {filteredProducts.length} Items &bull; {summaryTotals.totalUnits.toLocaleString()} Units
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              id="btn-modal-download-inventory-pdf"
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 active:scale-95 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer"
              title="Download standalone PDF document to your device"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isDownloading ? "Generating..." : "Download PDF"}</span>
            </button>

            <button
              type="button"
              id="btn-modal-open-tab-inventory-pdf"
              onClick={handleOpenPdfInNewTab}
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 transition-colors cursor-pointer"
              title="Open full PDF in a new browser tab"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Tab</span>
            </button>

            <button
              type="button"
              id="btn-modal-print-inventory-pdf"
              onClick={handlePrint}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer"
              title="Print standard A4 Inventory Catalog"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print A4</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Stock PDF Preview"
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Inline Status Banner */}
        {(downloadSuccess || pdfError) && (
          <div
            className={`print:hidden px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2 shrink-0 border-b ${
              pdfError
                ? "bg-rose-50 text-rose-800 border-rose-200"
                : "bg-emerald-50 text-emerald-800 border-emerald-200"
            }`}
          >
            <span className="flex items-center gap-1.5">
              {!pdfError && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
              {pdfError || `PDF saved (${fileName})!`}
            </span>
            <button
              type="button"
              onClick={() => {
                setPdfError(null);
                setDownloadSuccess(false);
              }}
              className="text-current opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Single Scrollable Container (Options + Printable A4 Sheet) */}
        <div className="inventory-modal-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain bg-slate-100">
          {/* Options & Filter Bar (Inside scroll container so it never crushes mobile preview) */}
          <div className="print:hidden bg-white p-3 sm:p-4 border-b border-slate-200 space-y-2.5 text-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "both", label: "Purchase & Sale" },
                    { id: "purchase_only", label: "Purchase Price Only" },
                    { id: "sale_only", label: "Sale Price Only" },
                    { id: "stock_by_name", label: "Stock by Name" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPriceMode(opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer border text-center ${
                      priceMode === opt.id
                        ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setInStockOnly(true)}
                  className={`flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md font-bold transition-all cursor-pointer ${
                    inStockOnly
                      ? "bg-emerald-600 text-white shadow-2xs"
                      : "text-slate-600 hover:bg-white"
                  }`}
                >
                  <Package className="w-3 h-3" />
                  <span>Current Stock (&gt; 0)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInStockOnly(false)}
                  className={`px-2.5 py-1.5 rounded-md font-bold transition-all cursor-pointer ${
                    !inStockOnly
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "text-slate-600 hover:bg-white"
                  }`}
                >
                  All Items ({products.length})
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[180px] sm:max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search product name, code, or category..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>
              <div className="flex items-center gap-2 text-slate-600 font-medium text-[11px]">
                <span>
                  Showing: <strong>{filteredProducts.length}</strong> items
                </span>
                <span className="hidden md:inline text-slate-400">&bull;</span>
                <span className="hidden md:inline font-mono text-slate-500">
                  Lic: {settings.licenseNo || "Direct"}
                </span>
              </div>
            </div>
          </div>

          {/* Sheet Wrapper (Block flow with mx-auto prevents flex-scroll collapse on WebView/Safari) */}
          <div className="p-2.5 sm:p-6 print:p-0">
            <div
              id="inventory-printable-catalog"
              className="w-full max-w-[210mm] mx-auto bg-white border border-slate-300 shadow-md p-3.5 sm:p-8 text-slate-800 rounded-xl sm:rounded-sm print:rounded-none print:border-none print:shadow-none print:p-4"
            >
              {/* Catalog Banner Header */}
              <div className="border-b-2 border-slate-900 pb-3.5 mb-4 flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2.5">
                <div>
                  <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
                    {settings.pharmacyName || "AK PHARMACY"}
                  </h1>
                  <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
                    {settings.address || "16, Sahiwal Estate, Arif Road, Sahiwal"} &bull; Ph: {settings.phone || "040-4500933"}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-slate-500">
                    Drug Lic: {settings.licenseNo || "Direct"} &bull; NTN #: {settings.ntn || "Direct"}
                  </p>
                </div>
                <div className="sm:text-right">
                  <span className="inline-block px-2.5 py-1 bg-slate-900 text-white font-bold text-[11px] sm:text-xs uppercase tracking-wider rounded">
                    {bannerTitle}
                  </span>
                  <p className="text-[11px] font-mono font-bold text-slate-800 mt-1">
                    {version?.versionName || "Catalog v1"} &bull; {inStockOnly ? "In-Stock Only" : "All Items"}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Date: {new Date().toLocaleDateString("en-GB")}
                  </p>
                </div>
              </div>

              {/* Mobile Friendly Item List (< sm, hidden when printing) */}
              <div className="sm:hidden print:hidden divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {filteredProducts.length === 0 ? (
                  <div className="py-10 px-4 text-center text-slate-400 text-xs">
                    No products found for this filter.
                  </div>
                ) : (
                  filteredProducts.map((prod, idx) => {
                    const availStock = getStockQty(prod);
                    const salePrice = Number(prod.price) || 0;
                    const costPrice = prod.costPrice !== undefined ? Number(prod.costPrice) : Math.round(salePrice * 0.78);
                    return (
                      <div
                        key={prod.id || idx}
                        className={`p-3 space-y-1.5 ${idx % 2 === 0 ? "bg-slate-50/70" : "bg-white"}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-mono text-slate-400">#{idx + 1}</span>
                              <span className="text-[10px] font-mono font-bold text-blue-900 bg-blue-50 px-1.5 py-0.2 rounded">
                                {prod.productCode || `PRD-${String(idx + 1).padStart(3, "0")}`}
                              </span>
                              <span className="text-[10px] text-slate-500 truncate">
                                {prod.category || "General Supplies"}
                              </span>
                            </div>
                            <div className="font-bold text-xs text-slate-900 mt-0.5 break-words">
                              {prod.name}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold shrink-0 ${
                              availStock > 0
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-rose-50 text-rose-700 border border-rose-200"
                            }`}
                          >
                            Qty: {availStock.toLocaleString()}
                          </span>
                        </div>

                        {priceMode === "stock_by_name" ? (
                          <div className="flex items-center justify-between text-[11px] pt-0.5">
                            <span className="text-slate-500">Status</span>
                            <span
                              className={`font-bold ${
                                availStock <= 0
                                  ? "text-rose-600"
                                  : availStock < 10
                                  ? "text-amber-600"
                                  : "text-emerald-700"
                              }`}
                            >
                              {availStock <= 0 ? "Out of Stock" : availStock < 10 ? "Low Stock" : "In Stock"}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5 font-mono">
                            {(priceMode === "both" || priceMode === "purchase_only") && (
                              <span className="text-emerald-800 font-bold">
                                Purchase: Rs. {costPrice.toLocaleString("en-PK")}
                              </span>
                            )}
                            {priceMode === "purchase_only" && (
                              <span className="text-slate-900 font-bold">
                                Value: Rs. {Math.round(availStock * costPrice).toLocaleString("en-PK")}
                              </span>
                            )}
                            {(priceMode === "both" || priceMode === "sale_only") && (
                              <span className="text-blue-800 font-bold">
                                Sale: Rs. {salePrice.toLocaleString("en-PK")}
                              </span>
                            )}
                            {priceMode === "sale_only" && (
                              <span className="text-slate-900 font-bold">
                                Value: Rs. {Math.round(availStock * salePrice).toLocaleString("en-PK")}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop & Print A4 Catalog Table */}
              <div className="hidden sm:block print:block overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white font-semibold text-[11px]">
                      <th className="py-2 px-2 text-center w-8">#</th>
                      <th className="py-2 px-2.5 w-20">Code</th>
                      <th className="py-2 px-3">Product Description</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3 text-right w-16">Stock</th>
                      {priceMode === "stock_by_name" && (
                        <th className="py-2 px-3 text-right w-24">Status</th>
                      )}
                      {(priceMode === "both" || priceMode === "purchase_only") && (
                        <th className="py-2 px-3 text-right w-24 text-emerald-300">Purchase Rate</th>
                      )}
                      {priceMode === "purchase_only" && (
                        <th className="py-2 px-3 text-right w-28">Cost Value</th>
                      )}
                      {(priceMode === "both" || priceMode === "sale_only") && (
                        <th className="py-2 px-3 text-right w-24">Sale Rate</th>
                      )}
                      {priceMode === "sale_only" && (
                        <th className="py-2 px-3 text-right w-28">Sale Value</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredProducts.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          No products found for this filter.
                        </td>
                      </tr>
                    ) : (
                      filteredProducts.map((prod, idx) => {
                        const availStock = getStockQty(prod);
                        const salePrice = Number(prod.price) || 0;
                        const costPrice = prod.costPrice !== undefined ? Number(prod.costPrice) : Math.round(salePrice * 0.78);
                        return (
                          <tr
                            key={prod.id || idx}
                            className={idx % 2 === 0 ? "bg-slate-50/70" : "bg-white"}
                          >
                            <td className="py-2 px-2 text-center font-mono text-slate-500 text-[11px]">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-2.5 font-mono font-bold text-blue-900 text-[11px]">
                              {prod.productCode || `PRD-${String(idx + 1).padStart(3, "0")}`}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-900">
                              {prod.name}
                            </td>
                            <td className="py-2 px-3 text-slate-500 text-[11px]">
                              {prod.category || "General Supplies"}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold">
                              <span className={availStock > 0 ? "text-emerald-700" : "text-rose-600"}>
                                {availStock.toLocaleString()}
                              </span>
                            </td>
                            {priceMode === "stock_by_name" && (
                              <td className="py-2 px-3 text-right text-[11px] font-bold">
                                <span
                                  className={
                                    availStock <= 0
                                      ? "text-rose-600"
                                      : availStock < 10
                                      ? "text-amber-600"
                                      : "text-emerald-700"
                                  }
                                >
                                  {availStock <= 0 ? "Out of Stock" : availStock < 10 ? "Low Stock" : "In Stock"}
                                </span>
                              </td>
                            )}
                            {(priceMode === "both" || priceMode === "purchase_only") && (
                              <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800 bg-emerald-50/30">
                                Rs. {costPrice.toLocaleString("en-PK")}
                              </td>
                            )}
                            {priceMode === "purchase_only" && (
                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                                Rs. {Math.round(availStock * costPrice).toLocaleString("en-PK")}
                              </td>
                            )}
                            {(priceMode === "both" || priceMode === "sale_only") && (
                              <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                                Rs. {salePrice.toLocaleString("en-PK")}
                              </td>
                            )}
                            {priceMode === "sale_only" && (
                              <td className="py-2 px-3 text-right font-mono font-bold text-blue-800">
                                Rs. {Math.round(availStock * salePrice).toLocaleString("en-PK")}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Catalog Summary Footer */}
              <div className="mt-5 pt-4 border-t-2 border-slate-300 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 text-xs">
                <div className="text-slate-500 text-[11px]">
                  <span>Total Items: <strong>{filteredProducts.length} Products</strong></span>
                  <span className="mx-2">&bull;</span>
                  <span>Total Stock Units: <strong>{summaryTotals.totalUnits.toLocaleString()}</strong></span>
                </div>
                {priceMode === "stock_by_name" ? (
                  <div className="font-bold text-slate-700 text-xs">
                    Stock-by-Name Sheet (Rates Hidden)
                  </div>
                ) : priceMode === "purchase_only" ? (
                  <div className="font-bold text-slate-900 text-sm">
                    Purchase Stock Value:{" "}
                    <span className="text-emerald-700 font-mono">
                      Rs. {summaryTotals.totalCostVal.toLocaleString("en-PK")}
                    </span>
                  </div>
                ) : priceMode === "sale_only" ? (
                  <div className="font-bold text-slate-900 text-sm">
                    Sale Stock Value:{" "}
                    <span className="text-blue-700 font-mono">
                      Rs. {summaryTotals.totalSaleVal.toLocaleString("en-PK")}
                    </span>
                  </div>
                ) : (
                  <div className="font-bold text-slate-900 text-xs sm:text-sm sm:text-right">
                    Cost Value:{" "}
                    <span className="text-emerald-700 font-mono">
                      Rs. {summaryTotals.totalCostVal.toLocaleString("en-PK")}
                    </span>
                    <span className="mx-2 text-slate-400">|</span>
                    Sale Value:{" "}
                    <span className="text-blue-700 font-mono">
                      Rs. {summaryTotals.totalSaleVal.toLocaleString("en-PK")}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
