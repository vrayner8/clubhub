"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTeam } from "../TeamContext";
import { supabase } from "../../../lib/supabase";
import { formatDateTime } from "../../../lib/format";
import { formatStat, statColumns, statValue } from "../../../lib/sports";

const ANSWERS = [
  ["going", "Going"],
  ["maybe", "Maybe"],
  ["not_going", "Not going"],
];

const EVENT_TYPES = [
  ["practice", "Practice"],
  ["game", "Game"],
  ["social", "Social"],
];

const typeLabel = (t) => EVENT_TYPES.find(([v]) => v === t)?.[1] ?? "Event";

// Events stay under "Upcoming" until 3 hours after they start.
const PAST_AFTER_MS = 3 * 60 * 60 * 1000;

export default function EventsPage() {
  const { team, user, isOfficer, nameOf } = useTeam();
  const [events, setEvents] = useState(null);
  const [rsvps, setRsvps] = useState([]);
  const [gameStats, setGameStats] = useState([]);
  const [view, setView] = useState("upcoming"); // "upcoming" | "past"
  const [filter, setFilter] = useState("all"); // "all" | event type

  const load = useCallback(async () => {
    const [{ data: eventRows }, { data: statRows }] = await Promise.all([
      supabase.from("events").select("*").eq("team_id", team.id).order("starts_at"),
      supabase
        .from("game_stats")
        .select("event_id, user_id, stats")
        .eq("team_id", team.id),
    ]);
    const ids = (eventRows || []).map((e) => e.id);
    const { data: rsvpRows } = ids.length
      ? await supabase
          .from("rsvps")
          .select("event_id, user_id, status")
          .in("event_id", ids)
      : { data: [] };
    setEvents(eventRows || []);
    setRsvps(rsvpRows || []);
    setGameStats(statRows || []);
  }, [team.id]);

  useEffect(() => {
    load();
  }, [load]);

  const answer = async (eventId, status) => {
    const prev = rsvps;
    setRsvps([
      ...rsvps.filter((r) => !(r.event_id === eventId && r.user_id === user.id)),
      { event_id: eventId, user_id: user.id, status },
    ]);
    const { error } = await supabase.from("rsvps").upsert(
      { event_id: eventId, user_id: user.id, status, updated_at: new Date().toISOString() },
      { onConflict: "event_id,user_id" }
    );
    if (error) {
      setRsvps(prev);
      alert(error.message);
    }
  };

  const remove = async (id) => {
    if (!confirm("Delete this event, its RSVPs and any game stats?")) return;
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) return alert(error.message);
    setEvents((prev) => prev.filter((e) => e.id !== id));
  };

  const cutoff = Date.now() - PAST_AFTER_MS;
  const all = events || [];
  const upcoming = all.filter((e) => new Date(e.starts_at) >= cutoff);
  const past = all.filter((e) => new Date(e.starts_at) < cutoff).reverse();
  const inView = view === "upcoming" ? upcoming : past;
  const shown = filter === "all" ? inView : inView.filter((e) => e.event_type === filter);

  return (
    <div className="stack-lg">
      {isOfficer && <NewEvent teamId={team.id} userId={user.id} onCreated={load} />}

      <div className="event-controls">
        <div className="segmented" role="tablist" aria-label="Upcoming or past events">
          {[
            ["upcoming", `Upcoming (${upcoming.length})`],
            ["past", `Past (${past.length})`],
          ].map(([value, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={view === value}
              className={view === value ? "active" : ""}
              onClick={() => setView(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="filter-chips" role="group" aria-label="Filter by event type">
          <span className="muted small">Show:</span>
          {[["all", "All"], ...EVENT_TYPES].map(([value, label]) => (
            <button
              key={value}
              aria-pressed={filter === value}
              className={filter === value ? "filter-chip active" : "filter-chip"}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {events === null ? (
        <p className="muted">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="muted empty">
          No {view} {filter === "all" ? "events" : `${typeLabel(filter).toLowerCase()}s`}.
        </p>
      ) : (
        shown.map((ev) => (
          <EventCard
            key={ev.id}
            ev={ev}
            isPast={view === "past"}
            rsvps={rsvps.filter((r) => r.event_id === ev.id)}
            stats={gameStats.filter((s) => s.event_id === ev.id)}
            onAnswer={answer}
            onRemove={remove}
            onResultsSaved={load}
            nameOf={nameOf}
          />
        ))
      )}
    </div>
  );
}

function EventCard({ ev, isPast, rsvps, stats, onAnswer, onRemove, onResultsSaved, nameOf }) {
  const { user, isOfficer } = useTeam();
  const [editing, setEditing] = useState(false);
  const [showRsvps, setShowRsvps] = useState(!isPast);
  const mine = rsvps.find((r) => r.user_id === user.id)?.status;
  const isGame = ev.event_type === "game";
  const started = new Date(ev.starts_at) <= new Date();
  const hasScore = ev.team_score !== null && ev.opponent_score !== null;

  return (
    <article className={`card event type-${ev.event_type}`}>
      <div className="item-head">
        <div>
          <div className="event-meta">
            <span className={`type-badge type-${ev.event_type}`}>{typeLabel(ev.event_type)}</span>
            <span className="event-date">{formatDateTime(ev.starts_at)}</span>
          </div>
          <h3>{ev.title}</h3>
        </div>
        <div className="event-head-right">
          {isGame && hasScore && <ScoreBadge us={ev.team_score} them={ev.opponent_score} />}
          {isOfficer && (
            <button className="link danger small" onClick={() => onRemove(ev.id)}>
              Delete
            </button>
          )}
        </div>
      </div>
      {ev.location && <p className="event-location">📍 {ev.location}</p>}
      {ev.description && <p className="prewrap">{ev.description}</p>}

      {isGame && started && (
        <div className="results">
          {editing ? (
            <ResultsForm
              ev={ev}
              stats={stats}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                onResultsSaved();
              }}
            />
          ) : (
            <>
              <BoxScore stats={stats} />
              {isOfficer && (
                <button className="secondary small" onClick={() => setEditing(true)}>
                  {hasScore || stats.length ? "Edit results & stats" : "Enter results & stats"}
                </button>
              )}
              {!isOfficer && !hasScore && !stats.length && (
                <p className="muted small">Results haven&apos;t been entered yet.</p>
              )}
            </>
          )}
        </div>
      )}

      {!isPast && (
        <div className="rsvp-buttons" role="group" aria-label="Your RSVP">
          {ANSWERS.map(([value, label]) => (
            <button
              key={value}
              className={mine === value ? "rsvp selected" : "rsvp"}
              aria-pressed={mine === value}
              onClick={() => onAnswer(ev.id, value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {isPast && (
        <button className="link small" onClick={() => setShowRsvps(!showRsvps)}>
          {showRsvps ? "Hide RSVPs" : `Show RSVPs (${rsvps.length})`}
        </button>
      )}

      {showRsvps && (
        <div className="rsvp-lists">
          {ANSWERS.map(([value, label]) => {
            const people = rsvps.filter((r) => r.status === value);
            return (
              <div key={value} className="rsvp-list">
                <strong>
                  {label} ({people.length})
                </strong>
                {people.length === 0 ? (
                  <span className="muted small">No one</span>
                ) : (
                  <ul>
                    {people.map((r) => (
                      <li key={r.user_id}>
                        {r.user_id === user.id ? "You" : nameOf(r.user_id)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

function ScoreBadge({ us, them }) {
  const result = us > them ? "W" : us < them ? "L" : "T";
  return (
    <span className={`score-badge result-${result}`}>
      <strong>{result}</strong> {us}–{them}
    </span>
  );
}

// Read-only table of each player's stats for one game.
function BoxScore({ stats }) {
  const { team, nameOf, jerseyOf } = useTeam();
  const cols = statColumns(team);
  if (!stats.length) return null;

  const rows = [...stats].sort((a, b) => nameOf(a.user_id).localeCompare(nameOf(b.user_id)));
  return (
    <div className="table-wrap">
      <table className="stats-table">
        <thead>
          <tr>
            <th className="num">#</th>
            <th className="name-col">Player ({rows.length} played)</th>
            {cols.map((c) => (
              <th key={c.key} className="num" title={c.label}>
                {c.abbr}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.user_id}>
              <td className="num muted">{jerseyOf(r.user_id) ?? ""}</td>
              <td className="name-col">{nameOf(r.user_id)}</td>
              {cols.map((c) => (
                <td key={c.key} className="num">
                  {formatStat(statValue(r.stats, c))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Officers enter the final score and each player's stats.
function ResultsForm({ ev, stats, onCancel, onSaved }) {
  const { team, members, nameOf, jerseyOf, isCreator } = useTeam();
  const cols = statColumns(team);
  const inputCols = cols.filter((c) => !c.sum);

  const [usScore, setUsScore] = useState(ev.team_score ?? "");
  const [themScore, setThemScore] = useState(ev.opponent_score ?? "");
  // { [userId]: { played: bool, values: { statKey: "2" } } }
  const [lines, setLines] = useState(() => {
    const existing = new Map(stats.map((s) => [s.user_id, s.stats]));
    return Object.fromEntries(
      members.map((m) => [
        m.user_id,
        {
          played: existing.has(m.user_id),
          values: Object.fromEntries(
            Object.entries(existing.get(m.user_id) || {}).map(([k, v]) => [k, String(v)])
          ),
        },
      ])
    );
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const players = [...members].sort((a, b) =>
    nameOf(a.user_id).localeCompare(nameOf(b.user_id))
  );

  const setPlayed = (uid, played) =>
    setLines((prev) => ({ ...prev, [uid]: { ...prev[uid], played } }));

  const setValue = (uid, key, raw) =>
    setLines((prev) => ({
      ...prev,
      [uid]: {
        // Typing a stat marks the player as having played.
        played: raw !== "" ? true : prev[uid].played,
        values: { ...prev[uid].values, [key]: raw },
      },
    }));

  const save = async (e) => {
    e.preventDefault();
    setError("");
    const toScore = (v) => (v === "" || v === null ? null : Number(v));
    const payload = {};
    for (const [uid, line] of Object.entries(lines)) {
      if (!line.played) continue;
      const values = {};
      for (const [k, v] of Object.entries(line.values)) {
        if (v !== "" && !Number.isNaN(Number(v))) values[k] = Number(v);
      }
      payload[uid] = values;
    }
    setBusy(true);
    const { error } = await supabase.rpc("save_game_results", {
      p_event: ev.id,
      p_team_score: toScore(usScore),
      p_opponent_score: toScore(themScore),
      p_stats: payload,
    });
    setBusy(false);
    if (error) return setError(error.message);
    onSaved();
  };

  const playedCount = Object.values(lines).filter((l) => l.played).length;

  return (
    <form onSubmit={save} className="stack results-form">
      <div className="score-inputs">
        <label className="field">
          <span>{team.name}</span>
          <input
            type="number"
            min="0"
            inputMode="numeric"
            value={usScore}
            onChange={(e) => setUsScore(e.target.value)}
          />
        </label>
        <span className="score-dash">–</span>
        <label className="field">
          <span>Opponent</span>
          <input
            type="number"
            min="0"
            inputMode="numeric"
            value={themScore}
            onChange={(e) => setThemScore(e.target.value)}
          />
        </label>
      </div>

      {!team.sport && (
        <p className="note small">
          {isCreator ? (
            <>
              Choose your sport in{" "}
              <Link href={`/teams/${team.id}/roster`}>Roster &gt; Team settings</Link>{" "}
              to track player stats.
            </>
          ) : (
            "The team president hasn't chosen which stats to track yet."
          )}{" "}
          You can still mark who played.
        </p>
      )}

      <div className="table-wrap">
        <table className="stats-table entry">
          <thead>
            <tr>
              <th>Played</th>
              <th className="num">#</th>
              <th className="name-col">Player</th>
              {inputCols.map((c) => (
                <th key={c.key} className="num" title={c.label}>
                  {c.abbr}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((m) => {
              const line = lines[m.user_id];
              return (
                <tr key={m.user_id} className={line.played ? "" : "not-played"}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`${nameOf(m.user_id)} played`}
                      checked={line.played}
                      onChange={(e) => setPlayed(m.user_id, e.target.checked)}
                    />
                  </td>
                  <td className="num muted">{jerseyOf(m.user_id) ?? ""}</td>
                  <td className="name-col">{nameOf(m.user_id)}</td>
                  {inputCols.map((c) => (
                    <td key={c.key} className="num">
                      <input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        aria-label={`${nameOf(m.user_id)} ${c.label}`}
                        value={line.values[c.key] ?? ""}
                        onChange={(e) => setValue(m.user_id, c.key, e.target.value)}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        {playedCount} marked as played. Blank stats count as 0
        {cols.some((c) => c.sum) ? "; points are added up automatically" : ""}.
      </p>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Save results"}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function NewEvent({ teamId, userId, onCreated }) {
  const empty = { type: "practice", title: "", startsAt: "", location: "", description: "" };
  const [form, setForm] = useState(empty);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.from("events").insert({
      team_id: teamId,
      created_by: userId,
      event_type: form.type,
      title: form.title.trim(),
      // datetime-local is in the officer's local time; store it as UTC.
      starts_at: new Date(form.startsAt).toISOString(),
      location: form.location.trim(),
      description: form.description.trim(),
    });
    setBusy(false);
    if (error) return setError(error.message);
    setForm(empty);
    setOpen(false);
    onCreated();
  };

  if (!open) {
    return (
      <button className="primary align-start" onClick={() => setOpen(true)}>
        + New event
      </button>
    );
  }

  const placeholders = {
    practice: "e.g. Tuesday practice",
    game: "e.g. vs. Texas A&M",
    social: "e.g. Team dinner",
  };

  return (
    <section className="card">
      <h2>New event</h2>
      <form onSubmit={submit} className="stack">
        <div className="field">
          <span>Type</span>
          <div className="segmented" role="radiogroup" aria-label="Event type">
            {EVENT_TYPES.map(([value, label]) => (
              <button
                type="button"
                key={value}
                role="radio"
                aria-checked={form.type === value}
                className={form.type === value ? "active" : ""}
                onClick={() => setForm({ ...form, type: value })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span>Title</span>
          <input
            required
            maxLength={150}
            placeholder={placeholders[form.type]}
            value={form.title}
            onChange={set("title")}
          />
        </label>
        <div className="row-2">
          <label className="field">
            <span>Date and time</span>
            <input
              type="datetime-local"
              required
              value={form.startsAt}
              onChange={set("startsAt")}
            />
          </label>
          <label className="field">
            <span>Location</span>
            <input maxLength={200} value={form.location} onChange={set("location")} />
          </label>
        </div>
        <label className="field">
          <span>Description</span>
          <textarea
            rows={3}
            maxLength={5000}
            value={form.description}
            onChange={set("description")}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          <button className="primary" disabled={busy}>
            {busy ? "Creating…" : "Create event"}
          </button>
          <button type="button" className="secondary" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
