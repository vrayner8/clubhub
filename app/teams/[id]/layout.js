"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { TeamContext } from "./TeamContext";
import { fullName, supabase, teamsChanged, useRequireUser } from "../../lib/supabase";
import { teamVars } from "../../lib/format";

export default function TeamLayout({ children }) {
  const { id } = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useRequireUser();

  // "loading" | "ready" | "pending" | "missing"
  const [state, setState] = useState("loading");
  const [team, setTeam] = useState(null);
  const [myRole, setMyRole] = useState(null);
  const [rows, setRows] = useState([]);

  const load = useCallback(async () => {
    if (!user) return;
    const [{ data: teamRow }, { data: mine }] = await Promise.all([
      supabase.from("teams").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("team_members")
        .select("role, status")
        .eq("team_id", id)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);
    if (!teamRow || !mine) {
      setState("missing");
      return;
    }
    setTeam(teamRow);
    setMyRole(mine.role);
    if (mine.status !== "approved") {
      setState("pending");
      return;
    }
    const { data: memberRows } = await supabase
      .from("team_members")
      .select("user_id, role, status, created_at, profiles(first_name, last_name, jersey_number)")
      .eq("team_id", id)
      .order("created_at");
    setRows(memberRows || []);
    setState("ready");
  }, [id, user]);

  useEffect(() => {
    load();
  }, [load]);

  const value = useMemo(() => {
    const members = rows.filter((r) => r.status === "approved");
    const pending = rows.filter((r) => r.status === "pending");
    const names = new Map(rows.map((r) => [r.user_id, fullName(r.profiles)]));
    const jerseys = new Map(rows.map((r) => [r.user_id, r.profiles?.jersey_number ?? null]));
    return {
      team,
      user,
      myRole,
      isOfficer: myRole === "creator" || myRole === "officer",
      isCreator: myRole === "creator",
      members,
      pending,
      nameOf: (uid) => names.get(uid) ?? "Former member",
      jerseyOf: (uid) => jerseys.get(uid) ?? null,
      reload: load,
      setTeam,
    };
  }, [rows, team, user, myRole, load]);

  const leave = async (message) => {
    if (!confirm(message)) return;
    const { error } = await supabase
      .from("team_members")
      .delete()
      .eq("team_id", id)
      .eq("user_id", user.id);
    if (error) return alert(error.message);
    teamsChanged();
    router.push("/");
  };

  if (!user || state === "loading") {
    return <main className="container" aria-busy="true" />;
  }

  if (state === "missing") {
    return (
      <main className="container narrow">
        <section className="card center">
          <h1>Team not found</h1>
          <p className="muted">
            This team doesn&apos;t exist, or you&apos;re not on it.
          </p>
          <Link href="/" className="button primary">
            Back to My Teams
          </Link>
        </section>
      </main>
    );
  }

  const teamStyle = teamVars(team);

  if (state === "pending") {
    return (
      <main className="container narrow team-scope" style={teamStyle}>
        <section className="card center">
          <div className="pending-badge">Waiting for approval</div>
          <h1>{team.name}</h1>
          <p className="muted">
            Your request to join was sent to the team president. You&apos;ll
            get a notification when you&apos;re approved.
          </p>
          <button
            className="secondary"
            onClick={() => leave("Cancel your request to join this team?")}
          >
            Cancel request
          </button>
        </section>
      </main>
    );
  }

  const base = `/teams/${id}`;
  const tabs = [
    [base, "Chat"],
    [`${base}/announcements`, "Announcements"],
    [`${base}/events`, "Events"],
    [`${base}/stats`, "Stats"],
    [`${base}/dues`, "Dues"],
  ];
  if (value.isOfficer) tabs.push([`${base}/roster`, "Roster"]);

  return (
    <TeamContext.Provider value={value}>
      <div className="team-scope" style={teamStyle}>
        <header className="team-banner">
          <div className="team-banner-inner">
            <div>
              <h1>{team.name}</h1>
              <span className="team-banner-sub">
                {value.members.length}{" "}
                {value.members.length === 1 ? "member" : "members"} · You are{" "}
                {{ creator: "the president", officer: "an officer" }[myRole] ??
                  "a member"}
              </span>
            </div>
            {!value.isCreator && (
              <button
                className="banner-button"
                onClick={() => leave(`Leave ${team.name}?`)}
              >
                Leave team
              </button>
            )}
          </div>
          <div className="banner-stripe" aria-hidden="true" />
          <nav className="tabs" aria-label="Team sections">
            {tabs.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className={pathname === href ? "tab active" : "tab"}
                aria-current={pathname === href ? "page" : undefined}
              >
                {label}
                {label === "Roster" && value.isCreator && value.pending.length > 0 && (
                  <span className="tab-count">{value.pending.length}</span>
                )}
              </Link>
            ))}
          </nav>
        </header>
        <main className="container team-main">{children}</main>
      </div>
    </TeamContext.Provider>
  );
}
