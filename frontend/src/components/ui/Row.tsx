import React from 'react';

interface RowProps {
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  showDivider?: boolean;
  className?: string;
}

export const Row: React.FC<RowProps> = ({
  leading,
  title,
  subtitle,
  trailing,
  onClick,
  showDivider = true,
  className = '',
}) => {
  const content = (
    <div
      className={`w-full flex items-center gap-3 py-3 text-left ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
      style={{
        minHeight: 44,
        borderBottom: showDivider ? '1px solid var(--line)' : 'none',
      }}
    >
      {leading && <div className="shrink-0">{leading}</div>}
      <div className="flex-1 min-w-0">
        <div
          className="text-[15px] font-medium leading-snug truncate"
          style={{ color: 'var(--ink)' }}
        >
          {title}
        </div>
        {subtitle && (
          <div
            className="text-[13px] font-normal leading-snug mt-0.5 truncate"
            style={{ color: 'var(--muted)' }}
          >
            {subtitle}
          </div>
        )}
      </div>
      {trailing && <div className="shrink-0 flex items-center gap-2">{trailing}</div>}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left bg-transparent border-0 p-0 cursor-pointer"
      >
        {content}
      </button>
    );
  }
  return content;
};
