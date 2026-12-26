"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useStudy } from "./study-provider";
export function PasswordSettings({ recovery = false }: { recovery?: boolean } = {}) {
  const { user } = useStudy(),
    router = useRouter(),
    [updated, setUpdated] = useState(false),
    [failure, setFailure] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [client] = useState(createClient);
  useEffect(() => {
    if (!updated || !user) return;
    const timer = window.setTimeout(() => router.replace("/dashboard"), 2000);
    return () => window.clearTimeout(timer);
  }, [updated, user, router]);
  if (!user) return null;
  return (
    <section className="panel daily-card">
      <h2>{recovery ? "Reset your password" : "Sign-in password"}</h2>
      <p>
        {recovery ? "Choose a new password for your account." : "Previously used an email link? Set a password to sign in directly next time."}
      </p>
      {updated ? (
        <p role="status">
          <strong>Password updated successfully.</strong> Taking you to your dashboard…
        </p>
      ) : <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          if (password !== confirm) {
            setFailure("Passwords do not match.");
            return;
          }
          setFailure("");
          setBusy(true);
          try {
            const { error } = await client.auth.updateUser({ password });
            if (error) throw error;
            setPassword("");
            setConfirm("");
            setUpdated(true);
          } catch (error) {
            setFailure(
              error instanceof Error
                ? error.message
                : "Unable to update your password.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          <label>
            New password
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </label>
        </div>
        {failure && <p role="alert">{failure}</p>}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save password"}
        </button>
      </form>}
    </section>
  );
}
