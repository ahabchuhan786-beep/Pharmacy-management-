import React, { useState, useEffect } from "react";
import { useApp } from "../context/AppContext";
import {
  LayoutDashboard,
  PlusCircle,
  ClipboardList,
  History,
  FileText,
  Settings,
  ShoppingBag,
  BarChart3,
  RotateCcw,
  Users,
  Receipt,
  Coins,
  FileSpreadsheet,
  SlidersHorizontal,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  HandCoins,
  Building2,
  ChevronDown,
  Check,
  Plus,
  Cloud,
  CloudOff,
  RefreshCw,
  LogOut,
  AlertCircle,
} from "lucide-react";
import { UniversalDocumentSearchModal } from "./UniversalDocumentSearchModal";

interface NavigationProps {
  children?: React.ReactNode;
}

export const Navigation: React.FC<NavigationProps> = ({ children }) => {
  const {
    activeNavTab,
    setActiveNavTab,
    settings,
    draftOrder,
    currentProducts,
    priceListVersions,
    activeVersionId,
    purchases,
    returns,
    customers,
    expenses,
    investors,
    quotations,
    stockAdjustments,
    recoveries,
    accounts,
    activeAccountId,
    activeAccount,
    switchAccount,
    authUser,
    authReady,
    cloudSyncStatus,
    signInWithGoogle,
    signOutGoogle,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [docSearchOpen, setDocSearchOpen] = useState(false);
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);
  const [mobileAccountDropdownOpen, setMobileAccountDropdownOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Global Ctrl+K / Cmd+K listener to open universal document search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDocSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      const saved = localStorage.getItem("ak_pharmacy_desktop_sidebar_open");
      return saved !== null ? saved === "true" : true;
    } catch {
      return true;
    }
  });

  const toggleDesktopSidebar = () => {
    setDesktopSidebarOpen((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("ak_pharmacy_desktop_sidebar_open", String(next));
        } catch {
          // ignore storage quota/security errors
        }
      }
      return next;
    });
  };

  const activeVer = priceListVersions.find((v) => v.id === activeVersionId);

  // Grouped Navigation Structure
  const navSections = [
    {
      group: "Core Sales",
      items: [
        { id: "new-order", label: "New Sale Order", icon: PlusCircle, badge: draftOrder.items.length || undefined, badgeColor: "bg-blue-600 text-white" },
        { id: "quotations", label: "Quotations", icon: FileSpreadsheet, badge: quotations.length || undefined, badgeColor: "bg-indigo-600 text-white" },
        { id: "orders-history", label: "Sales History", icon: History },
      ],
    },
    {
      group: "Inventory & Stock",
      items: [
        { id: "price-list", label: "Price List & Catalog", icon: ClipboardList, badge: currentProducts.length, badgeColor: "bg-slate-700 text-slate-300" },
        { id: "stock-adjustments", label: "Stock Adjustments", icon: SlidersHorizontal, badge: stockAdjustments.length || undefined, badgeColor: "bg-emerald-600 text-white" },
        { id: "purchases", label: "Stock Purchases", icon: ShoppingBag, badge: purchases.length || undefined, badgeColor: "bg-amber-600 text-white" },
        { id: "returns", label: "Returns", icon: RotateCcw, badge: returns.length || undefined, badgeColor: "bg-rose-600 text-white" },
      ],
    },
    {
      group: "Directory & Finance",
      items: [
        { id: "customers", label: "Customers Directory", icon: Users, badge: customers.length || undefined },
        { id: "daily-recovery", label: "Daily Recovery", icon: HandCoins, badge: recoveries.length || undefined, badgeColor: "bg-emerald-600 text-white" },
        { id: "expenses", label: "Daily Expenses", icon: Receipt, badge: expenses.length || undefined },
        { id: "investor-profit", label: "Investor Profit Sharing", icon: Coins, badge: investors.filter((i) => i.isActive).length || undefined },
        { id: "reports", label: "Reports & Analytics", icon: BarChart3 },
      ],
    },
    {
      group: "System & Config",
      items: [
        { id: "dashboard", label: "Dashboard Overview", icon: LayoutDashboard },
        { id: "accounts", label: "Accounts & Branches", icon: Building2, badge: accounts.length, badgeColor: "bg-blue-600 text-white" },
        { id: "pdf-templates", label: "PDF Templates", icon: FileText },
        { id: "settings", label: "System Settings", icon: Settings },
      ],
    },
  ];

  // Mobile Bottom Navigation Primary Items
  const mobileBottomItems = [
    { id: "new-order", label: "Sale", icon: PlusCircle, badge: draftOrder.items.length || undefined },
    { id: "quotations", label: "Quotes", icon: FileSpreadsheet, badge: quotations.length || undefined },
    { id: "price-list", label: "Stock", icon: ClipboardList },
    { id: "stock-adjustments", label: "Adjust", icon: SlidersHorizontal, badge: stockAdjustments.length || undefined },
    { id: "more", label: "Menu", icon: Menu },
  ];

  const handleNavClick = (tabId: string) => {
    setActiveNavTab(tabId);
    setMobileMenuOpen(false);
  };

  const handleQuickGoogleSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await signInWithGoogle();
    } finally {
      setAuthBusy(false);
    }
  };

  const renderGoogleLogo = (sizeClass = "w-4 h-4") => (
    <svg className={`${sizeClass} shrink-0`} viewBox="0 0 24 24" aria-hidden="true">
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
  );

  // Header Title mapping
  const getHeaderTitle = () => {
    switch (activeNavTab) {
      case "new-order":
        return "Create Sales Order & Invoice";
      case "quotations":
        return "Price Quotations & Estimates";
      case "stock-adjustments":
        return "Stock Adjustments & Recounts";
      case "customers":
        return "Customer Directory & Profiles";
      case "daily-recovery":
        return "Daily Recovery & Receiving Receipts";
      case "purchases":
        return "Stock Purchases & Supplier Bills";
      case "expenses":
        return "Daily Expenses & Ledgers";
      case "investor-profit":
        return "Monthly Profit & Investor Dividends";
      case "reports":
        return "Sales, Stock & Financial Reports";
      case "returns":
        return "Sales & Purchase Returns";
      case "dashboard":
        return "Pharmacy Management Dashboard";
      case "price-list":
        return "Master Inventory & Price List";
      case "orders-history":
        return "Sales Orders & Invoices History";
      case "pdf-templates":
        return "Invoice & PDF Templates";
      case "accounts":
        return "Accounts & Multi-Distribution Workspaces";
      case "settings":
        return "Pharmacy & System Settings";
      default:
        return "Pharmacy Management System";
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-100 text-slate-900 font-sans">
      {/* 1. Desktop Sidebar (collapsible with smooth transition) */}
      <aside
        id="desktop-sidebar"
        className={`hidden md:flex flex-col bg-[#1e293b] text-white shrink-0 h-full select-none border-r border-slate-800 shadow-xl z-20 transition-all duration-300 ease-in-out ${
          desktopSidebarOpen
            ? "w-64 opacity-100"
            : "w-0 border-r-0 opacity-0 overflow-hidden pointer-events-none"
        }`}
      >
        {/* Brand Header */}
        <div className="p-4 sm:p-5 flex items-center justify-between border-b border-slate-700/80 bg-slate-900/40">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center overflow-hidden shrink-0 ${
                settings.logoUrl ? "bg-white p-1 shadow-sm" : "bg-transparent p-0"
              }`}
            >
              <img
                src={settings.logoUrl || "/logo.png"}
                alt="PharmaFlow Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <span className="font-bold tracking-tight text-base sm:text-lg text-white block truncate leading-tight">
                PharmaFlow
              </span>
              <span className="text-[10px] text-slate-400 font-medium block truncate">
                {settings.pharmacyName && settings.pharmacyName !== "PharmaFlow"
                  ? settings.pharmacyName
                  : settings.address
                    ? settings.address.split(",")[0]
                    : "Pharmacy Management"}
              </span>
            </div>
          </div>

          {/* Desktop Close Sidebar Button */}
          <button
            type="button"
            onClick={toggleDesktopSidebar}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0 ml-2"
            title="Close Sidebar"
            aria-label="Close Desktop Sidebar"
          >
            <PanelLeftClose className="w-5 h-5" />
          </button>
        </div>

        {/* Active Account / Distribution Switcher */}
        <div className="px-3 py-2.5 border-b border-slate-700/80 bg-slate-900/25 relative shrink-0">
          <button
            type="button"
            id="btn-desktop-account-switcher"
            onClick={() => setAccountDropdownOpen((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
              <div className="min-w-0">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold block leading-none mb-0.5">
                  Active Workspace
                </span>
                <span className="text-xs font-bold text-white truncate block">
                  {activeAccount.name}
                </span>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                accountDropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {accountDropdownOpen && (
            <div className="mt-1.5 bg-slate-900 border border-slate-700 rounded-xl shadow-xl overflow-hidden z-30">
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-800">
                {accounts.map((acc) => {
                  const isCurrent = acc.id === activeAccountId;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        switchAccount(acc.id);
                        setAccountDropdownOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                        isCurrent
                          ? "bg-blue-600/20 text-white font-semibold"
                          : "text-slate-300 hover:bg-slate-800 hover:text-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate">{acc.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {acc.businessType}
                          {acc.city ? ` · ${acc.city}` : ""}
                        </div>
                      </div>
                      {isCurrent && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setAccountDropdownOpen(false);
                  handleNavClick("accounts");
                }}
                className="w-full px-3 py-2 bg-slate-800/90 hover:bg-slate-800 border-t border-slate-700 text-[11px] font-semibold text-blue-300 hover:text-blue-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Manage / Add Accounts</span>
              </button>
            </div>
          )}
        </div>

        {/* Navigation Links (Scrollable with categorized groups) */}
        <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
          {navSections.map((section) => (
            <div key={section.group} className="space-y-1">
              <div className="px-3 py-1 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <span>{section.group}</span>
              </div>

              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeNavTab === item.id;
                return (
                  <button
                    key={item.id}
                    id={`nav-link-${item.id}`}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs sm:text-sm transition-all cursor-pointer ${
                      isActive
                        ? "bg-blue-600 text-white font-bold shadow-md shadow-blue-900/30"
                        : "text-slate-300 hover:bg-slate-800/80 hover:text-white font-medium"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`} />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`text-[10px] px-2 py-0.2 rounded-full font-mono font-bold ${
                          isActive
                            ? "bg-white text-blue-700"
                            : item.badgeColor || "bg-slate-800 text-slate-300 border border-slate-700"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer: Google Cloud Account & Info */}
        <div className="p-3 border-t border-slate-700/80 text-xs bg-slate-900/60 shrink-0 space-y-2.5">
          {authUser ? (
            <div className="p-2 rounded-xl bg-slate-800/90 border border-slate-700/80 space-y-2">
              <div className="flex items-center gap-2 min-w-0">
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-slate-600 shrink-0"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {(authUser.displayName || authUser.email || "U").charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-white truncate">
                    {authUser.displayName}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate" title={authUser.email}>
                    {authUser.email}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-700/60">
                <button
                  type="button"
                  onClick={() => handleNavClick("settings")}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  {cloudSyncStatus === "syncing" ? (
                    <>
                      <RefreshCw className="w-3 h-3 text-blue-400 animate-spin" />
                      <span>Syncing...</span>
                    </>
                  ) : cloudSyncStatus === "offline" ? (
                    <>
                      <CloudOff className="w-3 h-3 text-amber-400" />
                      <span>Offline</span>
                    </>
                  ) : cloudSyncStatus === "error" ? (
                    <>
                      <AlertCircle className="w-3 h-3 text-rose-400" />
                      <span>Sync Error</span>
                    </>
                  ) : (
                    <>
                      <Cloud className="w-3 h-3 text-emerald-400" />
                      <span>Cloud Synced</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void signOutGoogle();
                  }}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-700/70 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="w-2.5 h-2.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              id="btn-sidebar-google-signin"
              disabled={!authReady || authBusy}
              onClick={handleQuickGoogleSignIn}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 font-bold text-[11px] shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {renderGoogleLogo("w-3.5 h-3.5")}
              <span>{authBusy ? "Signing in..." : "Sign in with Google"}</span>
            </button>
          )}

          <div className="space-y-1">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-400">Salesman:</span>
              <span className="text-slate-200 font-semibold">{settings.defaultSalesman}</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-400">Lic. No:</span>
              <span className="text-slate-300 font-mono text-[10px] truncate max-w-[120px]" title={settings.licenseNo}>
                {settings.licenseNo || "Direct"}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* 2. Mobile Slide-Over Drawer with Animated Backdrop */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Drawer Container */}
          <aside className="relative flex flex-col w-4/5 max-w-xs bg-[#1e293b] text-white h-full shadow-2xl z-10 animate-in slide-in-from-left duration-200">
            {/* Drawer Header */}
            <div className="p-4 border-b border-slate-700/80 flex items-center justify-between bg-slate-900/40 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center overflow-hidden shrink-0 ${
                    settings.logoUrl ? "bg-white p-1 shadow-xs" : "bg-transparent p-0"
                  }`}
                >
                  <img
                    src={settings.logoUrl || "/logo.png"}
                    alt="PharmaFlow Logo"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-white truncate">PharmaFlow</h3>
                  <span className="text-[10px] text-slate-400 font-medium block truncate">
                    {settings.pharmacyName && settings.pharmacyName !== "PharmaFlow"
                      ? settings.pharmacyName
                      : "All System Modules"}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile Active Account / Distribution Switcher */}
            <div className="px-3 py-2.5 border-b border-slate-700/80 bg-slate-900/25 shrink-0">
              <button
                type="button"
                id="btn-mobile-account-switcher"
                onClick={() => setMobileAccountDropdownOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="w-4 h-4 text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold block leading-none mb-0.5">
                      Active Workspace
                    </span>
                    <span className="text-xs font-bold text-white truncate block">
                      {activeAccount.name}
                    </span>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                    mobileAccountDropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {mobileAccountDropdownOpen && (
                <div className="mt-1.5 bg-slate-900 border border-slate-700 rounded-xl shadow-xl overflow-hidden">
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-800">
                    {accounts.map((acc) => {
                      const isCurrent = acc.id === activeAccountId;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => {
                            switchAccount(acc.id);
                            setMobileAccountDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                            isCurrent
                              ? "bg-blue-600/20 text-white font-semibold"
                              : "text-slate-300 hover:bg-slate-800 hover:text-white"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate">{acc.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {acc.businessType}
                              {acc.city ? ` · ${acc.city}` : ""}
                            </div>
                          </div>
                          {isCurrent && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileAccountDropdownOpen(false);
                      handleNavClick("accounts");
                    }}
                    className="w-full px-3 py-2 bg-slate-800/90 hover:bg-slate-800 border-t border-slate-700 text-[11px] font-semibold text-blue-300 hover:text-blue-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>Manage / Add Accounts</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Actions inside Drawer */}
            {draftOrder.items.length > 0 && (
              <div className="p-3 bg-slate-800/40 border-b border-slate-700/60 flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    handleNavClick("new-order");
                  }}
                  className="w-full py-1.5 px-2.5 bg-blue-600 text-white rounded-lg text-xs font-bold"
                >
                  Open Current Draft ({draftOrder.items.length})
                </button>
              </div>
            )}

            {/* Nav links */}
            <nav className="flex-1 p-3 space-y-3.5 overflow-y-auto">
              {navSections.map((section) => (
                <div key={section.group} className="space-y-1">
                  <div className="px-2 py-0.5 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    <span>{section.group}</span>
                  </div>

                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeNavTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNavClick(item.id)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                          isActive
                            ? "bg-blue-600 text-white font-bold shadow-sm"
                            : "text-slate-300 hover:bg-slate-800 hover:text-white"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-slate-400"}`} />
                          <span>{item.label}</span>
                        </div>

                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className={`text-[10px] px-2 py-0.2 rounded-full font-mono font-bold ${
                              isActive
                                ? "bg-white text-blue-700"
                                : item.badgeColor || "bg-slate-800 text-slate-300"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            {/* Drawer Footer */}
            <div className="p-3 border-t border-slate-700/80 text-[11px] text-slate-400 bg-slate-900/60 shrink-0 space-y-2">
              {authUser ? (
                <div className="flex items-center justify-between gap-2 bg-slate-800/90 px-2.5 py-2 rounded-xl border border-slate-700/80">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{authUser.displayName}</div>
                    <div className="text-[10px] text-slate-400 truncate">{authUser.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void signOutGoogle();
                    }}
                    className="px-2 py-1 rounded bg-slate-700 text-white text-[10px] font-semibold cursor-pointer shrink-0"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!authReady || authBusy}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleQuickGoogleSignIn();
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white text-slate-900 font-bold text-xs cursor-pointer disabled:opacity-60"
                >
                  {renderGoogleLogo("w-3.5 h-3.5")}
                  <span>Sign in with Google</span>
                </button>
              )}
              <div className="flex items-center justify-between">
                <span>Salesman: <strong>{settings.defaultSalesman}</strong></span>
                <span className="px-1.5 py-0.5 bg-slate-800 rounded font-mono text-[10px]">{activeVer?.versionName || "v3.2"}</span>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* 3. Main Content Area */}
      <div className="flex flex-col flex-1 min-w-0 h-full overflow-hidden">
        {/* Top Header Bar */}
        <header
          id="app-top-header"
          className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 flex items-center justify-between px-3.5 sm:px-6 md:px-8 shrink-0 text-slate-800 shadow-xs"
        >
          {/* Left section: Hamburger on mobile + Desktop Sidebar Toggle + Title */}
          <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
            {/* Mobile Hamburger Button */}
            <button
              id="btn-mobile-hamburger"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              title="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Desktop Sidebar Toggle Button */}
            <button
              type="button"
              id="btn-toggle-desktop-sidebar"
              onClick={toggleDesktopSidebar}
              className="hidden md:flex items-center gap-1.5 p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all cursor-pointer border border-slate-200/80 shadow-2xs"
              title={desktopSidebarOpen ? "Close Sidebar" : "Open Sidebar"}
              aria-label="Toggle Desktop Sidebar"
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose className="w-5 h-5 text-slate-600" />
              ) : (
                <div className="flex items-center gap-1.5 px-2 py-0.5 bg-blue-600 text-white rounded-lg text-xs font-bold shadow-xs">
                  <PanelLeftOpen className="w-4 h-4 text-white" />
                  <span>Open Menu</span>
                </div>
              )}
            </button>

            {/* Mobile Pharmacy Brand (visible when space is tight) */}
            <div className="md:hidden flex items-center gap-2 min-w-0">
              <span className="font-bold tracking-tight text-sm sm:text-base text-slate-900 truncate">
                {getHeaderTitle().split("(")[0]}
              </span>
            </div>

            {/* Desktop Breadcrumb & Title */}
            <div className="hidden md:flex items-center gap-2.5">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                {getHeaderTitle()}
              </h1>
              <span className="px-2 py-0.5 text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 rounded-md shrink-0">
                {activeVer?.versionName || "v3.2"}
              </span>
            </div>
          </div>

          {/* Right section: Search, Draft pill, User Avatar */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Universal Document Search Button */}
            <button
              id="btn-universal-doc-search"
              onClick={() => setDocSearchOpen(true)}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 rounded-xl transition-all cursor-pointer shadow-2xs group"
              title="Search Purchase, Sale, Quotation, Return by Document # or Party (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-slate-500 group-hover:text-blue-600" />
              <span className="hidden sm:inline">Search Doc #</span>
              <kbd className="hidden md:inline px-1 py-0.2 text-[9px] font-mono bg-white text-slate-500 border border-slate-300 rounded shadow-2xs">
                ⌘K
              </kbd>
            </button>

            {/* Active Order Number */}
            <span className="text-xs font-mono text-slate-500 hidden xl:inline-block">
              Order #{draftOrder.orderNumber}
            </span>

            {/* Quick Draft Button */}
            {draftOrder.items.length > 0 && activeNavTab !== "new-order" && (
              <button
                id="btn-go-to-draft"
                onClick={() => setActiveNavTab("new-order")}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-all shadow-xs cursor-pointer"
              >
                <span>Draft:</span>
                <span className="bg-white/20 px-1.5 py-0.2 rounded font-mono font-bold">
                  {draftOrder.items.length}
                </span>
              </button>
            )}

            {/* Quick Link to Adjust Stock */}
            {activeNavTab !== "stock-adjustments" && (
              <button
                onClick={() => setActiveNavTab("stock-adjustments")}
                className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl transition-colors cursor-pointer"
                title="Stock Adjustments"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" />
                <span>Adjustments ({stockAdjustments.length})</span>
              </button>
            )}

            {/* Google Account & Cloud Sync Header Button */}
            {authUser ? (
              <button
                type="button"
                id="btn-header-google-account"
                onClick={() => handleNavClick("settings")}
                className="flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 text-xs font-semibold bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-xl transition-colors cursor-pointer shadow-2xs"
                title={`${authUser.email} — Open Cloud Backup & Account Settings`}
              >
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {(authUser.displayName || authUser.email || "U").charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {authUser.displayName.split(" ")[0]}
                </span>
                {cloudSyncStatus === "syncing" ? (
                  <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                ) : cloudSyncStatus === "offline" ? (
                  <CloudOff className="w-3.5 h-3.5 text-amber-600" />
                ) : cloudSyncStatus === "error" ? (
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                )}
              </button>
            ) : (
              <button
                type="button"
                id="btn-header-google-account"
                disabled={!authReady || authBusy}
                onClick={handleQuickGoogleSignIn}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl transition-colors cursor-pointer shadow-2xs disabled:opacity-60"
                title="Sign in with Google for Cloud Backup & Cross-Device Restore"
              >
                {renderGoogleLogo("w-3.5 h-3.5")}
                <span className="hidden sm:inline">{authBusy ? "Signing in..." : "Sign in"}</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Page Body */}
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>

        {/* 4. Mobile Bottom Navigation Bar (Clean 5-button bottom bar with adequate touch targets) */}
        <nav
          id="mobile-bottom-nav"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 flex items-center justify-around py-1.5 px-2 text-slate-500 shadow-xl safe-area-bottom"
        >
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const isMenuBtn = item.id === "more";
            const isActive = isMenuBtn ? mobileMenuOpen : activeNavTab === item.id;
            return (
              <button
                key={item.id}
                id={`mobile-nav-${item.id}`}
                onClick={() => {
                  if (isMenuBtn) {
                    setMobileMenuOpen(!mobileMenuOpen);
                  } else {
                    handleNavClick(item.id);
                  }
                }}
                className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl text-[10px] font-bold transition-all cursor-pointer relative ${
                  isActive
                    ? "text-blue-600"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 mb-0.5 ${isActive ? "text-blue-600 scale-110" : "text-slate-500"}`} />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1 -right-2 bg-blue-600 text-white text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full leading-tight shadow-xs">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-[64px]">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Universal Document Search Modal (Purchase, Sale, Quotation, Return) */}
      <UniversalDocumentSearchModal
        isOpen={docSearchOpen}
        onClose={() => setDocSearchOpen(false)}
      />
    </div>
  );
};
