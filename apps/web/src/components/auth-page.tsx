"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useStudy } from "./study-provider";
import { authCallbackUrl, authOriginRedirect } from "@/lib/site-url";
import { afterSignInPath } from "@/lib/auth-navigation";
export function AuthPage({
  nextPath: requestedPath = "/dashboard",
  signInError,
}: { nextPath?: string; signInError?: string } = {}) {
  const pending = useRef(false);
  const nextPath = afterSignInPath(requestedPath);
  const [mode, setMode] = useState<"login" | "register" | "recover">(signInError && requestedPath === "/settings/reset-password" ? "recover" : "login"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(
      signInError === "expired"
        ? "This link has expired or was already used. Sign in with your password or request a new link."
        : signInError === "browser"
        ? "This older link needs the original browser. Request a new link to continue here."
        : signInError
        ? "We could not verify this link. Sign in with your password or request a new link."
        : "",
    ),
    [resend, setResend] = useState(false),
    [client] = useState(createClient),
    { user, ready } = useStudy(),
    router = useRouter();
  useEffect(() => {
    if (ready && user) router.replace(nextPath);
  }, [ready, user, router, nextPath]);
  function switchMode(next: "login" | "register" | "recover") {
    setMode(next);
    setResend(false);
    setMessage("");
    setError("");
    setPassword("");
    setConfirm("");
  }
  function editEmail(value: string) {
    setEmail(value);
    setMessage("");
    setError("");
    setResend(false);
  }
  function showError(reason: unknown) {
    const failure = reason as { code?: string; status?: number; message?: string } | null;
    const detail = failure?.message ?? "";
    if (failure?.code === "email_not_confirmed" || /email not confirmed/i.test(detail)) {
      setResend(true);
      setError("Confirm your email before signing in. You can request a new confirmation below.");
    } else if (failure?.status === 429 || /rate_limit/.test(failure?.code ?? "") || /rate limit/i.test(detail)) {
      const wait = detail.match(/(\d+)\s*(seconds?|minutes?|hours?)/i);
      setError(wait ? `Too many requests. Try again in ${wait[0]}.` : "Too many requests. Wait before trying again, and check your inbox for an earlier email.");
    } else if (failure?.code === "invalid_credentials" || /invalid login credentials/i.test(detail)) {
      setError("Your email or password is incorrect. Try again or choose Forgot password.");
    } else if (/error sending/i.test(detail)) {
      setError("We couldn't send the email. Try again later or contact support if the problem continues.");
    } else if (/already registered/i.test(detail)) {
      setError("Try signing in or choose Forgot password to recover your account.");
    } else {
      setError(detail || "Unable to connect. Please try again.");
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    const destination = authOriginRedirect(location.origin, nextPath);
    if (destination) {
      window.location.replace(destination);
      return;
    }
    setError("");
    setMessage("");
    if (mode === "register" && resend) return;
    if (mode === "register" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      if (mode === "recover") {
        const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: authCallbackUrl(location.origin, "/settings/reset-password"),
        });
        if (error) throw error;
        setMessage("If your account exists, open the password reset email.");
      } else if (mode === "login") {
        const { error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        router.replace(nextPath);
        router.refresh();
      } else {
        const { data, error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: authCallbackUrl(location.origin, nextPath),
          },
        });
        if (error) throw error;
        if (data.session) {
          router.replace(nextPath);
          router.refresh();
        } else {
          setMessage(
            `Check the inbox and spam folder for ${email.trim()}. If this is a new account, open the confirmation link. Already registered? Sign in or reset your password.`,
          );
          setResend(true);
          setPassword("");
          setConfirm("");
        }
      }
    } catch (err) {
      showError(err);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function resendConfirmation() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { error } = await client.auth.resend({ type: "signup", email: email.trim(),
        options: { emailRedirectTo: authCallbackUrl(location.origin, nextPath) } });
      if (error) throw error;
      setMessage(`Confirmation requested for ${email.trim()}. Check your inbox and spam folder, then open the latest link.`);
    } catch (e) {
      showError(e);
    } finally { pending.current = false; setBusy(false); }
  }
  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    const destination = authOriginRedirect(location.origin, nextPath);
    if (destination) {
      window.location.replace(destination);
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: false,
          emailRedirectTo: authCallbackUrl(location.origin, nextPath),
        },
      });
      if (error) throw error;
      setMessage("Check your email and open the sign-in link.");
    } catch (error) {
      showError(error);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <section className="auth-intro">
        <Link className="brand" href="/">
          <img
            className="brand-logo"
            src="/branding/scoreleaf-logo.png"
            width={40}
            height={40}
            alt=""
            aria-hidden="true"
          />
          Score<span>Leaf</span>
        </Link>
        <div className="auth-intro-copy">
          <span className="auth-kicker">SMALL STEPS. REAL PROGRESS.</span>
          <h1>
            A small routine.
            <br />A bigger opportunity.
          </h1>
          <p>
            Turn 1–3 months of preparation into a steady routine. Practice
            listening, reading and the skills you want to strengthen — at your
            own pace.
          </p>
          <div className="auth-highlights">
            <div>
              <b>7</b>
              <span>TOEIC parts</span>
            </div>
            <div>
              <b>246</b>
              <span>questions with explanations</span>
            </div>
            <div>
              <b>10</b>
              <span>practice sets</span>
            </div>
          </div>
          <ul className="auth-benefits">
            <li>
              <span>✓</span> Faye & Dmitri conversations, at your listening pace
            </li>
            <li>
              <span>✓</span> 4, 8 or 12-week plans with spaced review
            </li>
            <li>
              <span>✓</span> Save your place and track your daily progress
            </li>
          </ul>
        </div>
        <div className="auth-intro-bottom">
          <img
            src="/illustrations/study-books.svg"
            alt="Books beside a growing plant"
          />
          <p>Your next chapter starts here.</p>
        </div>
        <small>Independent practice · Not affiliated with ETS</small>
      </section>
      <section className="auth-form-side">
        <div className="auth-form-card">
          <span className="auth-step">YOUR PERSONAL STUDY SPACE</span>
          <h2>
            {mode === "recover" ? "Reset your password" : mode === "login" ? "Welcome back." : "Start your next chapter."}
          </h2>
          <p className="auth-description">
            {mode === "recover" ? "Enter your account email to request a reset link." : mode === "login"
              ? "Sign in to continue where you left off."
              : "Create an account to save your progress and build a lasting study habit."}
          </p>
          <div className="auth-tabs" role="tablist" aria-label="Account">
            <button
              role="tab"
              type="button"
              aria-selected={mode === "login"}
              aria-controls="auth-panel"
              id="login-tab"
              onClick={() => switchMode("login")}
              disabled={busy}
            >
              Sign in
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={mode === "register"}
              aria-controls="auth-panel"
              id="register-tab"
              onClick={() => switchMode("register")}
              disabled={busy}
            >
              Sign up
            </button>
          </div>
          <div
            id="auth-panel"
            role="tabpanel"
            aria-labelledby={mode === "login" ? "login-tab" : "register-tab"}
          >
            <form onSubmit={submit}>
              <label htmlFor="auth-email">
                Email
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => editEmail(e.target.value)}
                  required
                  disabled={busy}
                />
              </label>
              {mode !== "recover" && !(mode === "register" && resend) && <label htmlFor="auth-password">
                Password
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  placeholder={
                    mode === "login"
                      ? "Enter your password"
                      : "At least 8 characters"
                  }
                  minLength={mode === "register" ? 8 : 1}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={busy}
                />
              </label>}
              {mode === "register" && !resend && (
                <label htmlFor="auth-confirm">
                  Confirm password
                  <input
                    id="auth-confirm"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Confirm password"
                    minLength={8}
                    maxLength={128}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    required
                    disabled={busy}
                  />
                </label>
              )}
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}
              {message && (
                <p className="auth-success" role="status">
                  {message}
                </p>
              )}
              {!(mode === "register" && resend) && <button
                className="primary auth-submit"
                type="submit"
                disabled={busy}
              >
                {busy
                  ? "Please wait…"
                  : mode === "login"
                    ? "Sign in →"
                    : mode === "recover" ? "Send password reset link" : "Create account →"}
              </button>}
            </form>
            {resend && <button type="button" className="text-btn" disabled={busy} onClick={resendConfirmation}>Resend confirmation email</button>}
            {mode !== "recover" && <button type="button" className="text-btn" disabled={busy} onClick={() => switchMode("recover")}>Forgot password?</button>}
          </div>
          {mode === "register" && (
            <p className="auth-email-note">
              New accounts require email confirmation. You can confirm on another device.
            </p>
          )}
          <details className="auth-magic">
            <summary>Sign in with an email link instead</summary>
            <p>
              You can set a password in Settings
              after signing in.
            </p>
            <form onSubmit={sendLink}>
              <label htmlFor="link-email">
                Email address for sign-in link
                <input
                  id="link-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => editEmail(e.target.value)}
                  required
                  disabled={busy}
                />
              </label>
              <button
                type="submit"
                className="secondary"
                disabled={busy}
              >
                {busy ? "Sending…" : "Email me a sign-in link"}
              </button>
            </form>
          </details>
        </div>
        <span className="auth-form-footer">A little better, every day. ✦</span>
      </section>
    </div>
  );
}
