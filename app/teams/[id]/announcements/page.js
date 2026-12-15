"use client";

import { useCallback, useEffect, useState } from "react";
import { useTeam } from "../TeamContext";
import { supabase } from "../../../lib/supabase";
import { formatDateTime } from "../../../lib/format";

// Officers post, everyone reads.
export default function AnnouncementsPage() {
  const { team, user, isOfficer, nameOf } = useTeam();
  const [items, setItems] = useState(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("announcements")
      .select("*")
      .eq("team_id", team.id)
      .order("created_at", { ascending: false });
    setItems(data || []);
  }, [team.id]);

  useEffect(() => {
    load();
  }, [load]);

  const post = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await supabase.from("announcements").insert({
      team_id: team.id,
      author_id: user.id,
      title: title.trim(),
      body: body.trim(),
    });
    setBusy(false);
    if (error) return setError(error.message);
    setTitle("");
    setBody("");
    load();
  };

  const remove = async (id) => {
    if (!confirm("Delete this announcement?")) return;
    const { error } = await supabase.from("announcements").delete().eq("id", id);
    if (error) return alert(error.message);
    setItems((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <div className="stack-lg">
      {isOfficer && (
        <section className="card">
          <h2>Post an announcement</h2>
          <form onSubmit={post} className="stack">
            <label className="field">
              <span>Title</span>
              <input
                required
                maxLength={150}
                placeholder="e.g. Practice moved to Rec Center Court 3"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Details</span>
              <textarea
                rows={4}
                maxLength={5000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="primary" disabled={busy}>
              {busy ? "Posting…" : "Post to team"}
            </button>
          </form>
        </section>
      )}

      {items === null ? (
        <p className="muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="muted empty">No announcements yet.</p>
      ) : (
        items.map((a) => (
          <article key={a.id} className="card announcement">
            <div className="item-head">
              <h3>{a.title}</h3>
              {isOfficer && (
                <button className="link danger" onClick={() => remove(a.id)}>
                  Delete
                </button>
              )}
            </div>
            <p className="muted small">
              {nameOf(a.author_id)} · {formatDateTime(a.created_at)}
            </p>
            {a.body && <p className="prewrap">{a.body}</p>}
          </article>
        ))
      )}
    </div>
  );
}
