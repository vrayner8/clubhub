"use client";

import { useState } from "react";
import { CUSTOM_PREFIX, SPORTS, customKey, sportById } from "../lib/sports";

/**
 * Pick a sport, then check the stats to track.
 * value: { sport: "hockey" | "", statKeys: ["goals", ...] }
 */
export default function StatPicker({ value, onChange }) {
  const [custom, setCustom] = useState("");
  const sport = sportById(value.sport);
  const chosen = new Set(value.statKeys);
  const customKeys = value.statKeys.filter((k) => k.startsWith(CUSTOM_PREFIX));

  const pickSport = (id) => {
    const next = sportById(id);
    // Start with every stat for the new sport checked; keep custom stats.
    onChange({
      sport: id,
      statKeys: [...(next?.stats.map((st) => st.key) || []), ...customKeys],
    });
  };

  const toggle = (key) => {
    const keys = chosen.has(key)
      ? value.statKeys.filter((k) => k !== key)
      : [...value.statKeys, key];
    onChange({ ...value, statKeys: keys });
  };

  const addCustom = () => {
    const label = custom.trim();
    if (!label) return;
    const key = customKey(label);
    if (!chosen.has(key)) onChange({ ...value, statKeys: [...value.statKeys, key] });
    setCustom("");
  };

  return (
    <div className="stack">
      <label className="field">
        <span>Sport</span>
        <select value={value.sport} onChange={(e) => pickSport(e.target.value)}>
          <option value="">Choose a sport…</option>
          {SPORTS.map((sp) => (
            <option key={sp.id} value={sp.id}>
              {sp.name}
            </option>
          ))}
        </select>
      </label>

      {value.sport && (
        <fieldset className="stat-picker">
          <legend>Stats to track</legend>
          <p className="muted small">
            Games played is counted automatically.
            {sport?.stats.length ? " Uncheck any you don't want." : ""}
          </p>
          {sport?.stats.length > 0 && (
            <div className="stat-options">
              {sport.stats.map((st) => (
                <label key={st.key} className="check">
                  <input
                    type="checkbox"
                    checked={chosen.has(st.key)}
                    onChange={() => toggle(st.key)}
                  />
                  <span>
                    {st.label} <span className="muted">({st.abbr})</span>
                    {st.sum && <span className="muted small"> · auto</span>}
                  </span>
                </label>
              ))}
            </div>
          )}

          {customKeys.length > 0 && (
            <div className="chips">
              {customKeys.map((k) => (
                <span key={k} className="chip">
                  {k.slice(CUSTOM_PREFIX.length)}
                  <button
                    type="button"
                    aria-label={`Remove ${k.slice(CUSTOM_PREFIX.length)}`}
                    onClick={() => toggle(k)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="inline-form">
            <input
              aria-label="Add your own stat"
              placeholder="Add your own stat, e.g. Hustle plays"
              maxLength={30}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustom();
                }
              }}
            />
            <button type="button" className="secondary" onClick={addCustom}>
              Add
            </button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
