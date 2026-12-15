"use client";

import { useCallback, useEffect, useState } from "react";
import { useTeam } from "../TeamContext";
import { supabase } from "../../../lib/supabase";
import { formatDateTime } from "../../../lib/format";

const ANSWERS = [
  ["going", "Going"],
  ["maybe", "Maybe"],
  ["not_going", "Not going"],
];

export default function EventsPage() {
  const { team, user, isOfficer, nameOf } = useTeam();
  const [events, setEvents] = useState(null);
  const [rsvps, setRsvps] = useState([]);
  const [showPast, setShowPast] = useState(false);

  const load = useCallback(async () => {
    const { data: eventRows } = await supabase
      .from("events")
      .select("*")
      .eq("team_id", team.id)
      .order("starts_at");
    const ids = (eventRows || []).map((e) => e.id);
    const { data: rsvpRows } = ids.length
      ? await supabase
          .from("rsvps")
          .select("event_id, user_id, status")
          .in("event_id", ids)
      : { data: [] };
    setEvents(eventRows || []);
    setRsvps(rsvpRows || []);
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
    if (!confirm("Delete this event and its RSVPs?")) return;
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) return alert(error.message);
    setEvents((prev) => prev.filter((e) => e.id !== id));
  };

  // Events stay under "Upcoming" until 3 hours after they start.
  const cutoff = Date.now() - 3 * 60 * 60 * 1000;
  const upcoming = (events || []).filter((e) => new Date(e.starts_at) >= cutoff);
  const past = (events || [])
    .filter((e) => new Date(e.starts_at) < cutoff)
    .reverse();

  const renderEvent = (ev) => {
    const forEvent = rsvps.filter((r) => r.event_id === ev.id);
    const mine = forEvent.find((r) => r.user_id === user.id)?.status;
    return (
      <article key={ev.id} className="card event">
        <div className="item-head">
          <div>
            <div className="event-date">{formatDateTime(ev.starts_at)}</div>
            <h3>{ev.title}</h3>
          </div>
          {isOfficer && (
            <button className="link danger" onClick={() => remove(ev.id)}>
              Delete
            </button>
          )}
        </div>
        {ev.location && <p className="event-location">📍 {ev.location}</p>}
        {ev.description && <p className="prewrap">{ev.description}</p>}

        <div className="rsvp-buttons" role="group" aria-label="Your RSVP">
          {ANSWERS.map(([value, label]) => (
            <button
              key={value}
              className={mine === value ? "rsvp selected" : "rsvp"}
              aria-pressed={mine === value}
              onClick={() => answer(ev.id, value)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="rsvp-lists">
          {ANSWERS.map(([value, label]) => {
            const people = forEvent.filter((r) => r.status === value);
            return (
              <div key={value} className="rsvp-list">
                <strong>
                  {label} ({people.length})
                </strong>
                {people.length === 0 ? (
                  <span className="muted small">No one yet</span>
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
      </article>
    );
  };

  return (
    <div className="stack-lg">
      {isOfficer && <NewEvent teamId={team.id} userId={user.id} onCreated={load} />}

      <h2 className="section-title">Upcoming</h2>
      {events === null ? (
        <p className="muted">Loading…</p>
      ) : upcoming.length === 0 ? (
        <p className="muted empty">No upcoming events.</p>
      ) : (
        upcoming.map(renderEvent)
      )}

      {past.length > 0 && (
        <>
          <button className="link" onClick={() => setShowPast(!showPast)}>
            {showPast ? "Hide past events" : `Show past events (${past.length})`}
          </button>
          {showPast && past.map(renderEvent)}
        </>
      )}
    </div>
  );
}

function NewEvent({ teamId, userId, onCreated }) {
  const empty = { title: "", startsAt: "", location: "", description: "" };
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

  return (
    <section className="card">
      <h2>New event</h2>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Title</span>
          <input
            required
            maxLength={150}
            placeholder="e.g. Practice, or Home game vs. Texas A&M"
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
