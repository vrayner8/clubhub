// Small display helpers shared by several pages.

export const TEAM_COLORS = [
  "#2563eb", // blue
  "#dc2626", // red
  "#16a34a", // green
  "#ea580c", // orange
  "#7c3aed", // purple
  "#0891b2", // teal
  "#ca8a04", // gold
  "#be185d", // maroon
  "#1e3a8a", // navy
  "#111111", // black
  "#6b7280", // grey
  "#ffffff", // white
];

/**
 * CSS variables for a team's colors. Unset second/third colors fall back
 * so a one-color team looks exactly like before.
 */
export function teamVars(team) {
  const c1 = team?.color || "#2563eb";
  const c2 = team?.color2 || c1;
  const c3 = team?.color3 || team?.color2 || c1;
  return {
    "--team": c1,
    "--team-text": textOn(c1),
    "--team-2": c2,
    "--team-2-text": textOn(c2),
    "--team-3": c3,
  };
}

/** Black or white text, whichever is easier to read on the given color. */
export function textOn(hex) {
  const n = parseInt((hex || "#2563eb").slice(1), 16);
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum =
    0.2126 * channel((n >> 16) & 255) +
    0.7152 * channel((n >> 8) & 255) +
    0.0722 * channel(n & 255);
  return lum > 0.4 ? "#111827" : "#ffffff";
}

/** Only allow http(s) links, so a pasted "javascript:" link can't run code. */
export function safeUrl(value) {
  return value && /^https?:\/\//i.test(value.trim()) ? value.trim() : null;
}

export function formatDateTime(iso) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTime(iso) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

export function timeAgo(iso) {
  const secs = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  if (secs < 604800) return `${Math.floor(secs / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function roleLabel(role) {
  return role === "creator"
    ? "President"
    : role === "officer"
      ? "Officer"
      : "Member";
}
