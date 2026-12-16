"use client";

import ColorPicker from "./ColorPicker";
import { teamVars } from "../lib/format";

/**
 * Up to three team colors with a live preview of the team banner.
 * value: { color: "#dc2626", color2: "#111111" | "", color3: "#6b7280" | "" }
 */
export default function TeamColorsPicker({ value, onChange, name }) {
  const set = (key) => (c) => onChange({ ...value, [key]: c });

  return (
    <div className="stack team-colors">
      <div className="field">
        <span>Main color</span>
        <small className="muted">Banner and buttons.</small>
        <ColorPicker label="Main color" value={value.color} onChange={set("color")} />
      </div>
      <div className="field">
        <span>
          Second color <span className="muted small">(optional)</span>
        </span>
        <small className="muted">Tab bar and officer badges.</small>
        <ColorPicker label="Second color" allowNone value={value.color2} onChange={set("color2")} />
      </div>
      <div className="field">
        <span>
          Third color <span className="muted small">(optional)</span>
        </span>
        <small className="muted">Stripe across the banner.</small>
        <ColorPicker label="Third color" allowNone value={value.color3} onChange={set("color3")} />
      </div>

      <div className="field">
        <span>Preview</span>
        <div className="banner-preview" style={teamVars(value)} aria-hidden="true">
          <div className="banner-preview-top">
            <strong>{name?.trim() || "Your Team"}</strong>
            <span className="preview-button">Button</span>
          </div>
          <div className="banner-stripe" />
          <div className="banner-preview-tabs">
            <span className="active">Chat</span>
            <span>Events</span>
            <span>Stats</span>
            <span className="pill role-officer">Officer</span>
          </div>
        </div>
      </div>
    </div>
  );
}
