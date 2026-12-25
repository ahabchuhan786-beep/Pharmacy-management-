import React, { useState, useEffect } from "react";
import { useApp } from "../context/AppContext";
import {
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Cloud,
  LogOut,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  KeyRound,
} from "lucide-react";

export const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    authUser,
    authReady,
    orders,
    purchases,
    customers,
    currentProducts,
    cloudSyncError,
    signInWithGoogle,
    getInstalledAppSignature,
    signOutGoogle,
  } = useApp();

  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [shaInfo, setShaInfo] = useState<{
    isNative: boolean;
    packageName: string;
    sha1?: string;
    sha256?: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getInstalledAppSignature().then((info) => {
      if (!active) return;
      if (info.isNative || info.sha1 || info.sha256) {
        setShaInfo({
          isNative: info.isNative,
          packageName: info.packageName,
          sha1: info.sha1 || undefined,
          sha256: info.sha256 || undefined,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [authReady]);

  if (!authReady) {
    return (
      <div
        id="auth-loading-screen"
        className="min-h-screen w-screen bg-slate-100 flex items-center justify-center p-4"
      >
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-8 max-w-sm w-full text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-50 border border-slate-200 p-2 flex items-center justify-center">
            <img src="/logo.png" alt="PharmaFlow" className="w-full h-full object-contain" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">PharmaFlow</h1>
            <p className="text-xs text-slate-500">Checking your account and cloud sync...</p>
          </div>
          <div className="flex justify-center">
            <RefreshCw className="w-5 h-5 text-blue-600 animate-spin" />
          </div>
        </div>
      </div>
    );
  }

  // Signed in with real verified Google account -> allow full app access
  if (authUser && authUser.emailVerified) {
    return <>{children}</>;
  }

  // Signed in with unverified session -> prompt user to sign in with a verified Google account
  if (authUser && !authUser.emailVerified) {
    return (
      <div
        id="auth-unverified-google-screen"
        className="min-h-screen w-screen bg-slate-100 flex items-center justify-center p-4"
      >
        <div className="bg-white border border-slate-200 rounded-2xl shadow-lg p-6 sm:p-8 max-w-md w-full space-y-5 text-center">
          <div className="w-12 h-12 mx-auto rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Google Sign-In Required
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              This session ({authUser.email || "current account"}) is not verified. Please sign out and continue with a verified Google account.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOutGoogle()}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign In with Google</span>
          </button>
        </div>
      </div>
    );
  }

  const hasLocalData =
    orders.length > 0 ||
    purchases.length > 0 ||
    customers.length > 0 ||
    currentProducts.length > 0;

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Clipboard unavailable in restricted WebView
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSigningIn(true);
    const res = await signInWithGoogle();
    setSigningIn(false);
    if (!res.success && res.error) {
      setErrorMsg(res.error);
      if (res.sha1 || res.sha256 || res.packageName) {
        setShaInfo((prev) => ({
          isNative: prev?.isNative ?? true,
          packageName: res.packageName || prev?.packageName || "Com.pharmaflow.app",
          sha1: res.sha1 || prev?.sha1,
          sha256: res.sha256 || prev?.sha256,
        }));
      }
      if (
        res.code === "DEVELOPER_ERROR" ||
        res.code === "MISSING_ID_TOKEN" ||
        res.code === "SIGN_IN_FAILED" ||
        res.error.includes("SHA-1")
      ) {
        setShowDiagnostics(true);
      }
    }
  };

  const combinedError = errorMsg || cloudSyncError;
  const needsConsoleProviderEnable = Boolean(
    combinedError && combinedError.includes("Authentication > Sign-in method")
  );
  const needsAuthorizedDomain = Boolean(
    combinedError && combinedError.includes("Authorized domains")
  );
  const hasCaseCapitalC = Boolean(
    shaInfo?.packageName && shaInfo.packageName !== shaInfo.packageName.toLowerCase()
  );
  const displayPackage = shaInfo?.packageName || "Com.pharmaflow.app";

  return (
    <div
      id="auth-gate-screen"
      className="min-h-screen w-screen bg-slate-100 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden my-4">
        {/* Top Brand Banner */}
        <div className="bg-[#1e293b] text-white p-5 sm:p-6 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm">
            <img src="/logo.png" alt="PharmaFlow" className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight">PharmaFlow</h1>
            <p className="text-xs text-slate-300">
              Sign in with Google to access billing &amp; cloud backup
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Existing local records safety banner */}
          {hasLocalData && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-800 flex items-start gap-2 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Your local data ({orders.length} invoices, {currentProducts.length} catalog items,{" "}
                {customers.length} customers) is safely saved and will link to your Google account without being deleted.
              </span>
            </div>
          )}

          {combinedError && (
            <div
              id="auth-error-banner"
              className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-semibold space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-words min-w-0">{combinedError}</span>
              </div>

              {needsConsoleProviderEnable && (
                <p className="text-[11px] font-normal text-red-800 bg-white/70 p-2 rounded-lg border border-red-200">
                  Enable Google in Firebase Console &rarr; Authentication &rarr; Sign-in method.
                </p>
              )}

              {needsAuthorizedDomain && typeof window !== "undefined" && (
                <p className="text-[11px] font-normal text-red-800 bg-white/70 p-2 rounded-lg border border-red-200">
                  Add <code className="font-mono font-bold">{window.location.hostname}</code> in Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains.
                </p>
              )}
            </div>
          )}

          {/* Google Sign-In Only */}
          <div className="space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed">
              Use your Gmail / Google account to sign in securely. Your invoices, stock, customers, recoveries, and settings sync automatically once Google Sign-In completes.
            </p>

            <button
              type="button"
              id="btn-auth-google"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="w-full py-3 px-4 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 shadow-xs flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
              <span>{signingIn ? "Connecting to Google..." : "Continue with Google"}</span>
            </button>
          </div>

          {/* Native APK SHA-1 Diagnostic Panel (only displays real runtime certificate info) */}
          {shaInfo?.isNative && (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
              <button
                type="button"
                id="btn-toggle-sha-diagnostics"
                onClick={() => setShowDiagnostics((prev) => !prev)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-left text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>APK Signing Certificate &amp; SHA-1 Setup</span>
                </span>
                {showDiagnostics ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>

              {showDiagnostics && (
                <div
                  id="sha-diagnostics-panel"
                  className="px-3.5 pb-3.5 pt-2 border-t border-slate-200 bg-white space-y-2.5 text-[11px] text-slate-700"
                >
                  <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 leading-snug">
                    <strong>Manual registration required:</strong> This app cannot register SHA-1 automatically. You must add this APK&apos;s signing certificate in Firebase Console before Google Sign-In can succeed.
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 font-semibold">Installed Package Name:</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy("pkg", displayPackage)}
                      className="inline-flex items-center gap-1 font-mono font-bold text-slate-900 hover:text-blue-700 cursor-pointer"
                    >
                      <span>{displayPackage}</span>
                      {copiedKey === "pkg" ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3 text-slate-400" />
                      )}
                    </button>
                  </div>

                  {hasCaseCapitalC && (
                    <p className="text-[10px] text-amber-800 bg-amber-50/70 border border-amber-200 rounded-md px-2 py-1.5 leading-snug">
                      Case-sensitive notice: Your uploaded <code className="font-mono">google-services.json</code> uses capital <strong>C</strong> (<code className="font-mono font-bold">{displayPackage}</code>). Register the fingerprints on the exact matching app name in Firebase Console.
                    </p>
                  )}

                  {shaInfo.sha1 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600 font-semibold">Installed APK SHA-1:</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy("sha1", shaInfo.sha1!)}
                          className="inline-flex items-center gap-1 text-blue-700 font-bold hover:text-blue-900 cursor-pointer"
                        >
                          {copiedKey === "sha1" ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy SHA-1</span>
                            </>
                          )}
                        </button>
                      </div>
                      <code className="block font-mono text-[10px] break-all bg-slate-100 px-2 py-1.5 rounded border border-slate-200 text-slate-900 select-all">
                        {shaInfo.sha1}
                      </code>
                    </div>
                  )}

                  {shaInfo.sha256 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600 font-semibold">Installed APK SHA-256:</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy("sha256", shaInfo.sha256!)}
                          className="inline-flex items-center gap-1 text-blue-700 font-bold hover:text-blue-900 cursor-pointer"
                        >
                          {copiedKey === "sha256" ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy SHA-256</span>
                            </>
                          )}
                        </button>
                      </div>
                      <code className="block font-mono text-[10px] break-all bg-slate-100 px-2 py-1.5 rounded border border-slate-200 text-slate-900 select-all">
                        {shaInfo.sha256}
                      </code>
                    </div>
                  )}

                  <ol className="list-decimal pl-4 space-y-1 text-[10px] text-slate-600 leading-snug pt-1">
                    <li>
                      Open <strong>Firebase Console &rarr; Project Settings &rarr; Your apps</strong> and select <strong>{displayPackage}</strong>.
                    </li>
                    <li>
                      Click <strong>Add fingerprint</strong> and paste both <strong>SHA-1</strong> and <strong>SHA-256</strong> above.
                    </li>
                    <li>
                      Under <strong>Project Settings &rarr; General</strong>, select a <strong>Support email</strong>, and confirm <strong>Google</strong> is enabled under <strong>Authentication &rarr; Sign-in method</strong>.
                    </li>
                    <li>
                      Wait 2&ndash;5 minutes, then tap <strong>Continue with Google</strong> again (download an updated <code className="font-mono">google-services.json</code> if rebuilding).
                    </li>
                  </ol>
                </div>
              )}
            </div>
          )}

          {/* Footer info */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-2 text-[11px] text-slate-500">
            <Cloud className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Automatic private cloud backup &amp; multi-device restore</span>
          </div>
        </div>
      </div>
    </div>
  );
};
