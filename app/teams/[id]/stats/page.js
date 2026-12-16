"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useTeam } from "../TeamContext";
import { supabase } from "../../../lib/supabase";
import { formatStat, sportById, statColumns, statValue } from "../../../lib/sports";

// Season totals for every current team member, built from each game's stats.
export default function StatsPage() {
  const { team, members, nameOf, jerseyOf, isCreator } = useTeam();
  const [lines, setLines] = useState(null);
  const [games, setGames] = useState([]);
  const [sort, setSort] = useState({ key: "name", dir: 1 });

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from("game_stats").select("event_id, user_id, stats").eq("team_id", team.id),
      supabase
        .from("events")
        .select("id, team_score, opponent_score")
        .eq("team_id", team.id)
        .eq("event_type", "game")
        .lte("starts_at", new Date().toISOString()),
    ]).then(([{ data: statRows }, { data: gameRows }]) => {
      if (!active) return;
      // Only count games (an officer may have changed an event's type later).
      const gameIds = new Set((gameRows || []).map((g) => g.id));
      setLines((statRows || []).filter((l) => gameIds.has(l.event_id)));
      setGames(gameRows || []);
    });
    return () => {
      active = false;
    };
  }, [team.id]);

  const cols = useMemo(() => statColumns(team), [team]);
  const sport = sportById(team.sport);

  const rows = useMemo(() => {
    if (!lines) return [];
    return members.map((m) => {
      const mine = lines.filter((l) => l.user_id === m.user_id);
      const totals = Object.fromEntries(
        cols.map((c) => [c.key, mine.reduce((sum, l) => sum + statValue(l.stats, c), 0)])
      );
      return {
        id: m.user_id,
        name: nameOf(m.user_id),
        jersey: jerseyOf(m.user_id),
        gp: mine.length,
        totals,
      };
    });
  }, [lines, members, cols, nameOf, jerseyOf]);

  const sorted = [...rows].sort((a, b) => {
    const val = (r) =>
      sort.key === "name"
        ? r.name.toLowerCase()
        : sort.key === "jersey"
          ? Number(r.jersey ?? 9999)
          : sort.key === "gp"
            ? r.gp
            : r.totals[sort.key];
    const av = val(a);
    const bv = val(b);
    if (av < bv) return -sort.dir;
    if (av > bv) return sort.dir;
    return a.name.localeCompare(b.name);
  });

  // Names and jerseys sort A→Z / low→high first; stats sort highest first.
  const sortBy = (key) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: -s.dir }
        : { key, dir: key === "name" || key === "jersey" ? 1 : -1 }
    );

  const header = (key, label, title, className = "num") => (
    <th
      className={className}
      title={title}
      aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
    >
      <button className="sort-button" onClick={() => sortBy(key)}>
        {label}
        {sort.key === key && <span aria-hidden="true">{sort.dir === 1 ? " ▲" : " ▼"}</span>}
      </button>
    </th>
  );

  const scored = games.filter((g) => g.team_score !== null && g.opponent_score !== null);
  const record = {
    w: scored.filter((g) => g.team_score > g.opponent_score).length,
    l: scored.filter((g) => g.team_score < g.opponent_score).length,
    t: scored.filter((g) => g.team_score === g.opponent_score).length,
  };

  return (
    <div className="stack-lg">
      <section className="card stats-summary">
        <div>
          <h2>{sport ? `${sport.name} stats` : "Team stats"}</h2>
          <p className="muted small">
            Totals from every game with results entered. Click a column to sort.
          </p>
        </div>
        {scored.length > 0 && (
          <div className="record" aria-label="Season record">
            <span>
              <strong>{record.w}</strong> W
            </span>
            <span>
              <strong>{record.l}</strong> L
            </span>
            {record.t > 0 && (
              <span>
                <strong>{record.t}</strong> T
              </span>
            )}
          </div>
        )}
      </section>

      {!team.sport && (
        <p className="note">
          {isCreator ? (
            <>
              Pick your sport and the stats to track in{" "}
              <Link href={`/teams/${team.id}/roster`}>Roster &gt; Team settings</Link>.
            </>
          ) : (
            "The team president hasn't chosen which stats to track yet."
          )}
        </p>
      )}

      {lines === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <section className="card flush">
          <div className="table-wrap">
            <table className="stats-table season">
              <thead>
                <tr>
                  {header("jersey", "#", "Jersey number")}
                  {header("name", "Player", "Name", "name-col")}
                  {header("gp", "GP", "Games played")}
                  {cols.map((c) => header(c.key, c.abbr, c.label))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => (
                  <tr key={r.id}>
                    <td className="num muted">{r.jersey ?? ""}</td>
                    <td className="name-col">{r.name}</td>
                    <td className="num">{r.gp}</td>
                    {cols.map((c) => (
                      <td key={c.key} className="num">
                        {formatStat(r.totals[c.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {lines.length === 0 && (
            <p className="muted small table-note">
              No stats yet. Officers can enter them from a past game on the{" "}
              <Link href={`/teams/${team.id}/events`}>Events</Link> tab.
            </p>
          )}
        </section>
      )}

      {cols.length > 0 && (
        <details className="legend">
          <summary>What do the columns mean?</summary>
          <ul>
            <li>
              <strong>GP</strong>: Games played
            </li>
            {cols.map((c) => (
              <li key={c.key}>
                <strong>{c.abbr}</strong>: {c.label}
                {c.sum && " (added up automatically)"}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
