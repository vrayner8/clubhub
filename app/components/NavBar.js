"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Bell from "./Bell";
import ThemeToggle from "./ThemeToggle";
import { supabase, useMyTeams, useUser } from "../lib/supabase";

export default function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useUser();
  const { teams } = useMyTeams(user?.id);

  const approved = teams.filter((t) => t.status === "approved");
  const currentTeamId = pathname.match(/^\/teams\/([^/]+)/)?.[1] ?? "";

  const logOut = async () => {
    await supabase?.auth.signOut();
    router.push("/");
  };

  const switchTeam = (e) => {
    const id = e.target.value;
    router.push(id ? `/teams/${id}` : "/");
  };

  return (
    <nav className="nav">
      <div className="nav-inner">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            ◆
          </span>
          ClubHub
        </Link>

        {user && approved.length > 0 && (
          <label className="team-switcher">
            <span className="sr-only">Switch team</span>
            <select value={currentTeamId} onChange={switchTeam}>
              <option value="">My Teams</option>
              {approved.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="nav-right">
          {user && <Bell userId={user.id} />}
          <ThemeToggle />
          {!loading &&
            (user ? (
              <>
                <Link
                  href="/profile"
                  className="nav-user"
                  title="Edit your profile"
                >
                  {user.user_metadata?.first_name || "Profile"}
                </Link>
                <button className="secondary small" onClick={logOut}>
                  Log out
                </button>
              </>
            ) : (
              pathname !== "/login" && (
                <Link href="/login" className="button primary small">
                  Log in
                </Link>
              )
            ))}
        </div>
      </div>
    </nav>
  );
}
