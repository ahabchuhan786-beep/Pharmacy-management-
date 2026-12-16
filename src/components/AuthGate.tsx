import React, { useState, useEffect, useRef } from "react";
import { useApp } from "../context/AppContext";
import {
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Cloud,
  ArrowRight,
  LogOut,
  UserPlus,
} from "lucide-react";

type EmailMode = "signin" | "signup" | "reset";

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
    signInWithGithub,
    signInWithMicrosoft,
    signInWithEmailPassword,
    signUpWithEmailPassword,
    sendPasswordReset,
    resendEmailVerification,
    refreshAuthVerification,
    signOutGoogle,
  } = useApp();

  const [emailMode, setEmailMode] = useState<EmailMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showSuggestSignup, setShowSuggestSignup] = useState(false);
  const [showSuggestSignin, setShowSuggestSignin] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const verifyPollingRef = useRef(false);

  // Cooldown timer for Resend Verification Email
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  // Real-time background check for inbox email verification (focus, visibility, and 3.5s interval)
  useEffect(() => {
    if (!authReady || !authUser || authUser.emailVerified) return;

    const runCheck = async () => {
      if (verifyPollingRef.current) return;
      verifyPollingRef.current = true;
      try {
        await refreshAuthVerification();
      } finally {
        verifyPollingRef.current = false;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void runCheck();
      }
    };
    const handleFocus = () => {
      void runCheck();
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void runCheck();
      }
    }, 3500);

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [authReady, authUser?.uid, authUser?.emailVerified]);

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

  // Signed in & verified -> allow full app access
  if (authUser && authUser.emailVerified) {
    return <>{children}</>;
  }

  // Signed in but waiting on real-time inbox email verification
  if (authUser && !authUser.emailVerified) {
    return (
      <div
        id="auth-verify-email-screen"
        className="min-h-screen w-screen bg-slate-100 flex items-center justify-center p-4"
      >
        <div className="bg-white border border-slate-200 rounded-2xl shadow-lg p-6 sm:p-8 max-w-md w-full space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Verify Your Email Address
              </h2>
              <p className="text-xs text-slate-500 truncate max-w-[260px]">{authUser.email}</p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed space-y-2">
            <p>
              We sent a verification link to <strong>{authUser.email}</strong>.
            </p>
            <p>
              Open your email inbox (or Spam folder) and tap the verification link. The app checks automatically in real time and will unlock as soon as you verify.
            </p>
            <div className="flex items-center gap-2 pt-1 text-[11px] font-semibold text-blue-700">
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>Listening in real time for verification...</span>
            </div>
          </div>

          {(errorMsg || cloudSyncError) && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg || cloudSyncError}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              id="btn-refresh-verification"
              disabled={busyAction !== null}
              onClick={async () => {
                setErrorMsg(null);
                setSuccessMsg(null);
                setBusyAction("verify");
                const res = await refreshAuthVerification();
                setBusyAction(null);
                if (!res.verified) {
                  setErrorMsg(
                    res.error ||
                      "Email is not verified yet. Please click the verification link in your inbox first."
                  );
                }
              }}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${busyAction === "verify" ? "animate-spin" : ""}`} />
              <span>
                {busyAction === "verify" ? "Checking..." : "I've Verified — Enter App"}
              </span>
            </button>

            <button
              type="button"
              id="btn-resend-verification"
              disabled={busyAction !== null || resendCooldown > 0}
              onClick={async () => {
                setErrorMsg(null);
                setSuccessMsg(null);
                setBusyAction("resend");
                const res = await resendEmailVerification();
                setBusyAction(null);
                if (res.success) {
                  setResendCooldown(60);
                  setSuccessMsg("Verification email sent again. Check your inbox and Spam folder.");
                } else {
                  setErrorMsg(res.error || "Failed to resend email.");
                }
              }}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-60"
            >
              {busyAction === "resend"
                ? "Sending..."
                : resendCooldown > 0
                  ? `Resend Available in ${resendCooldown}s`
                  : "Resend Verification Email"}
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setSuccessMsg(null);
                void signOutGoogle();
              }}
              className="w-full py-2 px-4 text-slate-600 hover:text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Use a Different Account</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasLocalData =
    orders.length > 0 ||
    purchases.length > 0 ||
    customers.length > 0 ||
    currentProducts.length > 0;

  const handleOAuth = async (
    provider: "google" | "github" | "microsoft",
    fn: () => Promise<{ success: boolean; error?: string }>
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowSuggestSignup(false);
    setShowSuggestSignin(false);
    setBusyAction(provider);
    const res = await fn();
    setBusyAction(null);
    if (!res.success && res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowSuggestSignup(false);
    setShowSuggestSignin(false);

    if (!email.trim()) {
      setErrorMsg("Please enter your email address.");
      return;
    }

    if (emailMode === "reset") {
      setBusyAction("email");
      const res = await sendPasswordReset(email);
      setBusyAction(null);
      if (res.success) {
        setSuccessMsg("Password reset link sent! Check your email inbox.");
        setEmailMode("signin");
      } else {
        setErrorMsg(res.error || "Failed to send reset link.");
      }
      return;
    }

    if (!password || password.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }

    if (emailMode === "signup") {
      if (password !== confirmPassword) {
        setErrorMsg("Passwords do not match. Please re-enter the same password.");
        return;
      }
      setBusyAction("email");
      const res = await signUpWithEmailPassword(email, password, fullName);
      setBusyAction(null);
      if (!res.success) {
        const msg = res.error || "Could not create account.";
        setErrorMsg(msg);
        if (msg.toLowerCase().includes("already exists")) {
          setShowSuggestSignin(true);
        }
      } else if (res.needsVerification) {
        setResendCooldown(60);
        setSuccessMsg("Account created! Please verify your email using the link sent to your inbox.");
      }
    } else {
      setBusyAction("email");
      const res = await signInWithEmailPassword(email, password);
      setBusyAction(null);
      if (!res.success) {
        const msg = res.error || "Sign-in failed.";
        setErrorMsg(msg);
        if (
          msg.toLowerCase().includes("create an account") ||
          msg.toLowerCase().includes("no account found")
        ) {
          setShowSuggestSignup(true);
        }
      } else if (res.needsVerification) {
        setResendCooldown(60);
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
              Sign in or create an account to access billing &amp; cloud backup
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
                {customers.length} customers) is safely saved and will link to your cloud account.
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
                <span>{combinedError}</span>
              </div>

              {showSuggestSignup && emailMode === "signin" && (
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode("signup");
                    setErrorMsg(null);
                    setShowSuggestSignup(false);
                  }}
                  className="w-full py-1.5 px-3 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Create Account First</span>
                </button>
              )}

              {showSuggestSignin && emailMode === "signup" && (
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode("signin");
                    setErrorMsg(null);
                    setShowSuggestSignin(false);
                  }}
                  className="w-full py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>Sign In with Existing Account</span>
                </button>
              )}

              {needsConsoleProviderEnable && (
                <p className="text-[11px] font-normal text-red-800 bg-white/70 p-2 rounded-lg border border-red-200">
                  Enable this sign-in method in Firebase Console &rarr; Authentication &rarr; Sign-in method (Email/Password, GitHub, Microsoft, and Google).
                </p>
              )}

              {needsAuthorizedDomain && typeof window !== "undefined" && (
                <p className="text-[11px] font-normal text-red-800 bg-white/70 p-2 rounded-lg border border-red-200">
                  Add <code className="font-mono font-bold">{window.location.hostname}</code> in Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains.
                </p>
              )}
            </div>
          )}

          {successMsg && (
            <div
              id="auth-success-banner"
              className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Primary OAuth Sign-In Options */}
          <div className="space-y-2.5">
            <button
              type="button"
              id="btn-auth-google"
              disabled={busyAction !== null}
              onClick={() => handleOAuth("google", signInWithGoogle)}
              className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm font-bold text-slate-900 shadow-2xs flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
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
              <span>
                {busyAction === "google" ? "Connecting to Google..." : "Continue with Google"}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                id="btn-auth-github"
                disabled={busyAction !== null}
                onClick={() => handleOAuth("github", signInWithGithub)}
                className="py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
                </svg>
                <span>{busyAction === "github" ? "Signing in..." : "GitHub"}</span>
              </button>

              <button
                type="button"
                id="btn-auth-microsoft"
                disabled={busyAction !== null}
                onClick={() => handleOAuth("microsoft", signInWithMicrosoft)}
                className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
                  <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                  <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                  <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                  <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
                </svg>
                <span>{busyAction === "microsoft" ? "Signing in..." : "Microsoft"}</span>
              </button>
            </div>
          </div>

          {/* Divider */}
          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink mx-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Or continue with Email
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {/* Email Sign In / Create Account */}
          <form onSubmit={handleEmailSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                id="btn-mode-signin"
                onClick={() => {
                  setEmailMode("signin");
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  setShowSuggestSignup(false);
                  setShowSuggestSignin(false);
                }}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  emailMode === "signin"
                    ? "bg-white text-blue-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                id="btn-mode-signup"
                onClick={() => {
                  setEmailMode("signup");
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  setShowSuggestSignup(false);
                  setShowSuggestSignin(false);
                }}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  emailMode === "signup"
                    ? "bg-white text-blue-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Create Account
              </button>
            </div>

            {emailMode === "signin" && (
              <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
                <span>Sign in requires a created account first.</span>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode("reset");
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setShowSuggestSignup(false);
                    setShowSuggestSignin(false);
                  }}
                  className="font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {emailMode === "signup" && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Your Name / Pharmacy Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="input-auth-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Nafees Pharmacy"
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Email Address *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="input-auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {emailMode !== "reset" && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="input-auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-9 py-2 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {emailMode === "signup" && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Confirm Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="input-auth-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full pl-9 pr-9 py-2 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              id="btn-auth-email-submit"
              disabled={busyAction !== null}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>
                {busyAction === "email"
                  ? "Please wait..."
                  : emailMode === "signup"
                    ? "Create Account & Verify Email"
                    : emailMode === "reset"
                      ? "Send Password Reset Link"
                      : "Sign In"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {emailMode === "reset" && (
              <button
                type="button"
                onClick={() => setEmailMode("signin")}
                className="w-full text-center text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </form>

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
