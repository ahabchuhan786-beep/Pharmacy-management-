import React, { useState, useEffect } from "react";
import { ConfirmationResult, isSignInWithEmailLink } from "firebase/auth";
import { auth } from "../firebase";
import { useApp } from "../context/AppContext";
import {
  Mail,
  Lock,
  Phone,
  Link2,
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
} from "lucide-react";

type AuthMethodTab = "email" | "magic-link" | "phone";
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
    sendEmailMagicLink,
    completeEmailMagicLink,
    resendEmailVerification,
    refreshAuthVerification,
    startPhoneOtpSignIn,
    confirmPhoneOtpCode,
    signOutGoogle,
  } = useApp();

  const [methodTab, setMethodTab] = useState<AuthMethodTab>("email");
  const [emailMode, setEmailMode] = useState<EmailMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [magicEmail, setMagicEmail] = useState("");
  const [linkCompleteEmail, setLinkCompleteEmail] = useState("");
  const [needsLinkEmailConfirm, setNeedsLinkEmailConfirm] = useState(false);

  const [phoneInput, setPhoneInput] = useState("+92");
  const [otpInput, setOtpInput] = useState("");
  const [phoneConfirmation, setPhoneConfirmation] = useState<ConfirmationResult | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isSignInWithEmailLink(auth, window.location.href)) {
      const stored = localStorage.getItem("ak_email_for_signin");
      if (!stored) {
        setNeedsLinkEmailConfirm(true);
      }
    }
  }, []);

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

  // Signed in with Email/Password but waiting on inbox email verification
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
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Verify Your Email Address
              </h2>
              <p className="text-xs text-slate-500 truncate max-w-[260px]">{authUser.email}</p>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed space-y-1.5">
            <p>
              We sent a verification link to <strong>{authUser.email}</strong>.
            </p>
            <p>
              Please open your email inbox (or Spam folder), click the verification link, and then tap <strong>I&apos;ve Verified — Enter App</strong>.
            </p>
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
                      "Email is not verified yet. Please click the verification link sent to your email first."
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
              disabled={busyAction !== null}
              onClick={async () => {
                setErrorMsg(null);
                setSuccessMsg(null);
                setBusyAction("resend");
                const res = await resendEmailVerification();
                setBusyAction(null);
                if (res.success) {
                  setSuccessMsg("Verification email sent again. Check your inbox and Spam folder.");
                } else {
                  setErrorMsg(res.error || "Failed to resend email.");
                }
              }}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl cursor-pointer disabled:opacity-60"
            >
              {busyAction === "resend" ? "Sending..." : "Resend Verification Email"}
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
              <span>Sign in with a Different Account</span>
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

    setBusyAction("email");
    if (emailMode === "signup") {
      const res = await signUpWithEmailPassword(email, password, fullName);
      setBusyAction(null);
      if (!res.success) {
        setErrorMsg(res.error || "Could not create account.");
      } else if (res.needsVerification) {
        setSuccessMsg("Account created! Please verify your email using the link we sent.");
      }
    } else {
      const res = await signInWithEmailPassword(email, password);
      setBusyAction(null);
      if (!res.success) {
        setErrorMsg(res.error || "Sign-in failed.");
      }
    }
  };

  const handleSendMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!magicEmail.trim()) {
      setErrorMsg("Enter your email address to receive a sign-in link.");
      return;
    }
    setBusyAction("magic");
    const res = await sendEmailMagicLink(magicEmail);
    setBusyAction(null);
    if (res.success) {
      setSuccessMsg(`Sign-in link sent to ${magicEmail.trim()}. Open your inbox and click the link.`);
    } else {
      setErrorMsg(res.error || "Could not send email sign-in link.");
    }
  };

  const handleCompleteLinkWithEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!linkCompleteEmail.trim()) {
      setErrorMsg("Enter the email address where you received the sign-in link.");
      return;
    }
    setBusyAction("magic-complete");
    const res = await completeEmailMagicLink(linkCompleteEmail);
    setBusyAction(null);
    if (res.success) {
      setNeedsLinkEmailConfirm(false);
    } else {
      setErrorMsg(res.error || "Could not verify email link.");
    }
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const cleaned = phoneInput.trim();
    if (!cleaned || cleaned.length < 8 || !cleaned.startsWith("+")) {
      setErrorMsg("Enter full phone number with country code, e.g. +923001234567.");
      return;
    }
    setBusyAction("phone-send");
    const res = await startPhoneOtpSignIn(cleaned, "auth-recaptcha-container");
    setBusyAction(null);
    if (res.success && res.confirmation) {
      setPhoneConfirmation(res.confirmation);
      setSuccessMsg(`OTP verification code sent via SMS to ${cleaned}.`);
    } else {
      setErrorMsg(res.error || "Could not send SMS OTP.");
    }
  };

  const handleConfirmPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneConfirmation) return;
    setErrorMsg(null);
    if (!otpInput.trim() || otpInput.trim().length < 6) {
      setErrorMsg("Enter the 6-digit OTP code received via SMS.");
      return;
    }
    setBusyAction("phone-verify");
    const res = await confirmPhoneOtpCode(phoneConfirmation, otpInput);
    setBusyAction(null);
    if (!res.success) {
      setErrorMsg(res.error || "Invalid OTP code.");
    }
  };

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
              Sign in to access your billing account &amp; cloud backup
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

          {/* Complete email magic link prompt if user clicked link from another device */}
          {needsLinkEmailConfirm && (
            <form
              onSubmit={handleCompleteLinkWithEmail}
              className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-2.5"
            >
              <p className="text-xs font-bold text-blue-900">
                Confirm your email to complete Magic Link Sign-In
              </p>
              <input
                type="email"
                required
                value={linkCompleteEmail}
                onChange={(e) => setLinkCompleteEmail(e.target.value)}
                placeholder="Enter your email address"
                className="w-full px-3 py-2 bg-white border border-blue-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg cursor-pointer"
              >
                {busyAction === "magic-complete" ? "Completing Sign-In..." : "Complete Sign-In"}
              </button>
            </form>
          )}

          {(errorMsg || cloudSyncError) && (
            <div
              id="auth-error-banner"
              className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-semibold flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg || cloudSyncError}</span>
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

          {/* Primary Social / OAuth Sign-In Options */}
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
              Or continue with Email / Phone
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {/* Method Switcher Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              id="tab-auth-email"
              onClick={() => {
                setMethodTab("email");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                methodTab === "email"
                  ? "bg-white text-blue-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email</span>
            </button>
            <button
              type="button"
              id="tab-auth-magic-link"
              onClick={() => {
                setMethodTab("magic-link");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                methodTab === "magic-link"
                  ? "bg-white text-blue-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Email Link</span>
            </button>
            <button
              type="button"
              id="tab-auth-phone"
              onClick={() => {
                setMethodTab("phone");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                methodTab === "phone"
                  ? "bg-white text-blue-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Phone OTP</span>
            </button>
          </div>

          {/* Tab 1: Email & Password */}
          {methodTab === "email" && (
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div className="flex gap-3">
                  <button
                    type="button"
                    id="btn-mode-signin"
                    onClick={() => {
                      setEmailMode("signin");
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className={`font-bold pb-0.5 border-b-2 cursor-pointer ${
                      emailMode === "signin"
                        ? "text-blue-700 border-blue-600"
                        : "text-slate-500 border-transparent hover:text-slate-800"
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
                    }}
                    className={`font-bold pb-0.5 border-b-2 cursor-pointer ${
                      emailMode === "signup"
                        ? "text-blue-700 border-blue-600"
                        : "text-slate-500 border-transparent hover:text-slate-800"
                    }`}
                  >
                    Create Account
                  </button>
                </div>
                {emailMode !== "reset" && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmailMode("reset");
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
              </div>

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
                      ? "Create Account & Continue"
                      : emailMode === "reset"
                        ? "Send Password Reset Link"
                        : "Sign In with Email"}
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
          )}

          {/* Tab 2: Passwordless Email Link */}
          {methodTab === "magic-link" && (
            <form onSubmit={handleSendMagicLink} className="space-y-3">
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Receive a one-tap sign-in link in your email inbox—no password needed.
              </p>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Email Address *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="input-magic-email"
                    type="email"
                    required
                    value={magicEmail}
                    onChange={(e) => setMagicEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <button
                type="submit"
                id="btn-send-magic-link"
                disabled={busyAction !== null}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Link2 className="w-4 h-4" />
                <span>{busyAction === "magic" ? "Sending Link..." : "Send Magic Sign-In Link"}</span>
              </button>
            </form>
          )}

          {/* Tab 3: Phone SMS OTP */}
          {methodTab === "phone" && (
            <div className="space-y-3">
              {!phoneConfirmation ? (
                <form onSubmit={handleSendPhoneOtp} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Mobile Number (with Country Code) *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="input-auth-phone"
                        type="tel"
                        required
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+923001234567"
                        className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs text-slate-900 font-mono focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    id="btn-send-phone-otp"
                    disabled={busyAction !== null}
                    className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <span>
                      {busyAction === "phone-send" ? "Sending OTP..." : "Send SMS Verification Code"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmPhoneOtp} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Enter 6-Digit SMS OTP Code *
                    </label>
                    <input
                      id="input-auth-otp"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm text-center tracking-widest font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPhoneConfirmation(null);
                        setOtpInput("");
                      }}
                      className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      Change Number
                    </button>
                    <button
                      type="submit"
                      id="btn-verify-phone-otp"
                      disabled={busyAction !== null}
                      className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl cursor-pointer disabled:opacity-60"
                    >
                      {busyAction === "phone-verify" ? "Verifying..." : "Verify & Sign In"}
                    </button>
                  </div>
                </form>
              )}
              <div id="auth-recaptcha-container" />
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
