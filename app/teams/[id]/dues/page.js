"use client";

import { useCallback, useEffect, useState } from "react";
import { useTeam } from "../TeamContext";
import { supabase } from "../../../lib/supabase";
import { formatDateTime, safeUrl } from "../../../lib/format";

const STATUS_LABEL = { paid: "Paid", pending: "Pending", unpaid: "Not paid" };

export default function DuesPage() {
  const { team, user, isOfficer, members, nameOf } = useTeam();
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    // Members only get their own row back; officers get everyone's.
    const { data } = await supabase
      .from("dues_payments")
      .select("*")
      .eq("team_id", team.id);
    setPayments(data || []);
  }, [team.id]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn, args) => {
    setError("");
    const { error } = await supabase.rpc(fn, args);
    if (error) setError(error.message);
    load();
  };

  const statusOf = (uid) =>
    payments?.find((p) => p.user_id === uid)?.status ?? "unpaid";
  const myStatus = statusOf(user.id);
  const link = safeUrl(team.dues_link);

  return (
    <div className="stack-lg">
      <section className="card dues-card">
        <h2>Team dues</h2>
        {link ? (
          <a
            className="button primary big"
            href={link}
            target="_blank"
            rel="noopener noreferrer"
          >
            Pay Dues ↗
          </a>
        ) : (
          <p className="muted">
            {isOfficer
              ? "Add your payment link below so members can pay."
              : "Your officers haven't added a payment link yet."}
          </p>
        )}

        {payments !== null && (
          <div className={`my-dues status-${myStatus}`}>
            {myStatus === "paid" && <p><strong>Paid ✓</strong> Thanks! An officer confirmed your payment.</p>}
            {myStatus === "pending" && (
              <p>
                <strong>Pending.</strong> An officer will confirm your payment soon.
              </p>
            )}
            {myStatus === "unpaid" && (
              <>
                <p>After you pay, let your officers know so they can check it off.</p>
                <button
                  className="secondary"
                  onClick={() => run("claim_dues", { p_team: team.id })}
                >
                  I&apos;ve paid
                </button>
              </>
            )}
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>

      {isOfficer && (
        <>
          <DuesLinkForm />
          <OfficerList
            members={members}
            nameOf={nameOf}
            statusOf={statusOf}
            payments={payments}
            run={run}
            teamId={team.id}
            meId={user.id}
          />
        </>
      )}
    </div>
  );
}

function DuesLinkForm() {
  const { team, setTeam } = useTeam();
  const [value, setValue] = useState(team.dues_link || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const save = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    const trimmed = value.trim();
    if (trimmed && !safeUrl(trimmed)) {
      return setError("The link must start with https:// (or http://).");
    }
    setBusy(true);
    const { data, error } = await supabase
      .from("teams")
      .update({ dues_link: trimmed || null })
      .eq("id", team.id)
      .select()
      .single();
    setBusy(false);
    if (error) return setError(error.message);
    setTeam(data);
    setMessage("Saved.");
  };

  return (
    <section className="card">
      <h2>Payment link</h2>
      <p className="muted">
        Paste the link where members pay: Venmo, PayPal, your university&apos;s
        club payment site and so on.
      </p>
      <form onSubmit={save} className="inline-form">
        <input
          type="url"
          aria-label="Payment link"
          placeholder="https://venmo.com/u/your-club"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && <p className="success">{message}</p>}
    </section>
  );
}

function OfficerList({ members, nameOf, statusOf, payments, run, teamId, meId }) {
  if (payments === null) return null;

  const order = { pending: 0, unpaid: 1, paid: 2 };
  const rows = members
    .map((m) => ({
      id: m.user_id,
      name: nameOf(m.user_id),
      status: statusOf(m.user_id),
      payment: payments.find((p) => p.user_id === m.user_id),
    }))
    .sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));

  const counts = { paid: 0, pending: 0, unpaid: 0 };
  rows.forEach((r) => counts[r.status]++);

  const resetAll = () => {
    if (
      confirm(
        "Start a new dues period? Everyone will be set back to Not paid. This can't be undone."
      )
    ) {
      run("reset_all_dues", { p_team: teamId });
    }
  };

  return (
    <section className="card">
      <div className="item-head">
        <h2>Who has paid</h2>
        <button className="link danger" onClick={resetAll}>
          Start new dues period
        </button>
      </div>
      <p className="muted">
        Only officers can see this list. {counts.paid} paid · {counts.pending}{" "}
        pending · {counts.unpaid} not paid
      </p>
      <ul className="people">
        {rows.map((r) => (
          <li key={r.id} className="person">
            <div>
              <strong>{r.id === meId ? `${r.name} (you)` : r.name}</strong>
              <div className="muted small">
                {r.status === "pending" && r.payment?.claimed_at &&
                  `Said they paid ${formatDateTime(r.payment.claimed_at)}`}
                {r.status === "paid" && r.payment?.confirmed_at &&
                  `Confirmed ${formatDateTime(r.payment.confirmed_at)}`}
              </div>
            </div>
            <span className={`pill status-${r.status}`}>{STATUS_LABEL[r.status]}</span>
            <div className="person-actions">
              {r.status === "pending" && (
                <>
                  <button
                    className="primary small"
                    onClick={() => run("confirm_dues", { p_team: teamId, p_user: r.id })}
                  >
                    Confirm
                  </button>
                  <button
                    className="secondary small"
                    onClick={() => run("reset_dues", { p_team: teamId, p_user: r.id })}
                  >
                    Not found
                  </button>
                </>
              )}
              {r.status === "unpaid" && (
                <button
                  className="secondary small"
                  onClick={() => run("confirm_dues", { p_team: teamId, p_user: r.id })}
                >
                  Mark paid
                </button>
              )}
              {r.status === "paid" && (
                <button
                  className="link small"
                  onClick={() => run("reset_dues", { p_team: teamId, p_user: r.id })}
                >
                  Undo
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
