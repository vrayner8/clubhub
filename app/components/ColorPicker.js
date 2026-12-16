"use client";

import { TEAM_COLORS } from "../lib/format";

// value is a "#rrggbb" string, or "" for "none" when allowNone is set.
export default function ColorPicker({ value, onChange, allowNone = false, label = "Team color" }) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {allowNone && (
        <button
          type="button"
          role="radio"
          aria-checked={!value}
          aria-label="None"
          title="None"
          className={!value ? "swatch none selected" : "swatch none"}
          onClick={() => onChange("")}
        />
      )}
      {TEAM_COLORS.map((c) => (
        <button
          type="button"
          key={c}
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          className={value === c ? "swatch selected" : "swatch"}
          style={{ background: c }}
          onClick={() => onChange(c)}
        />
      ))}
      <label
        className={
          value && !TEAM_COLORS.includes(value) ? "swatch custom selected" : "swatch custom"
        }
        title="Pick any color"
      >
        <span className="sr-only">Custom color</span>
        <input
          type="color"
          value={value || "#888888"}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}
