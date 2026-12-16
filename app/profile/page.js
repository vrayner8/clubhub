"use client";

import { useEffect, useState } from "react";
import JerseyField from "../components/JerseyField";
import { supabase, useRequireUser } from "../lib/supabase";

export default function ProfilePage() {
  const { user } = useRequireUser();
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [{ data: profile }, { data: phone }] = await Promise.all([
        supabase
          .from("profiles")
          .select("first_name, last_name, jersey_number")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("profile_phones")
          .select("phone")
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);
      setForm({
        firstName: profile?.first_name ?? "",
        lastName: profile?.last_name ?? "",
        phone: phone?.phone ?? "",
        jersey: profile?.jersey_number ?? "",
      });
    })();
  }, [user]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const first_name = form.firstName.trim();
    const last_name = form.lastName.trim();
    const phone = form.phone.trim();
    const jersey_number = form.jersey.trim() || null;
    const results = await Promise.all([
      supabase.from("profiles").update({ first_name, last_name, jersey_number }).eq("id", user.id),
      supabase.from("profile_phones").update({ phone }).eq("user_id", user.id),
      // Keeps the name in the top bar in sync.
      supabase.auth.updateUser({ data: { first_name, last_name, phone } }),
    ]);
    setBusy(false);
    const failed = results.find((r) => r.error);
    if (failed) return setError(failed.error.message);
    setMessage("Saved.");
  };

  if (!user || !form) return <main className="container narrow" />;

  return (
    <main className="container narrow">
      <section className="card">
        <h1>Your profile</h1>
        <p className="muted">{user.email}</p>
        <form onSubmit={save} className="stack">
          <div className="row-2">
            <label className="field">
              <span>First name</span>
              <input required maxLength={50} value={form.firstName} onChange={set("firstName")} />
            </label>
            <label className="field">
              <span>Last name</span>
              <input required maxLength={50} value={form.lastName} onChange={set("lastName")} />
            </label>
          </div>
          <div className="row-jersey">
            <label className="field">
              <span>Phone number</span>
              <input type="tel" required maxLength={25} value={form.phone} onChange={set("phone")} />
              <small className="muted">Only your teams&apos; officers can see this.</small>
            </label>
            <JerseyField value={form.jersey} onChange={(jersey) => setForm({ ...form, jersey })} />
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {message && <p className="success">{message}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
        </form>
      </section>
    </main>
  );
}
