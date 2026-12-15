"use client";

import { useEffect, useState } from "react";

export default function ThemeToggle() {
  // null until mounted, so the server render and first client render match.
  const [dark, setDark] = useState(null);

  useEffect(() => {
    setDark(document.documentElement.getAttribute("data-theme") === "dark");
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.setAttribute("data-theme", "dark");
    else document.documentElement.removeAttribute("data-theme");
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  };

  return (
    <button
      className="theme-toggle"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      style={{ visibility: dark === null ? "hidden" : "visible" }}
    >
      {dark ? "☀ Light" : "☾ Dark"}
    </button>
  );
}
