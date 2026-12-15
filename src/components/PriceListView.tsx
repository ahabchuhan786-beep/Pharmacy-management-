import React, { useState, useMemo, useEffect } from "react";
import { useApp } from "../context/AppContext";
import { Product } from "../types";
import { ImportPriceListModal } from "./ImportPriceListModal";
import { ConfirmDeleteModal } from "./ConfirmDeleteModal";
import { StockAdjustmentModal } from "./StockAdjustmentModal";
import * as XLSX from "xlsx";
import {
  Search,
  Plus,
  Upload,
  Download,
  Filter,
  Trash2,
  Edit2,
  Check,
  X,
  Layers,
  Sparkles,
  Tag,
  RefreshCw,
  SlidersHorizontal,
  FileText,
  Clock,
  Printer,
  Ban,
  DollarSign,
  ChevronDown,
  Package,
  ArrowUpRight,
  ArrowDownLeft,
  AlertTriangle,
  Eye,
  CheckCircle2,
} from "lucide-react";
import { ProductHistoryModal } from "./ProductHistoryModal";
import {
  generateInventoryPriceListPdf,
  generateProductHistoryPdf,
  downloadPdfSafely,
  downloadBinaryBase64Safely,
  InventoryPdfPriceMode,
} from "../utils/pdfGenerator";
import { InventoryPdfModal } from "./InventoryPdfModal";
import { AdjustPurchaseRateModal } from "./AdjustPurchaseRateModal";

type StockSectionTab = "all" | "in-stock" | "low-out" | "adjusted" | "history";

const DEFAULT_PRODUCT_CATEGORIES = [
  "General Supplies",
  "Batteries & Accessories",
  "Cannula & IV Sets",
  "Catheters & Tubes",
  "Diagnostic Devices",
  "Diagnostic Strips",
  "Diagnostic Supplies",
  "Disposables & Prep",
  "Dressing & Wound Care",
  "Gloves & PPE",
  "Infant Nutrition",
  "IV & Infusion",
  "Medical Devices",
  "Pharmaceuticals",
  "Surgical Disposables",
  "Surgical Instruments",
  "Syringes & Needles",
  "Tapes & Bandages",
];

export const PriceListView: React.FC = () => {
  const {
    priceListVersions,
    activeVersionId,
    setActiveVersionId,
    currentProducts,
    addProductToMaster,
    updateProductInMaster,
    deleteProductFromMaster,
    deleteMultipleProducts,
    resetToDefaultCatalog,
    getItemAvailableStock,
    getProductMovementHistory,
    zeroOutItemStock,
    setActiveNavTab,
    purchases,
    orders,
    returns,
    stockAdjustments,
    getStockSummaries,
    settings,
    generateProductCode,
  } = useApp();

  const [activeSection, setActiveSection] = useState<StockSectionTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [stockFilter, setStockFilter] = useState<"all" | "in-stock" | "low-out" | "adjusted">("all");
  const [sortOption, setSortOption] = useState<
    | "name-asc"
    | "name-desc"
    | "price-asc"
    | "price-desc"
    | "cost-asc"
    | "cost-desc"
    | "margin-desc"
    | "stock-desc"
    | "stock-asc"
  >("name-asc");
  const [showImportModal, setShowImportModal] = useState(false);
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [productToAdjust, setProductToAdjust] = useState<Product | null>(null);
  const [productForHistory, setProductForHistory] = useState<Product | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  // Stock PDF export options & modal state
  const [showInventoryPdfModal, setShowInventoryPdfModal] = useState(false);
  const [pdfModalInitialMode, setPdfModalInitialMode] = useState<InventoryPdfPriceMode>("both");
  const [pdfModalInitialInStockOnly, setPdfModalInitialInStockOnly] = useState<boolean>(true);
  const [pdfInStockOnly, setPdfInStockOnly] = useState<boolean>(true);
  const [showPdfMenu, setShowPdfMenu] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  // Product History Section state
  const [historyProductId, setHistoryProductId] = useState<string>("all");
  const [historyTypeFilter, setHistoryTypeFilter] = useState<string>("all");
  const [historySearch, setHistorySearch] = useState<string>("");

  // Dedicated Purchase Rate Adjustment modal state
  const [showAdjustPurchaseRateModal, setShowAdjustPurchaseRateModal] = useState(false);
  const [productForPurchaseRate, setProductForPurchaseRate] = useState<Product | null>(null);

  // Confirm delete modal state
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    itemDescription?: string;
    confirmButtonText?: string;
    onConfirm: () => void;
  } | null>(null);

  // New Product Modal Form State
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("General Supplies");
  const [isNewCategoryCustom, setIsNewCategoryCustom] = useState(false);
  const [newPrice, setNewPrice] = useState<number | string>(0);
  const [newCostPrice, setNewCostPrice] = useState<number | string>(0);
  const [newCode, setNewCode] = useState("");

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [isEditCategoryCustom, setIsEditCategoryCustom] = useState(false);
  const [editPrice, setEditPrice] = useState<number | string>(0);
  const [editCostPrice, setEditCostPrice] = useState<number | string>(0);
  const [editCode, setEditCode] = useState("");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

  // Close PDF options dialog on Escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowPdfMenu(false);
    };
    if (showPdfMenu) {
      window.addEventListener("keydown", handleEsc);
    }
    return () => window.removeEventListener("keydown", handleEsc);
  }, [showPdfMenu]);

  const activeVer = priceListVersions.find((v) => v.id === activeVersionId) || priceListVersions[0];

  // Distinct categories present in current catalog
  const categories = useMemo(() => {
    const set = new Set<string>();
    currentProducts.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort();
  }, [currentProducts]);

  // Selectable categories for Add/Edit dropdowns (always populated even when catalog is empty)
  const categoryOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_PRODUCT_CATEGORIES);
    currentProducts.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    const rest = Array.from(set)
      .filter((c) => c !== "General Supplies")
      .sort((a, b) => a.localeCompare(b));
    return ["General Supplies", ...rest];
  }, [currentProducts]);

  // Inventory KPI metrics & section counts
  const inventoryStats = useMemo(() => {
    const summaries = getStockSummaries();
    let totalStockUnits = 0;
    let totalCostVal = 0;
    let totalRetailVal = 0;
    let inStockCount = 0;
    let lowOutCount = 0;
    let adjustedCount = 0;
    let totalPurchasedUnits = 0;
    let totalSoldUnits = 0;
    let catalogCostVal = 0;
    let catalogRetailVal = 0;

    summaries.forEach((s) => {
      const units = s.availableStock || 0;
      totalStockUnits += units;
      totalCostVal += s.stockValueCost || 0;
      totalRetailVal += s.stockValueRetail || 0;
      totalPurchasedUnits += s.totalPurchased || 0;
      totalSoldUnits += s.totalSold || 0;
      if (units > 0) inStockCount++;
      if (units < 10) lowOutCount++;
      if (s.totalAdjustedIncrease > 0 || s.totalAdjustedDecrease > 0) adjustedCount++;
    });

    currentProducts.forEach((p) => {
      const cost = p.costPrice !== undefined ? Number(p.costPrice) : Math.round(p.price * 0.78);
      catalogCostVal += cost;
      catalogRetailVal += Number(p.price) || 0;
    });

    const totalPurchasesValue = purchases.reduce((sum, pur) => sum + (Number(pur.grandTotal) || 0), 0);
    const potentialProfit = Math.max(0, totalRetailVal - totalCostVal);
    const avgMarginPct = totalRetailVal > 0 ? (potentialProfit / totalRetailVal) * 100 : 0;
    const catalogMarginVal = Math.max(0, catalogRetailVal - catalogCostVal);
    const catalogMarginPct = catalogRetailVal > 0 ? (catalogMarginVal / catalogRetailVal) * 100 : 0;

    return {
      totalProducts: currentProducts.length,
      inStockCount,
      lowOutCount,
      adjustedCount,
      totalStockUnits,
      totalCostVal: Math.round(totalCostVal),
      totalRetailVal: Math.round(totalRetailVal),
      potentialProfit: Math.round(potentialProfit),
      avgMarginPct,
      catalogCostVal: Math.round(catalogCostVal),
      catalogRetailVal: Math.round(catalogRetailVal),
      catalogMarginVal: Math.round(catalogMarginVal),
      catalogMarginPct,
      totalPurchasesValue: Math.round(totalPurchasesValue),
      totalPurchasedUnits,
      totalSoldUnits,
    };
  }, [currentProducts, purchases, orders, returns, stockAdjustments]);

  // Switch Stock Section Tab
  const handleSelectSection = (tab: StockSectionTab) => {
    setActiveSection(tab);
    if (tab !== "history") {
      setStockFilter(tab);
    }
  };

  // Filtered & Sorted Products
  const displayedProducts = useMemo(() => {
    let list = [...currentProducts];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.productCode && p.productCode.toLowerCase().includes(q)) ||
          (p.category && typeof p.category === "string" && p.category.toLowerCase().includes(q))
      );
    }

    if (selectedCategory !== "all") {
      list = list.filter((p) => p.category === selectedCategory);
    }

    if (stockFilter !== "all") {
      list = list.filter((p) => {
        const st = getItemAvailableStock(p.id, p.name);
        if (stockFilter === "in-stock") return st.availableStock > 0;
        if (stockFilter === "low-out") return st.availableStock < 10;
        if (stockFilter === "adjusted") return st.totalAdjustedIncrease > 0 || st.totalAdjustedDecrease > 0;
        return true;
      });
    }

    list.sort((a, b) => {
      const costA = a.costPrice !== undefined ? a.costPrice : Math.round(a.price * 0.78);
      const costB = b.costPrice !== undefined ? b.costPrice : Math.round(b.price * 0.78);
      const marginA = a.price - costA;
      const marginB = b.price - costB;

      if (sortOption === "name-asc") return a.name.localeCompare(b.name);
      if (sortOption === "name-desc") return b.name.localeCompare(a.name);
      if (sortOption === "price-asc") return a.price - b.price;
      if (sortOption === "price-desc") return b.price - a.price;
      if (sortOption === "cost-asc") return costA - costB;
      if (sortOption === "cost-desc") return costB - costA;
      if (sortOption === "margin-desc") return marginB - marginA;
      if (sortOption === "stock-desc") {
        return getItemAvailableStock(b.id, b.name).availableStock - getItemAvailableStock(a.id, a.name).availableStock;
      }
      if (sortOption === "stock-asc") {
        return getItemAvailableStock(a.id, a.name).availableStock - getItemAvailableStock(b.id, b.name).availableStock;
      }
      return 0;
    });

    return list;
  }, [currentProducts, searchQuery, selectedCategory, stockFilter, sortOption, purchases, orders, returns, stockAdjustments]);

  useEffect(() => {
    setSelectedProductIds((prev) => prev.filter((id) => currentProducts.some((p) => p.id === id)));
  }, [currentProducts]);

  const allDisplayedSelected =
    displayedProducts.length > 0 &&
    displayedProducts.every((p) => selectedProductIds.includes(p.id));

  const toggleSelectAllProducts = () => {
    if (allDisplayedSelected) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(displayedProducts.map((p) => p.id));
    }
  };

  const toggleSelectProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Complete Product Movement History dataset for the Stock History Section
  const historyRows = useMemo(() => {
    if (historyProductId !== "all") {
      const prod = currentProducts.find((p) => p.id === historyProductId);
      if (!prod) return [];
      const entries = getProductMovementHistory(prod.id || prod.name).map((e) => ({
        ...e,
        product: prod,
      }));
      return entries.filter((e) => {
        if (historyTypeFilter !== "all") {
          if (historyTypeFilter === "Return") {
            if (!e.type.includes("Return")) return false;
          } else if (historyTypeFilter === "Adjustment") {
            if (e.type !== "Stock Adjustment") return false;
          } else if (e.type !== historyTypeFilter) {
            return false;
          }
        }
        if (historySearch.trim()) {
          const q = historySearch.toLowerCase().trim();
          return (
            e.referenceNumber.toLowerCase().includes(q) ||
            (e.partyName || "").toLowerCase().includes(q) ||
            (e.notes || "").toLowerCase().includes(q) ||
            prod.name.toLowerCase().includes(q)
          );
        }
        return true;
      });
    }

    // All products consolidated chronological ledger
    const productById = new Map<string, Product>();
    const productByNorm = new Map<string, Product>();
    currentProducts.forEach((p) => {
      productById.set(p.id, p);
      productByNorm.set((p.name || "").toLowerCase().trim(), p);
    });

    const resolveProd = (pId?: string, pName?: string): Product => {
      if (pId && productById.has(pId)) return productById.get(pId)!;
      const norm = (pName || "").toLowerCase().trim();
      if (norm && productByNorm.has(norm)) return productByNorm.get(norm)!;
      return {
        id: pId || `custom-${norm}`,
        name: pName || "Unknown Product",
        normalizedName: norm,
        category: "General Supplies",
        price: 0,
        sourcePriceListVersion: activeVer?.versionName || "Price List v1",
        createdAt: "",
        updatedAt: "",
      };
    };

    type AllHistoryRow = {
      id: string;
      date: string;
      sortMs: number;
      type: "Purchase" | "Sale" | "Sale Return" | "Purchase Return" | "Stock Adjustment";
      referenceNumber: string;
      partyName: string;
      quantityChange: number;
      rate: number;
      amount: number;
      batch?: string;
      notes?: string;
      runningStock?: number;
      product: Product;
    };

    const all: AllHistoryRow[] = [];
    const parseMs = (d?: string) => {
      if (!d) return 0;
      const t = new Date(d).getTime();
      return Number.isFinite(t) ? t : 0;
    };

    purchases.forEach((pur) => {
      (pur.items || []).forEach((it) => {
        const qty = (Number(it.quantity) || 0) + (Number(it.bon) || 0);
        all.push({
          id: `all-pur-${pur.id}-${it.id}`,
          date: pur.purchaseDate,
          sortMs: parseMs(pur.createdAt || pur.purchaseDate),
          type: "Purchase",
          referenceNumber: pur.purchaseNumber,
          partyName: pur.supplierName || "Supplier",
          quantityChange: qty,
          rate: Number(it.costRate) || 0,
          amount: Number(it.amount) || 0,
          batch: it.batch,
          notes: pur.supplierInvoiceNo ? `Bill #${pur.supplierInvoiceNo}` : undefined,
          product: resolveProd(it.productId, it.productName),
        });
      });
    });

    orders.forEach((ord) => {
      (ord.items || []).forEach((it) => {
        const qty = (Number(it.quantity) || 0) + (Number(it.bon) || 0);
        all.push({
          id: `all-ord-${ord.id}-${it.id}`,
          date: ord.orderDate,
          sortMs: parseMs(ord.createdAt || ord.orderDate),
          type: "Sale",
          referenceNumber: ord.orderNumber,
          partyName: ord.customerName || "Walk-in Customer",
          quantityChange: -qty,
          rate: Number(it.rate) || 0,
          amount: Number(it.amount) || 0,
          batch: it.batch,
          product: resolveProd(it.productId, it.productName),
        });
      });
    });

    returns.forEach((ret) => {
      (ret.items || []).forEach((it) => {
        const qty = Number(it.quantity) || 0;
        const isSaleRet = ret.returnType === "Sale Return";
        const delta = isSaleRet ? (it.condition === "Restockable" ? qty : 0) : -qty;
        all.push({
          id: `all-ret-${ret.id}-${it.id}`,
          date: ret.returnDate,
          sortMs: parseMs(ret.createdAt || ret.returnDate),
          type: isSaleRet ? "Sale Return" : "Purchase Return",
          referenceNumber: ret.returnNumber,
          partyName: ret.partyName || "Party",
          quantityChange: delta,
          rate: Number(it.unitRate) || 0,
          amount: Number(it.amount) || 0,
          batch: it.batch,
          notes: it.reason,
          product: resolveProd(it.productId, it.productName),
        });
      });
    });

    stockAdjustments.forEach((adj) => {
      const qty = Number(adj.quantity) || 0;
      all.push({
        id: `all-adj-${adj.id}`,
        date: adj.date,
        sortMs: parseMs(adj.createdAt || adj.date),
        type: "Stock Adjustment",
        referenceNumber: adj.adjustmentNumber,
        partyName: adj.adjustedBy || "Store Manager",
        quantityChange: adj.type === "Increase" ? qty : -qty,
        rate: Number(adj.unitCost) || 0,
        amount: Number(adj.totalValue) || 0,
        batch: adj.batch,
        notes: `${adj.previousStock} -> ${adj.newStock}`,
        product: resolveProd(adj.productId, adj.productName),
      });
    });

    all.sort((a, b) => {
      const dDiff = parseMs(b.date) - parseMs(a.date);
      if (dDiff !== 0) return dDiff;
      return b.sortMs - a.sortMs;
    });

    return all.filter((row) => {
      if (historyTypeFilter !== "all") {
        if (historyTypeFilter === "Return") {
          if (!row.type.includes("Return")) return false;
        } else if (historyTypeFilter === "Adjustment") {
          if (row.type !== "Stock Adjustment") return false;
        } else if (row.type !== historyTypeFilter) {
          return false;
        }
      }
      if (historySearch.trim()) {
        const q = historySearch.toLowerCase().trim();
        return (
          row.product.name.toLowerCase().includes(q) ||
          (row.product.productCode || "").toLowerCase().includes(q) ||
          row.referenceNumber.toLowerCase().includes(q) ||
          (row.partyName || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    historyProductId,
    historyTypeFilter,
    historySearch,
    currentProducts,
    purchases,
    orders,
    returns,
    stockAdjustments,
    activeVer,
  ]);

  const handleStartEdit = (prod: Product) => {
    setEditingId(prod.id);
    setEditName(prod.name);
    setEditCategory(prod.category || "General Supplies");
    setIsEditCategoryCustom(false);
    setEditPrice(prod.price);
    const currentCost = prod.costPrice !== undefined ? prod.costPrice : Math.round(prod.price * 0.78);
    setEditCostPrice(currentCost);
    setEditCode(prod.productCode || "");
  };

  const handleSaveEdit = (prodId: string) => {
    if (!editName.trim()) return;
    updateProductInMaster(prodId, {
      name: editName.trim(),
      category: editCategory.trim() || "General Supplies",
      price: Number(editPrice) || 0,
      costPrice: Number(editCostPrice) >= 0 ? Number(editCostPrice) : undefined,
      productCode: editCode.trim() || undefined,
    });
    setEditingId(null);
  };

  const handleSavePurchaseRate = (productId: string, newCostPrice: number, newSalePrice?: number) => {
    const updates: Partial<Product> = {
      costPrice: newCostPrice,
    };
    if (newSalePrice !== undefined && newSalePrice > 0) {
      updates.price = newSalePrice;
    }
    updateProductInMaster(productId, updates);
  };

  const handleOpenAddProduct = () => {
    setNewName("");
    setNewPrice(0);
    setNewCostPrice(0);
    const cat = "General Supplies";
    setNewCategory(cat);
    setIsNewCategoryCustom(false);
    setNewCode(generateProductCode(cat));
    setShowAddProductModal(true);
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const assignedCode = newCode.trim() || generateProductCode(newCategory);
    const saleNum = Number(newPrice) || 0;
    const costNum = Number(newCostPrice) >= 0 && newCostPrice !== ""
      ? Number(newCostPrice)
      : Math.round(saleNum * 0.78);

    addProductToMaster({
      name: newName.trim(),
      category: newCategory.trim() || "General Supplies",
      price: saleNum,
      costPrice: costNum,
      productCode: assignedCode,
    });

    setNewName("");
    setNewPrice(0);
    setNewCostPrice(0);
    setNewCode("");
    setShowAddProductModal(false);
  };

  const handleExportExcel = async () => {
    const exportData = currentProducts.map((p, idx) => {
      const stock = getItemAvailableStock(p.id, p.name);
      const cost = p.costPrice !== undefined ? p.costPrice : Math.round(p.price * 0.78);
      const unitProfit = p.price - cost;
      const marginPct = p.price > 0 ? ((unitProfit / p.price) * 100).toFixed(1) + "%" : "0%";
      return {
        "#": idx + 1,
        "Product Name": p.name,
        Category: p.category,
        "Product Code": p.productCode || "",
        "Purchase Rate (PKR)": cost,
        "Master Sale Rate (PKR)": p.price,
        "Unit Profit (PKR)": unitProfit,
        "Margin (%)": marginPct,
        "Purchased Qty": stock.totalPurchased,
        "Sold Qty": stock.totalSold,
        "Adjusted (+/-)": stock.netAdjusted,
        "Available Stock": stock.availableStock,
        Status: stock.status,
        "Inventory Cost Value (PKR)": stock.availableStock * cost,
        "Inventory Retail Value (PKR)": stock.availableStock * p.price,
        "Price List Version": p.sourcePriceListVersion,
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Price List");
    const vName = (activeVer?.versionName || "Inventory").replace(/\s+/g, "_");
    const base64 = XLSX.write(wb, { type: "base64", bookType: "xlsx" });
    await downloadBinaryBase64Safely(base64, `${vName}_Inventory_with_Purchase_Rates.xlsx`);
  };

  const handleExportPdfWithMode = async (mode: InventoryPdfPriceMode, inStockOnlyChoice: boolean) => {
    setShowPdfMenu(false);
    try {
      setIsGeneratingPdf(true);
      const stockSummaries = getStockSummaries();
      const targetProducts = activeSection !== "history" && displayedProducts.length > 0 && (searchQuery || selectedCategory !== "all")
        ? displayedProducts
        : currentProducts;

      const doc = generateInventoryPriceListPdf(targetProducts, activeVer, settings, stockSummaries, {
        priceMode: mode,
        inStockOnly: inStockOnlyChoice,
      });

      const pName = (settings?.pharmacyName || "PharmaFlow").replace(/\s+/g, "_");
      const modeSlug =
        mode === "stock_by_name"
          ? "Stock_By_Name"
          : mode === "purchase_only"
          ? "Purchase_Rate"
          : mode === "sale_only"
          ? "Sale_Rate"
          : "Purchase_and_Sale";
      const scopeSlug = inStockOnlyChoice ? "Current_Stock" : "All_Catalog";
      const fileName = `${pName}_${scopeSlug}_${modeSlug}.pdf`;
      const success = await downloadPdfSafely(doc, fileName);
      if (success) {
        const modeLabel =
          mode === "stock_by_name"
            ? "Stock by Name PDF"
            : mode === "purchase_only"
            ? "Purchase Price PDF"
            : mode === "sale_only"
            ? "Sale Price PDF"
            : "Purchase & Sale PDF";
        setPdfNotice(`${modeLabel} downloaded (${inStockOnlyChoice ? "Current Stock" : "All Items"}).`);
        setTimeout(() => setPdfNotice(null), 4000);
      } else {
        setPdfModalInitialMode(mode);
        setPdfModalInitialInStockOnly(inStockOnlyChoice);
        setShowInventoryPdfModal(true);
      }
    } catch (err) {
      console.error("Failed to generate Inventory PDF:", err);
      setPdfModalInitialMode(mode);
      setPdfModalInitialInStockOnly(inStockOnlyChoice);
      setShowInventoryPdfModal(true);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const openPdfPreviewWithOptions = (mode: InventoryPdfPriceMode = "both", inStockOnlyChoice = pdfInStockOnly) => {
    setShowPdfMenu(false);
    setPdfModalInitialMode(mode);
    setPdfModalInitialInStockOnly(inStockOnlyChoice);
    setShowInventoryPdfModal(true);
  };

  const handleExportSelectedHistoryPdf = async () => {
    if (historyProductId === "all") return;
    const prod = currentProducts.find((p) => p.id === historyProductId);
    if (!prod) return;
    const st = getItemAvailableStock(prod.id, prod.name);
    const doc = generateProductHistoryPdf(
      prod,
      historyRows,
      {
        availableStock: st.availableStock,
        totalPurchased: st.totalPurchased,
        totalSold: st.totalSold,
        status: st.status,
      },
      settings
    );
    await downloadPdfSafely(
      doc,
      `${prod.productCode || "Product"}_${prod.name.replace(/[^a-zA-Z0-9]/g, "_")}_History.pdf`
    );
  };

  return (
    <div id="price-list-view" className="max-w-7xl mx-auto space-y-4 pb-24 md:pb-12">
      {/* Top Banner & Version Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight">
              Stock &amp; Master Price List
            </h2>
            <span className="px-2.5 py-0.5 text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 rounded-full">
              {currentProducts.length} Products
            </span>
            <span className="px-2.5 py-0.5 text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full">
              {inventoryStats.inStockCount} In Stock
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Live stock inventory, purchase &amp; sale rates, product movement history, and custom Stock PDF downloads.
          </p>
        </div>

        {/* Version Switcher & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Price List Version Selector */}
          <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-lg border border-slate-200 text-xs">
            <Layers className="w-4 h-4 text-slate-500 ml-1.5 shrink-0" />
            <select
              id="select-price-list-version"
              value={activeVersionId}
              onChange={(e) => setActiveVersionId(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 pr-2 py-1 outline-none cursor-pointer"
            >
              {priceListVersions.map((ver) => (
                <option key={ver.id} value={ver.id}>
                  {ver.versionName} ({ver.itemCount} items) {ver.isCurrent ? "★ Active" : ""}
                </option>
              ))}
            </select>
          </div>

          <button
            id="btn-open-import-modal"
            onClick={() => setShowImportModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white rounded-lg shadow-sm transition-all cursor-pointer"
          >
            <Upload className="w-4 h-4 text-blue-400" />
            <span>Import PDF / Excel</span>
          </button>

          {/* Download PDF Options Trigger Button */}
          <button
            id="btn-export-inventory-pdf"
            type="button"
            onClick={() => setShowPdfMenu(true)}
            disabled={isGeneratingPdf}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg shadow-sm transition-all cursor-pointer"
            title="Choose Stock PDF format (Purchase Rate, Sale Rate, Both, or Stock by Name)"
          >
            <Download className="w-4 h-4" />
            <span>{isGeneratingPdf ? "Generating..." : "Download PDF"}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showPdfMenu ? "rotate-180" : ""}`} />
          </button>

          <button
            id="btn-preview-inventory-pdf"
            onClick={() => openPdfPreviewWithOptions("both", pdfInStockOnly)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-lg shadow-2xs transition-all cursor-pointer"
            title="Preview & Customize Stock PDF in A4"
          >
            <Printer className="w-4 h-4 text-rose-600" />
            <span>Preview PDF</span>
          </button>

          <button
            id="btn-open-add-product"
            onClick={handleOpenAddProduct}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>

          <button
            id="btn-open-adjust-stock"
            onClick={() => {
              setProductToAdjust(null);
              setShowAdjustmentModal(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-sm transition-all cursor-pointer"
            title="Adjust inventory stock (Increase or Decrease)"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Adjust Stock (+/-)</span>
          </button>

          <button
            id="btn-view-all-adjustments"
            onClick={() => setActiveNavTab("stock-adjustments")}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
            title="View complete stock adjustment audit history"
          >
            <span>Audit ({stockAdjustments.length})</span>
          </button>

          <button
            id="btn-reset-seed-catalog"
            onClick={() => {
              setConfirmDeleteModal({
                isOpen: true,
                title: "Reset Master Price List (0 Items)",
                message: "Are you sure you want to clear the master price list to 0 items? All products in this catalog will be removed.",
                confirmButtonText: "Yes, Reset to 0 Items",
                onConfirm: () => {
                  resetToDefaultCatalog();
                  setSelectedProductIds([]);
                  setConfirmDeleteModal(null);
                },
              });
            }}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg transition-colors cursor-pointer"
            title="Reset Master Price List to 0 Items"
          >
            <RefreshCw className="w-3.5 h-3.5 text-red-600" />
            <span className="hidden sm:inline">Reset Catalog</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer"
            title="Export Price List to Excel"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inventory Financial & Valuation Summary Banner */}
      {(() => {
        const hasLiveStock = inventoryStats.totalStockUnits > 0;
        const hasCatalog = inventoryStats.totalProducts > 0;
        const displayCost = hasLiveStock
          ? inventoryStats.totalCostVal
          : hasCatalog
          ? inventoryStats.catalogCostVal
          : 0;
        const displayRetail = hasLiveStock
          ? inventoryStats.totalRetailVal
          : hasCatalog
          ? inventoryStats.catalogRetailVal
          : 0;
        const displayProfit = hasLiveStock
          ? inventoryStats.potentialProfit
          : hasCatalog
          ? inventoryStats.catalogMarginVal
          : 0;
        const displayMargin = hasLiveStock
          ? inventoryStats.avgMarginPct
          : hasCatalog
          ? inventoryStats.catalogMarginPct
          : 0;

        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span>Catalog Items / Stock</span>
                <span className="font-mono text-xs bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                  {inventoryStats.totalProducts} Items
                </span>
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono text-slate-900 mt-1">
                {inventoryStats.totalStockUnits.toLocaleString()}{" "}
                <span className="text-xs font-normal text-slate-500">Units in Stock</span>
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {inventoryStats.inStockCount} in stock &bull; Purchased: {inventoryStats.totalPurchasedUnits.toLocaleString()} &bull; Sold: {inventoryStats.totalSoldUnits.toLocaleString()}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-emerald-200/80 bg-emerald-50/20 shadow-2xs">
              <div className="flex items-center justify-between text-emerald-800 text-[11px] font-semibold">
                <span>Stock Cost (Purchase Value)</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded">
                  {hasLiveStock ? "Cost" : hasCatalog ? "Catalog Cost" : "Cost"}
                </span>
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono text-emerald-800 mt-1">
                Rs. {displayCost.toLocaleString("en-PK")}
              </div>
              <span className="text-[10px] text-emerald-700/80 block mt-0.5">
                {hasLiveStock
                  ? `Capital invested in ${inventoryStats.totalStockUnits.toLocaleString()} stock units`
                  : hasCatalog
                  ? `Unit catalog cost • Purchases: Rs. ${inventoryStats.totalPurchasesValue.toLocaleString("en-PK")}`
                  : "Total capital invested at cost rates"}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-blue-200/80 bg-blue-50/20 shadow-2xs">
              <div className="flex items-center justify-between text-blue-800 text-[11px] font-semibold">
                <span>Stock Retail (Sale Value)</span>
                <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded">
                  {hasLiveStock ? "Retail" : hasCatalog ? "Catalog Retail" : "Retail"}
                </span>
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono text-blue-800 mt-1">
                Rs. {displayRetail.toLocaleString("en-PK")}
              </div>
              <span className="text-[10px] text-blue-700/80 block mt-0.5">
                {hasLiveStock
                  ? "Expected return at master retail prices"
                  : hasCatalog
                  ? `Master retail sum across ${inventoryStats.totalProducts} catalog items`
                  : "Expected return at master retail prices"}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span>Gross Inventory Profit</span>
                <span className="text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded">
                  {displayMargin.toFixed(1)}% Margin
                </span>
              </div>
              <div className="text-lg sm:text-xl font-bold font-mono text-slate-900 mt-1">
                Rs. {displayProfit.toLocaleString("en-PK")}
              </div>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                {hasLiveStock
                  ? "Potential profit in available stock"
                  : hasCatalog
                  ? "Catalog profit margin (Retail - Cost across items)"
                  : "Potential profit in available stock"}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Stock Section Tabs */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-2xs flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          id="tab-stock-all"
          onClick={() => handleSelectSection("all")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
            activeSection === "all"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>All Catalog</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-white/15 border border-current/20">
            {inventoryStats.totalProducts}
          </span>
        </button>

        <button
          type="button"
          id="tab-stock-in-stock"
          onClick={() => handleSelectSection("in-stock")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
            activeSection === "in-stock"
              ? "bg-emerald-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>Current Stock (&gt; 0)</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-white/20 border border-current/20">
            {inventoryStats.inStockCount}
          </span>
        </button>

        <button
          type="button"
          id="tab-stock-low-out"
          onClick={() => handleSelectSection("low-out")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
            activeSection === "low-out"
              ? "bg-amber-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-amber-50 hover:text-amber-800"
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Low / Out of Stock</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-white/20 border border-current/20">
            {inventoryStats.lowOutCount}
          </span>
        </button>

        <button
          type="button"
          id="tab-stock-adjusted"
          onClick={() => handleSelectSection("adjusted")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
            activeSection === "adjusted"
              ? "bg-teal-600 text-white shadow-xs"
              : "text-slate-600 hover:bg-teal-50 hover:text-teal-800"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Adjusted Stock</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-white/20 border border-current/20">
            {inventoryStats.adjustedCount}
          </span>
        </button>

        <button
          type="button"
          id="tab-stock-product-history"
          onClick={() => handleSelectSection("history")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
            activeSection === "history"
              ? "bg-indigo-600 text-white shadow-xs"
              : "text-indigo-700 bg-indigo-50/60 hover:bg-indigo-100"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Product History</span>
        </button>
      </div>

      {/* SECTION: DEDICATED PRODUCT HISTORY LEDGER */}
      {activeSection === "history" ? (
        <div className="space-y-4">
          {/* History Filters */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between text-xs">
            <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search product, doc #, party..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <select
                value={historyProductId}
                onChange={(e) => setHistoryProductId(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-800 outline-none cursor-pointer max-w-xs"
              >
                <option value="all">All Products ({currentProducts.length})</option>
                {currentProducts
                  .slice()
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.productCode || "PRD"})
                    </option>
                  ))}
              </select>

              <select
                value={historyTypeFilter}
                onChange={(e) => setHistoryTypeFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-800 outline-none cursor-pointer"
              >
                <option value="all">All Activity Types</option>
                <option value="Purchase">Purchases (+)</option>
                <option value="Sale">Sales (-)</option>
                <option value="Return">Returns</option>
                <option value="Adjustment">Adjustments</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              {historyProductId !== "all" && (
                <button
                  type="button"
                  onClick={handleExportSelectedHistoryPdf}
                  className="flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Product History PDF</span>
                </button>
              )}
              <span className="text-slate-500 font-medium px-2">
                <strong>{historyRows.length}</strong> movements
              </span>
            </div>
          </div>

          {/* Selected Product Quick Summary Banner */}
          {historyProductId !== "all" && (() => {
            const selProd = currentProducts.find((p) => p.id === historyProductId);
            if (!selProd) return null;
            const st = getItemAvailableStock(selProd.id, selProd.name);
            return (
              <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-slate-900 text-sm">{selProd.name}</div>
                  <div className="text-slate-600 mt-0.5">
                    Code: <strong className="font-mono">{selProd.productCode || "-"}</strong> &bull;
                    Purchased: <strong className="text-emerald-700">+{st.totalPurchased}</strong> &bull;
                    Sold: <strong className="text-blue-700">-{st.totalSold}</strong> &bull;
                    Available: <strong className="text-slate-900">{st.availableStock}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProductForHistory(selProd);
                    setShowHistoryModal(true);
                  }}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold cursor-pointer"
                >
                  Open Full Modal
                </button>
              </div>
            );
          })()}

          {/* History Ledger Content */}
          {historyRows.length === 0 ? (
            <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
              <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">No product movement records found</p>
              <p className="text-xs text-slate-400 mt-1">
                Try clearing the search filter or selecting a different product.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              {/* Mobile Cards */}
              <div className="sm:hidden divide-y divide-slate-100">
                {historyRows.map((row) => {
                  const isPos = row.quantityChange > 0;
                  return (
                    <div
                      key={row.id}
                      onClick={() => {
                        setProductForHistory(row.product);
                        setShowHistoryModal(true);
                      }}
                      className="p-3.5 space-y-1.5 hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-slate-900 truncate">{row.product.name}</span>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">{row.date}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-indigo-700">{row.referenceNumber}</span>
                        <span className={`font-mono font-bold ${isPos ? "text-emerald-700" : "text-rose-600"}`}>
                          {isPos ? `+${row.quantityChange}` : row.quantityChange} units
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{row.type} • {row.partyName}</span>
                        <span className="font-mono font-semibold text-slate-800">
                          Rs. {row.amount.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-800 text-white uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3">Product</th>
                      <th className="py-3 px-3">Type</th>
                      <th className="py-3 px-3">Document #</th>
                      <th className="py-3 px-3">Party</th>
                      <th className="py-3 px-3 text-right">Qty Change</th>
                      {historyProductId !== "all" && (
                        <th className="py-3 px-3 text-right">Stock Bal</th>
                      )}
                      <th className="py-3 px-3 text-right">Rate</th>
                      <th className="py-3 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyRows.map((row) => {
                      const isPos = row.quantityChange > 0;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => {
                            setProductForHistory(row.product);
                            setShowHistoryModal(true);
                          }}
                          className="hover:bg-indigo-50/40 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">{row.date}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {row.product.name}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                row.type === "Purchase"
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : row.type === "Sale"
                                  ? "bg-blue-50 text-blue-800 border border-blue-200"
                                  : row.type.includes("Return")
                                  ? "bg-rose-50 text-rose-800 border border-rose-200"
                                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              }`}
                            >
                              {isPos ? (
                                <ArrowDownLeft className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <ArrowUpRight className="w-3 h-3 text-blue-600" />
                              )}
                              <span>{row.type}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {row.referenceNumber}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{row.partyName}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap">
                            <span className={isPos ? "text-emerald-700" : "text-rose-600"}>
                              {isPos ? `+${row.quantityChange}` : row.quantityChange}
                            </span>
                          </td>
                          {historyProductId !== "all" && (
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                              {row.runningStock !== undefined ? row.runningStock : "-"}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                            Rs. {row.rate.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                            Rs. {row.amount.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Search, Filter & Sort Bar */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
            <div className="w-full md:w-80 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search by product name, code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="w-full md:w-auto flex flex-wrap items-center gap-2 text-xs">
              {/* Category Filter */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer"
                >
                  <option value="all">All Categories ({categories.length})</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Stock Status Filter */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={stockFilter}
                  onChange={(e) => {
                    const val = e.target.value as "all" | "in-stock" | "low-out" | "adjusted";
                    setStockFilter(val);
                    setActiveSection(val);
                  }}
                  className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer"
                >
                  <option value="all">All Stock Status</option>
                  <option value="in-stock">In Stock Only (&gt; 0)</option>
                  <option value="low-out">Low / Out of Stock (&lt; 10)</option>
                  <option value="adjusted">Has Adjustments (+/-)</option>
                </select>
              </div>

              {/* Sort Filter */}
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as any)}
                  className="bg-transparent font-medium text-slate-700 outline-none cursor-pointer"
                >
                  <option value="name-asc">Sort: Name (A-Z)</option>
                  <option value="name-desc">Sort: Name (Z-A)</option>
                  <option value="stock-desc">Sort: Available Stock (High &rarr; Low)</option>
                  <option value="stock-asc">Sort: Available Stock (Low &rarr; High)</option>
                  <option value="price-asc">Sort: Sale Price (Low &rarr; High)</option>
                  <option value="price-desc">Sort: Sale Price (High &rarr; Low)</option>
                  <option value="cost-asc">Sort: Purchase Rate (Low &rarr; High)</option>
                  <option value="cost-desc">Sort: Purchase Rate (High &rarr; Low)</option>
                  <option value="margin-desc">Sort: Margin Profit (High &rarr; Low)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Select All & Bulk Delete Bar */}
          {displayedProducts.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 sm:px-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer select-none">
                <input
                  id="checkbox-select-all-products"
                  type="checkbox"
                  checked={allDisplayedSelected}
                  onChange={toggleSelectAllProducts}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                />
                <span>
                  {allDisplayedSelected
                    ? `All ${displayedProducts.length} Products Selected`
                    : `Select All Products (${displayedProducts.length})`}
                </span>
              </label>

              {selectedProductIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-blue-700">
                    {selectedProductIds.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds([])}
                    className="px-2.5 py-1 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg font-medium cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const count = selectedProductIds.length;
                      setConfirmDeleteModal({
                        isOpen: true,
                        title: "Delete Selected Products",
                        message: `Are you sure you want to delete ${count} selected product${count > 1 ? "s" : ""} from the master catalog?`,
                        confirmButtonText: `Yes, Delete (${count})`,
                        onConfirm: () => {
                          deleteMultipleProducts(selectedProductIds);
                          setSelectedProductIds([]);
                          setConfirmDeleteModal(null);
                        },
                      });
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Selected ({selectedProductIds.length})</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Master Products Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm divide-y divide-slate-100">
                <thead className="bg-slate-50 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-2.5 w-9 text-center">
                      <input
                        type="checkbox"
                        checked={allDisplayedSelected}
                        onChange={toggleSelectAllProducts}
                        title="Select All Products"
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                      />
                    </th>
                    <th className="py-3.5 px-2 w-10 text-center">#</th>
                    <th className="py-3.5 px-4 min-w-[180px]">Product Name</th>
                    <th className="py-3.5 px-3 w-32">Category</th>
                    <th className="py-3.5 px-2.5 w-24 font-mono text-center">Code</th>
                    <th className="py-3.5 px-3 w-32 text-right bg-emerald-50/70 text-emerald-900 border-x border-emerald-100/80">
                      <div className="flex items-center justify-end gap-1">
                        <span>Purchase Rate</span>
                      </div>
                    </th>
                    <th className="py-3.5 px-3 w-28 text-right bg-blue-50/40 text-blue-900 border-r border-blue-100/60">
                      <div className="flex items-center justify-end gap-1">
                        <span>Master Rate</span>
                      </div>
                    </th>
                    <th className="py-3.5 px-2.5 w-24 text-right">Margin / Profit</th>
                    <th className="py-3.5 px-2.5 w-20 text-right">Purchased</th>
                    <th className="py-3.5 px-2 w-16 text-right">Sold</th>
                    <th className="py-3.5 px-2 w-20 text-right">Adjusted</th>
                    <th className="py-3.5 px-2.5 w-20 text-right">Available</th>
                    <th className="py-3.5 px-2.5 w-24 text-center">Status</th>
                    <th className="py-3.5 px-3 w-36 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white font-medium text-slate-800">
                  {displayedProducts.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="py-10 text-center text-slate-400">
                        No products found matching your search.
                      </td>
                    </tr>
                  ) : (
                    displayedProducts.map((prod, index) => {
                      const isEditing = editingId === prod.id;
                      const isSelected = selectedProductIds.includes(prod.id);
                      const stock = getItemAvailableStock(prod.id, prod.name);
                      const costPrice = prod.costPrice !== undefined ? prod.costPrice : Math.round(prod.price * 0.78);
                      const profit = prod.price - costPrice;
                      const marginPct = prod.price > 0 ? (profit / prod.price) * 100 : 0;

                      return (
                        <tr
                          key={prod.id}
                          className={`hover:bg-slate-50 transition-colors ${
                            isEditing ? "bg-blue-50/40" : isSelected ? "bg-blue-50/30" : ""
                          }`}
                        >
                          <td className="py-3 px-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectProduct(prod.id)}
                              className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                            />
                          </td>

                          <td className="py-3 px-2 text-center text-xs font-mono text-slate-400">
                            {index + 1}
                          </td>

                          <td className="py-3 px-4">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="w-full px-2 py-1 border border-blue-500 rounded text-xs sm:text-sm font-semibold"
                              />
                            ) : (
                              <div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProductForHistory(prod);
                                    setShowHistoryModal(true);
                                  }}
                                  className="font-bold text-slate-900 hover:text-blue-600 hover:underline text-left cursor-pointer transition-colors block"
                                  title={`Click to view movement history (Purchases, Sales, Returns) for ${prod.name}`}
                                >
                                  {prod.name}
                                </button>
                                {/* Mobile quick-glance stock & history row */}
                                <div className="md:hidden flex items-center flex-wrap gap-1.5 mt-1 text-[10px] font-mono">
                                  <span
                                    className={`px-1.5 py-0.5 rounded font-bold ${
                                      stock.availableStock > 0
                                        ? "bg-emerald-50 text-emerald-700"
                                        : "bg-rose-50 text-rose-600"
                                    }`}
                                  >
                                    Qty: {stock.availableStock}
                                  </span>
                                  <span className="text-emerald-700 font-semibold">
                                    Cost: {costPrice}
                                  </span>
                                  <span className="text-slate-700 font-semibold">
                                    Sale: {prod.price}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setProductForHistory(prod);
                                      setShowHistoryModal(true);
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold border border-indigo-200"
                                  >
                                    History
                                  </button>
                                </div>
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 text-xs text-slate-600">
                            {isEditing ? (
                              <div className="space-y-1 min-w-[145px]">
                                <select
                                  id="select-edit-product-category"
                                  value={
                                    isEditCategoryCustom
                                      ? "__custom__"
                                      : categoryOptions.includes(editCategory)
                                      ? editCategory
                                      : editCategory
                                      ? editCategory
                                      : "General Supplies"
                                  }
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === "__custom__") {
                                      setIsEditCategoryCustom(true);
                                      setEditCategory("");
                                    } else {
                                      setIsEditCategoryCustom(false);
                                      setEditCategory(val);
                                    }
                                  }}
                                  className="w-full px-2 py-1 border border-blue-400 rounded text-xs bg-white text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                                >
                                  {editCategory &&
                                    !categoryOptions.includes(editCategory) &&
                                    !isEditCategoryCustom && (
                                      <option value={editCategory}>{editCategory}</option>
                                    )}
                                  {categoryOptions.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                  <option value="__custom__">+ Add Custom Category...</option>
                                </select>
                                {isEditCategoryCustom && (
                                  <div className="flex items-center gap-1">
                                    <input
                                      id="input-edit-custom-category"
                                      type="text"
                                      placeholder="New category name"
                                      value={editCategory}
                                      onChange={(e) => setEditCategory(e.target.value)}
                                      className="w-full px-2 py-1 border border-slate-300 rounded text-xs bg-white text-slate-800 focus:outline-none focus:border-blue-500"
                                      autoFocus
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setIsEditCategoryCustom(false);
                                        setEditCategory("General Supplies");
                                      }}
                                      className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                                      title="Back to category list"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded border border-slate-200 text-xs">
                                {prod.category}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-2.5 text-center text-xs">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editCode}
                                onChange={(e) => setEditCode(e.target.value)}
                                className="w-20 px-1 py-1 border border-slate-200 rounded text-xs font-mono text-center"
                              />
                            ) : (
                              <span className="font-mono font-bold text-[11px] px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md">
                                {prod.productCode || `PRD-${String(index + 1).padStart(3, "0")}`}
                              </span>
                            )}
                          </td>

                          {/* Purchase Rate (Cost) */}
                          <td className="py-3 px-3 text-right bg-emerald-50/30 border-x border-emerald-100/60">
                            {isEditing ? (
                              <div className="flex flex-col items-end gap-0.5">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={editCostPrice}
                                  onChange={(e) => setEditCostPrice(e.target.value)}
                                  className="w-24 px-2 py-1 border border-emerald-500 rounded text-right font-mono text-xs font-bold bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                  placeholder="Cost Rate"
                                  title="Edit purchase rate"
                                />
                                <span className="text-[9px] text-emerald-600 font-mono">Cost Rate</span>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5 group">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProductForPurchaseRate(prod);
                                    setShowAdjustPurchaseRateModal(true);
                                  }}
                                  className="font-mono font-bold text-emerald-800 hover:text-emerald-950 hover:underline cursor-pointer transition-colors"
                                  title={`Click to adjust purchase rate for ${prod.name}`}
                                >
                                  Rs. {costPrice.toLocaleString("en-PK", { minimumFractionDigits: 2 })}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProductForPurchaseRate(prod);
                                    setShowAdjustPurchaseRateModal(true);
                                  }}
                                  className="opacity-60 group-hover:opacity-100 p-1 hover:bg-emerald-100 text-emerald-700 rounded transition-all cursor-pointer"
                                  title={`Adjust purchase rate for ${prod.name}`}
                                >
                                  <DollarSign className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>

                          {/* Master Sale Rate */}
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 bg-blue-50/10 border-r border-blue-100/40">
                            {isEditing ? (
                              <div className="flex flex-col items-end gap-0.5">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={editPrice}
                                  onChange={(e) => setEditPrice(e.target.value)}
                                  className="w-24 px-2 py-1 border border-blue-500 rounded text-right font-mono text-xs font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  placeholder="Sale Rate"
                                />
                                <span className="text-[9px] text-blue-600 font-mono">Sale Rate</span>
                              </div>
                            ) : (
                              `Rs. ${prod.price.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`
                            )}
                          </td>

                          {/* Margin / Profit */}
                          <td className="py-3 px-2.5 text-right font-mono">
                            <div className="flex flex-col items-end">
                              <span className={`text-xs font-bold ${profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                                {profit >= 0 ? "+" : ""}Rs. {Math.round(profit).toLocaleString()}
                              </span>
                              <span className="text-[10px] text-slate-400 font-sans">
                                ({marginPct.toFixed(1)}%)
                              </span>
                            </div>
                          </td>

                          <td className="py-3 px-2.5 text-right font-mono font-semibold text-emerald-700">
                            {stock.totalPurchased}
                          </td>

                          <td className="py-3 px-2 text-right font-mono font-semibold text-blue-700">
                            {stock.totalSold}
                          </td>

                          <td className="py-3 px-2 text-right font-mono text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setProductToAdjust(prod);
                                setShowAdjustmentModal(true);
                              }}
                              className="hover:underline cursor-pointer"
                              title={`Increase: +${stock.totalAdjustedIncrease} | Decrease: -${stock.totalAdjustedDecrease} (Click to adjust)`}
                            >
                              {stock.netAdjusted > 0 ? (
                                <span className="font-bold text-emerald-700">+{stock.netAdjusted}</span>
                              ) : stock.netAdjusted < 0 ? (
                                <span className="font-bold text-rose-600">{stock.netAdjusted}</span>
                              ) : stock.totalAdjustedIncrease > 0 || stock.totalAdjustedDecrease > 0 ? (
                                <span className="font-semibold text-slate-600">
                                  +{stock.totalAdjustedIncrease}/-{stock.totalAdjustedDecrease}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </button>
                          </td>

                          <td className="py-3 px-2.5 text-right font-mono font-bold text-slate-900">
                            <span
                              className={
                                stock.availableStock > 0
                                  ? "text-slate-900 font-bold"
                                  : "text-rose-600 font-bold"
                              }
                            >
                              {stock.availableStock}
                            </span>
                          </td>

                          <td className="py-3 px-2.5 text-center">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                stock.status === "In Stock"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : stock.status === "Low Stock"
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : "bg-rose-50 text-rose-700 border border-rose-200"
                              }`}
                            >
                              {stock.status}
                            </span>
                          </td>

                          <td className="py-3 px-3 text-center">
                            {isEditing ? (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  onClick={() => handleSaveEdit(prod.id)}
                                  className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                  title="Save"
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => setEditingId(null)}
                                  className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                                  title="Cancel"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProductForHistory(prod);
                                    setShowHistoryModal(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg cursor-pointer transition-colors shadow-2xs"
                                  title={`View Complete Movement History (Purchases, Sales, Returns) for ${prod.name}`}
                                >
                                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                                  <span>History</span>
                                </button>
                                <button
                                  onClick={() => {
                                    setProductToAdjust(prod);
                                    setShowAdjustmentModal(true);
                                  }}
                                  className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"
                                  title={`Adjust stock for ${prod.name} (+/-)`}
                                >
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setProductForPurchaseRate(prod);
                                    setShowAdjustPurchaseRateModal(true);
                                  }}
                                  className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                                  title={`Adjust Purchase Rate for ${prod.name}`}
                                >
                                  <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                                </button>
                                <button
                                  type="button"
                                  disabled={stock.availableStock <= 0}
                                  onClick={() => {
                                    setConfirmDeleteModal({
                                      isOpen: true,
                                      title: "Clear Available Stock to 0",
                                      message: `Are you sure you want to permanently clear remaining ${stock.availableStock} units of "${prod.name}" to 0? This will record a stock deduction and set available stock to 0.`,
                                      itemDescription: `Product: ${prod.name} | Current Available Stock: ${stock.availableStock} units`,
                                      confirmButtonText: "Yes, Set Stock to 0",
                                      onConfirm: () => {
                                        zeroOutItemStock(prod.id, prod.name, "Manual Stock Clearance to 0");
                                        setConfirmDeleteModal(null);
                                      },
                                    });
                                  }}
                                  className={`p-1 rounded cursor-pointer transition-colors ${
                                    stock.availableStock > 0
                                      ? "text-slate-400 hover:text-amber-600 hover:bg-amber-50"
                                      : "text-slate-200 cursor-not-allowed"
                                  }`}
                                  title={
                                    stock.availableStock > 0
                                      ? `Permanently clear remaining ${stock.availableStock} units to 0`
                                      : "Already 0 units in stock"
                                  }
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleStartEdit(prod)}
                                  className="p-1 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded cursor-pointer"
                                  title="Edit product"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setConfirmDeleteModal({
                                      isOpen: true,
                                      title: "Delete Product from Catalog",
                                      message: `Are you sure you want to delete product "${prod.name}" from the master price list?`,
                                      itemDescription: `Category: ${prod.category} | Master Price: Rs. ${prod.price.toLocaleString()}`,
                                      confirmButtonText: "Yes, Delete Product",
                                      onConfirm: () => {
                                        deleteProductFromMaster(prod.id);
                                        setConfirmDeleteModal(null);
                                      },
                                    });
                                  }}
                                  className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                  title="Delete product"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Add New Product Modal */}
      {showAddProductModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">Add Product to Price List</h3>
              <button
                onClick={() => setShowAddProductModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="space-y-3 text-sm">
              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Gauze Imperial 4x4"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="select-new-product-category"
                  className="block text-[10px] uppercase font-bold text-slate-400 mb-1"
                >
                  Select Category
                </label>
                <div className="space-y-2">
                  <select
                    id="select-new-product-category"
                    value={isNewCategoryCustom ? "__custom__" : newCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "__custom__") {
                        setIsNewCategoryCustom(true);
                        setNewCategory("");
                        return;
                      }
                      setIsNewCategoryCustom(false);
                      setNewCategory(val);
                      if (
                        !newCode ||
                        /^(PRD|GAU|DIA|SYR|DRS|IVS|BND|DSP|DEV)-/i.test(newCode)
                      ) {
                        setNewCode(generateProductCode(val));
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 text-xs font-medium bg-white focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__custom__">+ Add Custom Category...</option>
                  </select>

                  {isNewCategoryCustom && (
                    <div className="flex items-center gap-2">
                      <input
                        id="input-new-custom-category"
                        type="text"
                        placeholder="Type new category name (e.g. Surgical Gloves)"
                        value={newCategory}
                        onChange={(e) => {
                          const cat = e.target.value;
                          setNewCategory(cat);
                          if (
                            !newCode ||
                            /^(PRD|GAU|DIA|SYR|DRS|IVS|BND|DSP|DEV)-/i.test(newCode)
                          ) {
                            setNewCode(generateProductCode(cat));
                          }
                        }}
                        className="w-full px-3 py-2 border border-blue-300 rounded-lg text-slate-800 text-xs focus:outline-none focus:border-blue-500"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewCategoryCustom(false);
                          setNewCategory("General Supplies");
                          if (
                            !newCode ||
                            /^(PRD|GAU|DIA|SYR|DRS|IVS|BND|DSP|DEV)-/i.test(newCode)
                          ) {
                            setNewCode(generateProductCode("General Supplies"));
                          }
                        }}
                        className="px-2.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0"
                      >
                        List
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] uppercase font-bold text-emerald-800">
                      Purchase Rate (PKR) *
                    </label>
                    <span className="text-[9px] text-emerald-700 font-bold">Cost</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="e.g. 150"
                    value={newCostPrice}
                    onChange={(e) => setNewCostPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-emerald-400 bg-emerald-50/20 rounded-lg text-slate-800 font-bold font-mono focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] uppercase font-bold text-blue-800">
                      Master Sale Rate (PKR) *
                    </label>
                    <span className="text-[9px] text-blue-700 font-bold">Sale</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="e.g. 200"
                    value={newPrice}
                    onChange={(e) => {
                      const sp = e.target.value;
                      setNewPrice(sp);
                      if (!newCostPrice || Number(newCostPrice) === 0) {
                        setNewCostPrice(Math.round((Number(sp) || 0) * 0.78));
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 font-bold font-mono focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400">
                    Product Code
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewCode(generateProductCode(newCategory))}
                    className="text-[10px] text-blue-600 font-bold hover:underline flex items-center gap-0.5 cursor-pointer"
                    title="Auto generate next available code"
                  >
                    <Sparkles className="w-2.5 h-2.5 text-blue-500" />
                    Auto Code
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="e.g. GAU-004"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-slate-800 text-xs font-mono font-bold focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Quick live margin preview */}
              {Number(newPrice) > 0 && (
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-500 font-sans text-[11px]">Projected Margin / Profit:</span>
                  <span className={Number(newPrice) >= (Number(newCostPrice) || 0) ? "text-emerald-700 font-bold" : "text-rose-600 font-bold"}>
                    Rs. {(Number(newPrice) - (Number(newCostPrice) || 0)).toFixed(2)} (
                    {Number(newPrice) > 0
                      ? (((Number(newPrice) - (Number(newCostPrice) || 0)) / Number(newPrice)) * 100).toFixed(1)
                      : "0"}% margin)
                  </span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddProductModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-sm cursor-pointer"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Price List Modal */}
      <ImportPriceListModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
      />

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

      {/* Stock Adjustment Modal */}
      <StockAdjustmentModal
        isOpen={showAdjustmentModal}
        onClose={() => {
          setShowAdjustmentModal(false);
          setProductToAdjust(null);
        }}
        preselectedProduct={productToAdjust}
      />

      {/* Product Movement History Modal */}
      <ProductHistoryModal
        product={productForHistory}
        isOpen={showHistoryModal}
        onClose={() => {
          setShowHistoryModal(false);
          setProductForHistory(null);
        }}
        onOpenAdjustStock={(p) => {
          setProductToAdjust(p);
          setShowAdjustmentModal(true);
        }}
      />

      {/* Master Inventory PDF Preview & Print Modal */}
      <InventoryPdfModal
        isOpen={showInventoryPdfModal}
        onClose={() => setShowInventoryPdfModal(false)}
        products={currentProducts}
        version={activeVer}
        settings={settings}
        stockSummaries={getStockSummaries()}
        initialPriceMode={pdfModalInitialMode}
        initialInStockOnly={pdfModalInitialInStockOnly}
      />

      {/* Responsive Stock PDF Format Selector Dialog (Never clips on Mobile/APK/Desktop) */}
      {showPdfMenu && (
        <div
          id="stock-pdf-options-menu"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowPdfMenu(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-scaleUp max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-slate-900 text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center">
                  <Download className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">Stock PDF Download Options</h3>
                  <p className="text-[11px] text-slate-400">
                    Choose stock scope &amp; rate format
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfMenu(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
                aria-label="Close PDF Options"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 space-y-3.5 overflow-y-auto overscroll-contain">
              {/* Stock Scope */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  1. Stock Scope
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPdfInStockOnly(true)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border text-center ${
                      pdfInStockOnly
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Current Stock ({inventoryStats.inStockCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfInStockOnly(false)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border text-center ${
                      !pdfInStockOnly
                        ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    All Catalog ({currentProducts.length})
                  </button>
                </div>
              </div>

              {/* Format Cards */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  2. Select Format (Download or Preview)
                </div>

                {(
                  [
                    {
                      mode: "both" as InventoryPdfPriceMode,
                      title: "Purchase & Sale Price PDF",
                      desc: "Stock Qty + Purchase Rate + Sale Rate",
                      accent: "border-rose-200 bg-rose-50/40 hover:bg-rose-50",
                      badge: "text-rose-700",
                    },
                    {
                      mode: "purchase_only" as InventoryPdfPriceMode,
                      title: "Purchase Price Only PDF",
                      desc: "Stock Qty + Purchase Rate + Cost Value",
                      accent: "border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50",
                      badge: "text-emerald-700",
                    },
                    {
                      mode: "sale_only" as InventoryPdfPriceMode,
                      title: "Sale Price Only PDF",
                      desc: "Stock Qty + Sale Rate + Retail Value",
                      accent: "border-blue-200 bg-blue-50/40 hover:bg-blue-50",
                      badge: "text-blue-700",
                    },
                    {
                      mode: "stock_by_name" as InventoryPdfPriceMode,
                      title: "Stock by Name Only PDF",
                      desc: "Product Name, Category & Stock Qty (No Prices)",
                      accent: "border-slate-200 bg-slate-50/70 hover:bg-slate-100",
                      badge: "text-slate-700",
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.mode}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${item.accent}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleExportPdfWithMode(item.mode, pdfInStockOnly)}
                      className="flex-1 text-left cursor-pointer min-w-0"
                    >
                      <div className={`text-xs font-bold ${item.badge}`}>{item.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{item.desc}</div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openPdfPreviewWithOptions(item.mode, pdfInStockOnly)}
                        className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title={`Preview ${item.title}`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportPdfWithMode(item.mode, pdfInStockOnly)}
                        className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title={`Download ${item.title}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openPdfPreviewWithOptions("both", pdfInStockOnly)}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Open Full A4 Preview &amp; Print</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Download Confirmation Toast */}
      {pdfNotice && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto z-50 md:max-w-sm bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{pdfNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setPdfNotice(null)}
            className="text-emerald-100 hover:text-white cursor-pointer font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Dedicated Purchase Rate Adjustment Modal */}
      <AdjustPurchaseRateModal
        isOpen={showAdjustPurchaseRateModal}
        onClose={() => {
          setShowAdjustPurchaseRateModal(false);
          setProductForPurchaseRate(null);
        }}
        product={productForPurchaseRate}
        availableStock={
          productForPurchaseRate
            ? getItemAvailableStock(productForPurchaseRate.id, productForPurchaseRate.name).availableStock
            : 0
        }
        onSave={handleSavePurchaseRate}
      />
    </div>
  );
};
