import React from 'react';

interface ChipProps {
  label: string;
  selected: boolean;
  onClick: () => void;
  className?: string;
}

export const Chip: React.FC<ChipProps> = ({ label, selected, onClick, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center justify-center font-medium transition-colors cursor-pointer shrink-0 ${className}`}
    style={{
      minHeight: 44,
      padding: '0 16px',
      fontSize: 14,
      borderRadius: 'var(--radius-chip)',
      backgroundColor: selected ? 'var(--ink)' : 'transparent',
      color: selected ? 'var(--bg)' : 'var(--ink)',
      border: `1px solid ${selected ? 'var(--ink)' : 'var(--line-strong)'}`,
    }}
  >
    {label}
  </button>
);
