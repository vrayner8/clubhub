"use client";

// Optional jersey number, 0-999. Leave blank if the sport has no numbers.
export default function JerseyField({ value, onChange }) {
  return (
    <label className="field">
      <span>
        Jersey # <span className="muted small">(optional)</span>
      </span>
      <input
        inputMode="numeric"
        pattern="[0-9]{1,3}"
        maxLength={3}
        placeholder="e.g. 17"
        title="Up to 3 digits"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
      />
    </label>
  );
}
