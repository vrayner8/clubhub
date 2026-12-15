"use client";

import { useEffect, useRef, useState } from "react";
import { useTeam } from "./TeamContext";
import { supabase } from "../../lib/supabase";
import { formatTime } from "../../lib/format";

// Team chat: one live feed everyone on the team can post in.
export default function ChatPage() {
  const { team, user, nameOf } = useTeam();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const listRef = useRef(null);

  const add = (msg) =>
    setMessages((prev) =>
      prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
    );

  useEffect(() => {
    let active = true;
    supabase
      .from("messages")
      .select("id, user_id, body, created_at")
      .eq("team_id", team.id)
      .order("created_at", { ascending: false })
      .limit(200)
      .then(({ data }) => {
        if (!active) return;
        setMessages((data || []).reverse());
        setLoading(false);
      });

    const channel = supabase
      .channel(`chat-${team.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `team_id=eq.${team.id}`,
        },
        (payload) => add(payload.new)
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [team.id]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setError("");
    setText("");
    const { data, error } = await supabase
      .from("messages")
      .insert({ team_id: team.id, user_id: user.id, body })
      .select("id, user_id, body, created_at")
      .single();
    if (error) {
      setText(body);
      return setError(error.message);
    }
    add(data);
  };

  return (
    <section className="card chat">
      <div className="chat-list" ref={listRef}>
        {loading ? (
          <p className="muted center">Loading messages…</p>
        ) : messages.length === 0 ? (
          <p className="muted center">No messages yet. Say hi to the team!</p>
        ) : (
          messages.map((m, i) => {
            const mine = m.user_id === user.id;
            const prev = messages[i - 1];
            const showName =
              !prev ||
              prev.user_id !== m.user_id ||
              new Date(m.created_at) - new Date(prev.created_at) > 5 * 60 * 1000;
            return (
              <div key={m.id} className={mine ? "msg mine" : "msg"}>
                {showName && (
                  <div className="msg-meta">
                    <strong>{mine ? "You" : nameOf(m.user_id)}</strong>
                    <span className="muted">{formatTime(m.created_at)}</span>
                  </div>
                )}
                <div className="msg-body">{m.body}</div>
              </div>
            );
          })
        )}
      </div>
      <form onSubmit={send} className="chat-form">
        <input
          aria-label="Message"
          placeholder="Message the team…"
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="primary" disabled={!text.trim()}>
          Send
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
