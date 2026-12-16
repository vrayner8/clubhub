"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import SetupNotice from "./components/SetupNotice";
import TeamColorsPicker from "./components/TeamColorsPicker";
import StatPicker from "./components/StatPicker";
import {
  isConfigured,
  supabase,
  teamsChanged,
  useMyTeams,
  useUser,
} from "./lib/supabase";
import { TEAM_COLORS, roleLabel, teamVars } from "./lib/format";

export default function Home() {
  const { user, loading } = useUser();

  if (!isConfigured) {
    return (
      <main className="container narrow">
        <SetupNotice />
      </main>
    );
  }
  if (loading) return <main className="container" />;
  return user ? <MyTeams user={user} /> : <Landing />;
}

function Landing() {
  return (
    <main className="container">
      <section className="hero">
        <h1>Your club team, all in one place.</h1>
        <p className="hero-sub">
          ClubHub gives university club sports teams a team chat,
          officer announcements, an events schedule with RSVPs, and a quick
          link to pay dues.
        </p>
        <div className="hero-actions">
          <Link href="/login" className="button primary">
            Get started
          </Link>
        </div>
      </section>
      <section className="features">
        {[
          ["Team chat", "Talk with the whole team in one live feed."],
          ["Announcements", "Officers post the important stuff where it won't get buried."],
          ["Events & RSVPs", "See what's coming up and who's going."],
          ["Dues", "One tap to pay, and officers track who's paid."],
        ].map(([title, text]) => (
          <div className="card feature" key={title}>
            <h3>{title}</h3>
            <p className="muted">{text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}

function MyTeams({ user }) {
  const { teams, loading } = useMyTeams(user.id);
  const approved = teams.filter((t) => t.status === "approved");
  const pending = teams.filter((t) => t.status === "pending");

  return (
    <main className="container">
      <header className="page-head">
        <h1>My Teams</h1>
      </header>

      {loading ? (
        <p className="muted">Loading…</p>
      ) : approved.length === 0 && pending.length === 0 ? (
        <p className="muted">
          You&apos;re not on any teams yet. Create one or join with a code
          below.
        </p>
      ) : (
        <div className="team-grid">
          {approved.map((t) => (
            <Link
              key={t.id}
              href={`/teams/${t.id}`}
              className="team-card"
              style={teamVars(t)}
            >
              <strong>{t.name}</strong>
              <span className="team-card-role">{roleLabel(t.role)}</span>
            </Link>
          ))}
          {pending.map((t) => (
            <Link
              key={t.id}
              href={`/teams/${t.id}`}
              className="team-card pending"
            >
              <strong>{t.name}</strong>
              <span className="team-card-role">Waiting for approval</span>
            </Link>
          ))}
        </div>
      )}

      <div className="two-col">
        <CreateTeam />
        <JoinTeam />
      </div>
    </main>
  );
}

function CreateTeam() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [colors, setColors] = useState({ color: TEAM_COLORS[0], color2: "", color3: "" });
  const [sport, setSport] = useState({ sport: "", statKeys: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!sport.sport) return setError("Choose your team's sport.");
    setBusy(true);
    setError("");
    const { data, error } = await supabase.rpc("create_team", {
      p_name: name,
      p_color: colors.color,
      p_color2: colors.color2 || null,
      p_color3: colors.color3 || null,
      p_sport: sport.sport,
      p_stat_keys: sport.statKeys,
    });
    setBusy(false);
    if (error) return setError(error.message);
    teamsChanged();
    router.push(`/teams/${data}/roster`);
  };

  return (
    <section className="card">
      <h2>Create a team</h2>
      <p className="muted">
        For club presidents. You&apos;ll get a code to share with your
        teammates.
      </p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Team name</span>
          <input
            required
            maxLength={80}
            placeholder="e.g. Club Volleyball"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <TeamColorsPicker value={colors} onChange={setColors} name={name} />
        <StatPicker value={sport} onChange={setSport} />
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "Creating…" : "Create team"}
        </button>
      </form>
    </section>
  );
}

function JoinTeam() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const { error } = await supabase.rpc("request_join", { p_code: code });
    setBusy(false);
    if (error) return setError(error.message);
    setCode("");
    setMessage("Request sent! The team president will approve you soon.");
    teamsChanged();
  };

  return (
    <section className="card">
      <h2>Join a team</h2>
      <p className="muted">
        Enter the code your club president shared. They&apos;ll approve your
        request.
      </p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Team code</span>
          <input
            required
            maxLength={10}
            className="code-input"
            placeholder="ABC123"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {message && <p className="success">{message}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Sending…" : "Request to join"}
        </button>
      </form>
    </section>
  );
}
