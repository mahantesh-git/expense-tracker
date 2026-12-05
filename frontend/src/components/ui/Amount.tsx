import React from 'react';
import { fmtInr, fmtSignedInr } from '../../utils/formatters';

export type AmountTone = 'neutral' | 'positive' | 'negative';

interface AmountProps {
  amount: number;
  signed?: boolean;
  tone?: AmountTone;
  decimals?: 0 | 2;
  className?: string;
  style?: React.CSSProperties;
}

export const Amount: React.FC<AmountProps> = ({
  amount,
  signed = false,
  tone = 'neutral',
  decimals = 2,
  className = '',
  style,
}) => {
  const color =
    tone === 'positive'
      ? 'var(--positive)'
      : tone === 'negative'
      ? 'var(--negative)'
      : 'var(--ink)';

  return (
    <span
      className={`tabular font-semibold ${className}`}
      style={{ color, ...style }}
    >
      {signed ? fmtSignedInr(amount, decimals) : fmtInr(amount, decimals)}
    </span>
  );
};
