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

  // scope: "one" = just this event, "later" = this and later events in its series
  const remove = async (ev, scope) => {
    let query = supabase.from("events").delete();
    query =
      scope === "later" && ev.series_id
        ? query.eq("series_id", ev.series_id).gte("starts_at", ev.starts_at)
        : query.eq("id", ev.id);
    const { error } = await query;
    if (error) return alert(error.message);
    load();
  };

  // How many events in the same weekly series come after this one.
  const laterInSeries = (ev) =>
    ev.series_id
      ? (events || []).filter((e) => e.series_id === ev.series_id && e.starts_at > ev.starts_at)
          .length
      : 0;

  const cutoff = Date.now() - PAST_AFTER_MS;
  const all = events || [];
  const upcoming = all.filter((e) => new Date(e.starts_at) >= cutoff);
  const past = all.filter((e) => new Date(e.starts_at) < cutoff).reverse();
  const inView = view === "upcoming" ? upcoming : past;
  const shown = filter === "all" ? inView : inView.filter((e) => e.event_type === filter);

  return (
    <div className="stack-lg">
      {isOfficer && <NewEvent onSaved={load} />}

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
            onSaved={load}
            laterCount={laterInSeries(ev)}
            nameOf={nameOf}
          />
        ))
      )}
    </div>
  );
}

function EventCard({ ev, isPast, rsvps, stats, onAnswer, onRemove, onSaved, laterCount, nameOf }) {
  const { user, isOfficer } = useTeam();
  const [editing, setEditing] = useState(false); // results form
  const [editingEvent, setEditingEvent] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showRsvps, setShowRsvps] = useState(!isPast);
  const mine = rsvps.find((r) => r.user_id === user.id)?.status;
  const isGame = ev.event_type === "game";
  const started = new Date(ev.starts_at) <= new Date();
  const hasScore = ev.team_score !== null && ev.opponent_score !== null;

  if (editingEvent) {
    return (
      <EventForm
        ev={ev}
        laterCount={laterCount}
        onCancel={() => setEditingEvent(false)}
        onSaved={() => {
          setEditingEvent(false);
          onSaved();
        }}
      />
    );
  }

  return (
    <article className={`card event type-${ev.event_type}`}>
      <div className="item-head">
        <div>
          <div className="event-meta">
            <span className={`type-badge type-${ev.event_type}`}>{typeLabel(ev.event_type)}</span>
            <span className="event-date">{formatDateTime(ev.starts_at)}</span>
            {ev.series_id && (
              <span className="repeat-badge" title="Repeats weekly">
                ↻ Weekly
              </span>
            )}
          </div>
          <h3>{ev.title}</h3>
        </div>
        <div className="event-head-right">
          {isGame && hasScore && <ScoreBadge us={ev.team_score} them={ev.opponent_score} />}
          {isOfficer && (
            <>
              <button className="link small" onClick={() => setEditingEvent(true)}>
                Edit
              </button>
              <button className="link danger small" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            </>
          )}
        </div>
      </div>
      {confirmDelete && (
        <div className="confirm-bar" role="alert">
          <span>
            Delete {ev.series_id && laterCount > 0 ? "which events" : "this event"}? RSVPs
            {ev.event_type === "game" ? " and game stats" : ""} are deleted too.
          </span>
          <div className="button-row">
            <button className="danger-button small" onClick={() => onRemove(ev, "one")}>
              {ev.series_id && laterCount > 0 ? "Just this one" : "Delete"}
            </button>
            {ev.series_id && laterCount > 0 && (
              <button className="danger-button small" onClick={() => onRemove(ev, "later")}>
                This and {laterCount} later
              </button>
            )}
            <button className="secondary small" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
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
                onSaved();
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

function NewEvent({ onSaved }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button className="primary align-start" onClick={() => setOpen(true)}>
        + New event
      </button>
    );
  }
  return (
    <EventForm
      onCancel={() => setOpen(false)}
      onSaved={() => {
        setOpen(false);
        onSaved();
      }}
    />
  );
}

// "2027-01-05T18:00" in the browser's local time, for datetime-local inputs.
function toLocalInput(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

// Same time of day, every 7 days, through the end date (local time, so a
// 6pm practice stays at 6pm across daylight-saving changes).
const MAX_WEEKS = 52;
function weeklyDates(startLocal, untilDate) {
  const first = new Date(startLocal);
  const last = new Date(`${untilDate}T23:59:59`);
  const dates = [];
  for (let d = new Date(first); d <= last && dates.length < MAX_WEEKS; d.setDate(d.getDate() + 7)) {
    dates.push(new Date(d));
  }
  return dates;
}

// Create a new event (ev undefined) or edit an existing one.
function EventForm({ ev, laterCount = 0, onCancel, onSaved }) {
  const { team, user } = useTeam();
  const editing = Boolean(ev);
  const [form, setForm] = useState({
    type: ev?.event_type ?? "practice",
    title: ev?.title ?? "",
    startsAt: ev ? toLocalInput(ev.starts_at) : "",
    location: ev?.location ?? "",
    description: ev?.description ?? "",
  });
  const [repeat, setRepeat] = useState(false);
  const [until, setUntil] = useState("");
  const [wholeSeries, setWholeSeries] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  // Default the end date to 10 weeks after the first event.
  const turnOnRepeat = (on) => {
    setRepeat(on);
    if (on && !until && form.startsAt) {
      const d = new Date(form.startsAt);
      d.setDate(d.getDate() + 7 * 9);
      setUntil(toLocalInput(d.toISOString()).slice(0, 10));
    }
  };

  const occurrences = repeat && form.startsAt && until ? weeklyDates(form.startsAt, until) : [];

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const fields = {
      title: form.title.trim(),
      event_type: form.type,
      location: form.location.trim(),
      description: form.description.trim(),
    };

    setBusy(true);
    let result;
    if (editing) {
      result = await supabase.rpc("update_event", {
        p_event: ev.id,
        p_title: fields.title,
        p_event_type: fields.event_type,
        // datetime-local is in the officer's local time; store it as UTC.
        p_starts_at: new Date(form.startsAt).toISOString(),
        p_location: fields.location,
        p_description: fields.description,
        p_whole_series: wholeSeries,
      });
    } else if (repeat) {
      if (occurrences.length < 2) {
        setBusy(false);
        return setError("Pick an end date at least a week after the first event.");
      }
      const seriesId = crypto.randomUUID();
      result = await supabase.from("events").insert(
        occurrences.map((d) => ({
          ...fields,
          team_id: team.id,
          created_by: user.id,
          series_id: seriesId,
          starts_at: d.toISOString(),
        }))
      );
    } else {
      result = await supabase.from("events").insert({
        ...fields,
        team_id: team.id,
        created_by: user.id,
        starts_at: new Date(form.startsAt).toISOString(),
      });
    }
    setBusy(false);
    if (result.error) return setError(result.error.message);
    onSaved();
  };

  const placeholders = {
    practice: "e.g. Tuesday practice",
    game: "e.g. vs. Texas A&M",
    social: "e.g. Team dinner",
  };

  return (
    <section className="card">
      <h2>{editing ? "Edit event" : "New event"}</h2>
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
            <span>{repeat ? "First date and time" : "Date and time"}</span>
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

        {!editing && (
          <div className="repeat-box">
            <label className="check">
              <input
                type="checkbox"
                checked={repeat}
                onChange={(e) => turnOnRepeat(e.target.checked)}
              />
              <span>Repeats weekly</span>
            </label>
            {repeat && (
              <div className="repeat-details">
                <label className="field">
                  <span>Until</span>
                  <input
                    type="date"
                    required
                    min={form.startsAt.slice(0, 10) || undefined}
                    value={until}
                    onChange={(e) => setUntil(e.target.value)}
                  />
                </label>
                <p className="muted small">
                  {occurrences.length > 0
                    ? `Creates ${occurrences.length} events, every ${new Date(
                        form.startsAt
                      ).toLocaleDateString(undefined, { weekday: "long" })}${
                        occurrences.length === MAX_WEEKS ? ` (max ${MAX_WEEKS})` : ""
                      }. Members RSVP to each week separately.`
                    : "Pick the first date and an end date."}
                </p>
              </div>
            )}
          </div>
        )}

        <label className="field">
          <span>Description</span>
          <textarea
            rows={3}
            maxLength={5000}
            value={form.description}
            onChange={set("description")}
          />
        </label>

        {editing && ev.series_id && laterCount > 0 && (
          <label className="check repeat-box">
            <input
              type="checkbox"
              checked={wholeSeries}
              onChange={(e) => setWholeSeries(e.target.checked)}
            />
            <span>
              Also update the {laterCount} later {laterCount === 1 ? "event" : "events"} in
              this weekly series. A time or day change moves them all by the same amount.
            </span>
          </label>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : editing ? "Save changes" : "Create event"}
          </button>
          <button type="button" className="secondary" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
