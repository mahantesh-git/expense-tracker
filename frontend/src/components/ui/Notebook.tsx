import React from 'react';
import { fmtInr } from '../../utils/formatters';

export const HeroMetric: React.FC<{
  label: string;
  amount?: number;
  textOverride?: string;
  color?: string;
  subtitle?: string;
  onClickSubtitle?: () => void;
}> = ({ label, amount = 0, textOverride, color, subtitle, onClickSubtitle }) => (
  <div>
    <p className="text-[14px] font-medium mb-1" style={{ color: 'var(--muted)' }}>
      {label}
    </p>
    <p
      className="tabular font-semibold"
      style={{
        fontSize: 'clamp(40px, 11vw, 52px)',
        lineHeight: 1.05,
        letterSpacing: '-0.03em',
        color: color || 'var(--ink)',
      }}
    >
      {textOverride ?? fmtInr(amount)}
    </p>
    {subtitle && (
      <p
        onClick={onClickSubtitle}
        className={`text-[14px] tabular mt-2 ${onClickSubtitle ? 'cursor-pointer' : ''}`}
        style={{ color: 'var(--muted)' }}
      >
        {subtitle}
      </p>
    )}
  </div>
);

export const SectionHeader: React.FC<{
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  rightSlot?: React.ReactNode;
}> = ({ title, actionLabel, onAction, rightSlot }) => (
  <div className="flex items-center justify-between gap-3" style={{ minHeight: 44 }}>
    <h2 className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
      {title}
    </h2>
    {rightSlot ?? (
      actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="text-[14px] font-medium cursor-pointer bg-transparent border-0 px-1"
          style={{ minHeight: 44, color: 'var(--muted)' }}
        >
          {actionLabel}
        </button>
      ) : null
    )}
  </div>
);

export const ProgressBar: React.FC<{ fraction: number; muted?: boolean }> = ({
  fraction,
  muted = false,
}) => {
  const pct = Math.min(100, Math.max(0, fraction * 100));
  return (
    <div
      style={{
        width: '100%',
        height: 4,
        borderRadius: 2,
        backgroundColor: 'var(--line)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: '100%',
          backgroundColor: muted ? 'var(--line-strong)' : 'var(--ink)',
          transition: 'width 0.25s ease',
        }}
      />
    </div>
  );
};

export const Avatar: React.FC<{ name: string; size?: number }> = ({ name, size = 36 }) => {
  const letter = (name || 'U').trim().charAt(0).toUpperCase() || 'U';
  return (
    <div
      className="rounded-full flex items-center justify-center font-semibold shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.42),
        backgroundColor: 'var(--bg)',
        color: 'var(--ink)',
        border: '1px solid var(--line-strong)',
      }}
    >
      {letter}
    </div>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const label =
    status === 'approved' ? 'Approved' : status === 'rejected' ? 'Rejected' : 'Pending';
  return (
    <span
      className="inline-flex items-center text-[12px] font-medium"
      style={{
        padding: '3px 10px',
        borderRadius: 'var(--radius-chip)',
        border: '1px solid var(--line-strong)',
        color: status === 'approved' ? 'var(--ink)' : 'var(--muted)',
      }}
    >
      {label}
    </span>
  );
};
