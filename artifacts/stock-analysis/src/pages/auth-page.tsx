import { useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  reload,
  getIdToken,
  linkWithPhoneNumber,
  RecaptchaVerifier,
  type ConfirmationResult,
} from "firebase/auth";
import { auth, firebaseConfigured } from "../lib/firebase";

type Mode = "signup" | "login" | "forgot";

function AuthPage({ mode }: { mode: Mode }) {
  const [, navigate] = useLocation();
  const recaptchaRef = useRef<HTMLDivElement>(null);
  const verifierRef = useRef<RecaptchaVerifier | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [stage, setStage] = useState<"form" | "email" | "phone">("form");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function readableError(value: unknown) {
    const code = (value as { code?: string })?.code ?? "";
    const messages: Record<string, string> = {
      "auth/email-already-in-use": "This email is already registered. Please log in.",
      "auth/invalid-email": "Please enter a valid email address.",
      "auth/weak-password": "Use a stronger password with at least 6 characters.",
      "auth/invalid-credential": "Email or password is incorrect.",
      "auth/too-many-requests": "Too many attempts. Please wait and try again.",
      "auth/invalid-phone-number": "Enter your phone with country code, e.g. +923001234567.",
      "auth/quota-exceeded": "SMS quota reached. Please try again later.",
      "auth/operation-not-allowed": "This verification method is not enabled.",
      "auth/captcha-check-failed": "Security check failed. Please try again.",
      "auth/credential-already-in-use": "This phone number is already linked to another account.",
    };
    return messages[code] ?? (value instanceof Error ? value.message : "Something went wrong. Please try again.");
  }

  async function syncVerifiedUser() {
    const user = auth?.currentUser;
    if (!user) throw new Error("Please log in again.");

    await reload(user);
    const refreshedUser = auth?.currentUser;
    if (!refreshedUser?.emailVerified) {
      setStage("email");
      setMessage("Verify your email using the link we sent, then return here.");
      return;
    }
    if (!refreshedUser.phoneNumber) {
      setStage("phone");
      setMessage("Verify your phone number to complete account registration.");
      return;
    }

    const token = await getIdToken(refreshedUser, true);
    const response = await fetch("/api/auth/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ fullName: refreshedUser.displayName || name.trim() }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || "Could not save your account profile.");
    }
    navigate("/");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      if (!auth || !firebaseConfigured) {
        throw new Error("Firebase is not configured. Please try again later.");
      }

      if (mode === "forgot") {
        await sendPasswordResetEmail(auth, email.trim());
        setMessage("Password reset email sent. Check your inbox.");
      } else if (mode === "signup") {
        if (password.length < 6) throw new Error("Password must contain at least 6 characters.");
        if (!/^\+[1-9]\d{7,14}$/.test(phone.trim())) {
          throw new Error("Enter phone in international format, e.g. +923001234567.");
        }
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(credential.user, { displayName: name.trim() });
        await sendEmailVerification(credential.user);
        setStage("email");
        setMessage("Verification email sent. Verify your email, then return here to continue with phone verification.");
      } else {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        await reload(credential.user);
        if (!credential.user.emailVerified) {
          setStage("email");
          setMessage("Your email is not verified yet. Send or open the verification email, then return here.");
        } else if (!credential.user.phoneNumber) {
          setStage("phone");
          setMessage("Your phone number still needs verification.");
        } else {
          await syncVerifiedUser();
        }
      }
    } catch (value) {
      setError(readableError(value));
    } finally {
      setBusy(false);
    }
  }

  async function resendEmail() {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      if (!auth?.currentUser) throw new Error("Please log in again.");
      await sendEmailVerification(auth.currentUser);
      setMessage("A new verification email has been sent.");
    } catch (value) {
      setError(readableError(value));
    } finally {
      setBusy(false);
    }
  }

  async function checkEmail() {
    setError("");
    setBusy(true);
    try {
      if (!auth?.currentUser) throw new Error("Please log in again.");
      await reload(auth.currentUser);
      if (!auth.currentUser.emailVerified) {
        throw new Error("Email is not verified yet. Open the verification link first.");
      }
      setStage("phone");
      setMessage("Email verified. Now verify your phone number.");
    } catch (value) {
      setError(readableError(value));
    } finally {
      setBusy(false);
    }
  }

  async function sendPhoneCode() {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      if (!auth?.currentUser) throw new Error("Please log in again.");
      if (!/^\+[1-9]\d{7,14}$/.test(phone.trim())) {
        throw new Error("Enter phone in international format, e.g. +923001234567.");
      }
      if (!recaptchaRef.current) throw new Error("Security check is not ready. Refresh the page.");

      verifierRef.current?.clear();
      verifierRef.current = new RecaptchaVerifier(auth, recaptchaRef.current, {
        size: "invisible",
      });
      const result = await linkWithPhoneNumber(
        auth.currentUser,
        phone.trim(),
        verifierRef.current,
      );
      setConfirmation(result);
      setMessage("SMS verification code sent. Check your phone.");
    } catch (value) {
      verifierRef.current?.clear();
      verifierRef.current = null;
      setError(readableError(value));
    } finally {
      setBusy(false);
    }
  }

  async function verifyPhoneCode() {
    setError("");
    setBusy(true);
    try {
      if (!confirmation) throw new Error("Request a verification code first.");
      await confirmation.confirm(code.trim());
      await syncVerifiedUser();
    } catch (value) {
      setError(readableError(value));
    } finally {
      setBusy(false);
    }
  }

  const heading = mode === "signup" ? "Create your account" :
    mode === "login" ? "Welcome back" : "Reset your password";

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <Link href="/" className="mb-7 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          ← World Solution AI
        </Link>
        <div className="mb-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-primary">Secure account access</p>
          <h1 className="text-2xl font-semibold tracking-tight">{heading}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {mode === "signup" ? "Register with email and phone verification." :
              mode === "login" ? "Sign in to your verified World Solution AI account." :
              "We will send a password reset link to your email."}
          </p>
        </div>

        {!firebaseConfigured && (
          <p className="mb-4 rounded-lg border border-destructive/30 p-3 text-sm text-destructive">
            Firebase configuration is missing. Account access is temporarily unavailable.
          </p>
        )}

        {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
        {message && <p role="status" className="mb-4 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">{message}</p>}

        {stage === "form" && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <label className="block text-sm font-medium">
                Full name
                <input required maxLength={100} value={name} onChange={e => setName(e.target.value)} autoComplete="name"
                  className="mt-1.5 h-11 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
              </label>
            )}
            <label className="block text-sm font-medium">
              Email address
              <input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email"
                className="mt-1.5 h-11 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
            </label>
            {mode !== "forgot" && (
              <label className="block text-sm font-medium">
                Password
                <input required type="password" minLength={6} value={password} onChange={e => setPassword(e.target.value)}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  className="mt-1.5 h-11 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
              </label>
            )}
            {mode === "signup" && (
              <label className="block text-sm font-medium">
                Phone number (with country code)
                <input required type="tel" placeholder="+923001234567" value={phone} onChange={e => setPhone(e.target.value)}
                  autoComplete="tel" className="mt-1.5 h-11 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
                <span className="mt-1 block text-xs text-muted-foreground">Use international format, starting with + and country code.</span>
              </label>
            )}
            <button disabled={busy || !firebaseConfigured} className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {busy ? "Please wait…" : mode === "signup" ? "Create account" : mode === "login" ? "Log in" : "Send reset link"}
            </button>
          </form>
        )}

        {stage === "email" && (
          <div className="space-y-3">
            <button onClick={checkEmail} disabled={busy} className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {busy ? "Checking…" : "I've verified my email"}
            </button>
            <button onClick={resendEmail} disabled={busy} className="h-10 w-full rounded-lg border border-border text-sm hover:bg-muted disabled:opacity-50">
              Resend verification email
            </button>
          </div>
        )}

        {stage === "phone" && (
          <div className="space-y-3">
            <label className="block text-sm font-medium">
              Phone number
              <input type="tel" placeholder="+923001234567" value={phone} onChange={e => setPhone(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
            </label>
            {!confirmation ? (
              <button onClick={sendPhoneCode} disabled={busy} className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                {busy ? "Sending…" : "Send phone OTP"}
              </button>
            ) : (
              <>
                <label className="block text-sm font-medium">
                  SMS verification code
                  <input required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
                </label>
                <button onClick={verifyPhoneCode} disabled={busy || !code.trim()} className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                  {busy ? "Verifying…" : "Verify phone and finish"}
                </button>
              </>
            )}
            <div ref={recaptchaRef} />
          </div>
        )}

        {mode !== "forgot" && stage === "form" && (
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {mode === "signup" ? "Already registered? " : "New here? "}
            <Link href={mode === "signup" ? "/login" : "/signup"} className="font-semibold text-primary hover:underline">
              {mode === "signup" ? "Log in" : "Create account"}
            </Link>
          </p>
        )}
        {mode === "login" && stage === "form" && (
          <p className="mt-3 text-center text-sm"><Link href="/forgot-password" className="text-muted-foreground hover:text-primary">Forgot password?</Link></p>
        )}
        {mode === "forgot" && (
          <p className="mt-5 text-center text-sm"><Link href="/login" className="font-semibold text-primary hover:underline">Back to login</Link></p>
        )}
        <div className="mt-7 border-t border-border pt-5 text-center">
          <Link href="/" className="text-xs text-muted-foreground hover:text-foreground">Continue as guest — open market dashboard</Link>
        </div>
      </section>
    </main>
  );
}

export function SignupPage() { return <AuthPage mode="signup" />; }
export function LoginPage() { return <AuthPage mode="login" />; }
export function ForgotPasswordPage() { return <AuthPage mode="forgot" />; }
