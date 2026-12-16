"use client";

import { createClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

// Keep only "https://<project>.supabase.co", in case the URL was pasted
// with an extra path such as /rest/v1/ (Supabase then rejects every request).
function projectUrl(value) {
  try {
    return value ? new URL(value.trim()).origin : null;
  } catch {
    return null;
  }
}

const url = projectUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

// null when .env.local hasn't been filled in yet; pages show a setup notice.
export const supabase = url && key ? createClient(url, key) : null;

export const isConfigured = supabase !== null;

/**
 * The signed-in user, or null. `loading` is true until Supabase has
 * restored any saved session, so pages don't flash "logged out".
 */
export function useUser() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(isConfigured);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser((prev) =>
        prev?.id === session?.user?.id ? prev : (session?.user ?? null)
      );
      setLoading(false);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return { user, loading };
}

/** Like useUser, but sends logged-out visitors to the login page. */
export function useRequireUser() {
  const { user, loading } = useUser();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isConfigured && !loading && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [user, loading, pathname, router]);

  return { user, loading };
}

/** Tell every useMyTeams() on the page to reload (after creating/joining/leaving). */
export function teamsChanged() {
  window.dispatchEvent(new Event("teams-changed"));
}

/** The signed-in user's teams, including ones still waiting for approval. */
export function useMyTeams(userId) {
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!supabase || !userId) {
      setTeams([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from("team_members")
      .select("role, status, teams(id, name, color, color2, color3, join_code)")
      .eq("user_id", userId)
      .order("created_at");
    setTeams(
      (data || [])
        .filter((row) => row.teams)
        .map((row) => ({ ...row.teams, role: row.role, status: row.status }))
    );
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    load();
    window.addEventListener("teams-changed", load);
    return () => window.removeEventListener("teams-changed", load);
  }, [load]);

  return { teams, loading, reload: load };
}

export function fullName(profile) {
  if (!profile) return "Former member";
  const name = `${profile.first_name || ""} ${profile.last_name || ""}`.trim();
  return name || "Unnamed member";
}
