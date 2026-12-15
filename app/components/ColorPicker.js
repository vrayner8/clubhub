"use client";

import { TEAM_COLORS } from "../lib/format";

export default function ColorPicker({ value, onChange }) {
  return (
    <div className="swatches" role="radiogroup" aria-label="Team color">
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
      <label className="swatch custom" title="Pick any color">
        <span className="sr-only">Custom color</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}
