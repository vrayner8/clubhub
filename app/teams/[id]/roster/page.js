"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTeam } from "../TeamContext";
import TeamColorsPicker from "../../../components/TeamColorsPicker";
import StatPicker from "../../../components/StatPicker";
import { supabase, teamsChanged } from "../../../lib/supabase";
import { roleLabel } from "../../../lib/format";

// Officers only: join code, join requests, phone numbers and member management.
export default function RosterPage() {
  const ctx = useTeam();
  const { team, user, isOfficer, isCreator, members, pending, nameOf, jerseyOf, reload } = ctx;
  const [phones, setPhones] = useState({});
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const loadPhones = useCallback(async () => {
    const ids = [...members, ...pending].map((m) => m.user_id);
    if (!ids.length) return;
    const { data } = await supabase
      .from("profile_phones")
      .select("user_id, phone")
      .in("user_id", ids);
    setPhones(Object.fromEntries((data || []).map((p) => [p.user_id, p.phone])));
  }, [members, pending]);

  useEffect(() => {
    if (isOfficer) loadPhones();
  }, [isOfficer, loadPhones]);

  if (!isOfficer) {
    return <p className="muted">Only officers can see the roster.</p>;
  }

  const run = async (fn, args, confirmText) => {
    if (confirmText && !confirm(confirmText)) return;
    setError("");
    const { error } = await supabase.rpc(fn, args);
    if (error) setError(error.message);
    await reload();
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(team.join_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const roleOrder = { creator: 0, officer: 1, member: 2 };
  const sorted = [...members].sort(
    (a, b) =>
      roleOrder[a.role] - roleOrder[b.role] ||
      nameOf(a.user_id).localeCompare(nameOf(b.user_id))
  );

  return (
    <div className="stack-lg">
      <section className="card join-code-card">
        <div>
          <h2>Join code</h2>
          <p className="muted">
            Share this code with your club. People who enter it send a join
            request{isCreator ? " to you" : " to the president"}.
          </p>
        </div>
        <div className="join-code">
          <code>{team.join_code}</code>
          <button className="secondary small" onClick={copyCode}>
            {copied ? "Copied!" : "Copy"}
          </button>
        </div>
      </section>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {isCreator && (
        <section className="card">
          <h2>Join requests {pending.length > 0 && <span className="pill status-pending">{pending.length}</span>}</h2>
          {pending.length === 0 ? (
            <p className="muted">No requests right now.</p>
          ) : (
            <ul className="people">
              {pending.map((m) => (
                <li key={m.user_id} className="person">
                  <div>
                    <strong>{nameOf(m.user_id)}</strong>
                    <div className="muted small">{phones[m.user_id] || "No phone"}</div>
                  </div>
                  <div className="person-actions">
                    <button
                      className="primary small"
                      onClick={() =>
                        run("respond_join_request", {
                          p_team: team.id,
                          p_user: m.user_id,
                          p_approve: true,
                        })
                      }
                    >
                      Approve
                    </button>
                    <button
                      className="secondary small"
                      onClick={() =>
                        run(
                          "respond_join_request",
                          { p_team: team.id, p_user: m.user_id, p_approve: false },
                          `Deny ${nameOf(m.user_id)}'s request?`
                        )
                      }
                    >
                      Deny
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="card">
        <h2>Members ({members.length})</h2>
        <p className="muted">Phone numbers are only visible to officers.</p>
        <ul className="people">
          {sorted.map((m) => {
            const isMe = m.user_id === user.id;
            const canRemove =
              !isMe &&
              m.role !== "creator" &&
              (m.role === "member" || isCreator);
            return (
              <li key={m.user_id} className="person">
                <div>
                  <strong>
                    {jerseyOf(m.user_id) && (
                      <span className="jersey">#{jerseyOf(m.user_id)}</span>
                    )}
                    {nameOf(m.user_id)}
                    {isMe && " (you)"}
                  </strong>
                  <div className="muted small">
                    {phones[m.user_id] ? (
                      <a href={`tel:${phones[m.user_id]}`}>{phones[m.user_id]}</a>
                    ) : (
                      "No phone"
                    )}
                  </div>
                </div>
                <span className={`pill role-${m.role}`}>{roleLabel(m.role)}</span>
                <div className="person-actions">
                  {isCreator && m.role === "member" && (
                    <button
                      className="secondary small"
                      onClick={() =>
                        run("set_member_role", {
                          p_team: team.id,
                          p_user: m.user_id,
                          p_role: "officer",
                        })
                      }
                    >
                      Make officer
                    </button>
                  )}
                  {isCreator && m.role === "officer" && (
                    <button
                      className="secondary small"
                      onClick={() =>
                        run("set_member_role", {
                          p_team: team.id,
                          p_user: m.user_id,
                          p_role: "member",
                        })
                      }
                    >
                      Remove officer
                    </button>
                  )}
                  {canRemove && (
                    <button
                      className="link danger small"
                      onClick={() =>
                        run(
                          "remove_member",
                          { p_team: team.id, p_user: m.user_id },
                          `Remove ${nameOf(m.user_id)} from ${team.name}?`
                        )
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {isCreator && <TeamSettings />}
    </div>
  );
}

function TeamSettings() {
  const router = useRouter();
  const { team, setTeam } = useTeam();
  const [name, setName] = useState(team.name);
  const [colors, setColors] = useState({
    color: team.color,
    color2: team.color2 || "",
    color3: team.color3 || "",
  });
  const [sport, setSport] = useState({
    sport: team.sport || "",
    statKeys: team.stat_keys || [],
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const { error: sportError } = await supabase.rpc("set_team_sport", {
      p_team: team.id,
      p_sport: sport.sport,
      p_stat_keys: sport.statKeys,
    });
    if (sportError) {
      setBusy(false);
      return setError(sportError.message);
    }
    const { data, error } = await supabase
      .from("teams")
      .update({
        name: name.trim(),
        color: colors.color,
        color2: colors.color2 || null,
        color3: colors.color3 || null,
      })
      .eq("id", team.id)
      .select()
      .single();
    setBusy(false);
    if (error) return setError(error.message);
    setTeam(data);
    teamsChanged();
    setMessage("Saved.");
  };

  const deleteTeam = async () => {
    const typed = prompt(
      `This permanently deletes ${team.name}, including its chat, announcements, events and dues records. It can't be undone.\n\nType the team name to confirm:`
    );
    if (typed === null) return;
    if (typed.trim() !== team.name) return alert("The name didn't match, so nothing was deleted.");
    const { error } = await supabase.from("teams").delete().eq("id", team.id);
    if (error) return alert(error.message);
    teamsChanged();
    router.push("/");
  };

  return (
    <section className="card">
      <h2>Team settings</h2>
      <form onSubmit={save} className="stack">
        <label className="field">
          <span>Team name</span>
          <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <TeamColorsPicker value={colors} onChange={setColors} name={name} />
        <StatPicker value={sport} onChange={setSport} />
        <p className="muted small">
          Removing a stat only hides it. Stats already entered are kept and
          come back if you turn it on again.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {message && <p className="success">{message}</p>}
        <div className="button-row">
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save settings"}
          </button>
          <button type="button" className="danger-button" onClick={deleteTeam}>
            Delete team
          </button>
        </div>
      </form>
    </section>
  );
}
