import React from 'react';

interface SectionColorPickerProps {
  value: string;
  onChange: (color: string) => void;
  label?: string;
}

const isValidHex = (val: string) => /^#[0-9a-fA-F]{6}$/.test(val);

export const SectionColorPicker: React.FC<SectionColorPickerProps> = ({
  value,
  onChange,
  label = 'Custom colour',
}) => {
  const safePickerColor = isValidHex(value) ? value : '#e03d52';

  return (
    <div className="flex items-center gap-2.5">
      {label && (
        <span className="text-xs font-medium shrink-0" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </span>
      )}
      <label
        className="relative flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors"
        style={{
          background: 'var(--bg-raised)',
          border: '1px solid var(--border)',
        }}
        title="Choose custom colour"
      >
        <span
          className="w-5 h-5 rounded-full shrink-0 border border-white/20"
          style={{ background: safePickerColor }}
        />
        <input
          type="color"
          value={safePickerColor}
          onChange={(e) => onChange(e.target.value)}
          className="sr-only"
          aria-label="Pick custom section colour"
        />
        <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
          Pick
        </span>
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => {
          const next = e.target.value.trim();
          onChange(next.startsWith('#') ? next : `#${next}`);
        }}
        maxLength={7}
        placeholder="#e03d52"
        className="input-field w-24 text-xs font-mono"
        aria-label="Hex colour code"
      />
    </div>
  );
};
