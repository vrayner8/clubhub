"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import SetupNotice from "../components/SetupNotice";
import JerseyField from "../components/JerseyField";
import { isConfigured, supabase, useUser } from "../lib/supabase";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

// Only allow redirects to pages inside this app.
function safeNext(value) {
  return value && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/";
}

function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const { user, loading } = useUser();

  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [form, setForm] = useState({
    email: "",
    password: "",
    firstName: "",
    lastName: "",
    phone: "",
    jersey: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Already signed in (or just signed in): go where the user was headed.
  useEffect(() => {
    if (!loading && user) router.replace(next);
  }, [user, loading, next, router]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            data: {
              first_name: form.firstName.trim(),
              last_name: form.lastName.trim(),
              phone: form.phone.trim(),
              jersey_number: form.jersey.trim() || null,
            },
          },
        });
        if (error) throw error;
        if (!data.session) {
          // Happens only if "Confirm email" is still on in Supabase.
          setMessage(
            "Account created, but Supabase is asking for email confirmation. " +
              'Turn off "Confirm email" in Supabase (Authentication > Sign In / Providers > Email) and try logging in.'
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password,
        });
        if (error) throw error;
      }
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode((m) => (m === "login" ? "signup" : "login"));
    setError("");
    setMessage("");
  };

  return (
    <main className="container narrow">
      <section className="card auth-card">
        <h1>{mode === "login" ? "Log in" : "Create an account"}</h1>
        <p className="muted">
          {mode === "login"
            ? "Welcome back. Log in to see your teams."
            : "Sign up with your email and a password. No confirmation email needed."}
        </p>

        {!isConfigured ? (
          <SetupNotice />
        ) : (
          <form onSubmit={submit} className="stack">
            {mode === "signup" && (
              <>
                <div className="row-2">
                  <label className="field">
                    <span>First name</span>
                    <input
                      autoComplete="given-name"
                      required
                      maxLength={50}
                      value={form.firstName}
                      onChange={set("firstName")}
                    />
                  </label>
                  <label className="field">
                    <span>Last name</span>
                    <input
                      autoComplete="family-name"
                      required
                      maxLength={50}
                      value={form.lastName}
                      onChange={set("lastName")}
                    />
                  </label>
                </div>
                <div className="row-jersey">
                  <label className="field">
                    <span>Phone number</span>
                    <input
                      type="tel"
                      autoComplete="tel"
                      required
                      maxLength={25}
                      placeholder="(512) 555-0123"
                      value={form.phone}
                      onChange={set("phone")}
                    />
                    <small className="muted">
                      Only your team&apos;s officers can see this.
                    </small>
                  </label>
                  <JerseyField
                    value={form.jersey}
                    onChange={(jersey) => setForm({ ...form, jersey })}
                  />
                </div>
              </>
            )}
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={set("email")}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                required
                minLength={6}
                value={form.password}
                onChange={set("password")}
              />
              {mode === "signup" && (
                <small className="muted">At least 6 characters.</small>
              )}
            </label>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {message && <p className="note">{message}</p>}

            <button type="submit" className="primary" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? "Log in"
                  : "Create account"}
            </button>
          </form>
        )}

        <p className="switch">
          {mode === "login" ? "New here?" : "Already have an account?"}{" "}
          <button className="link" onClick={switchMode}>
            {mode === "login" ? "Create an account" : "Log in"}
          </button>
        </p>
      </section>
    </main>
  );
}
