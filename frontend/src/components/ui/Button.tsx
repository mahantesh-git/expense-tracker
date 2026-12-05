import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  className = '',
  disabled,
  style,
  ...props
}) => {
  const normalizedVariant =
    variant === 'danger' || variant === 'success'
      ? (variant === 'success' ? 'primary' : 'secondary')
      : variant;

  const baseStyle: React.CSSProperties =
    normalizedVariant === 'primary'
      ? {
          backgroundColor: 'var(--ink)',
          color: 'var(--bg)',
          border: '1px solid var(--ink)',
        }
      : normalizedVariant === 'secondary'
      ? {
          backgroundColor: 'transparent',
          color: 'var(--ink)',
          border: '1px solid var(--line-strong)',
        }
      : {
          backgroundColor: 'transparent',
          color: 'var(--muted)',
          border: '1px solid transparent',
        };

  const minHeight = size === 'lg' ? 48 : 44;
  const padding = size === 'sm' ? '0 12px' : '0 18px';
  const fontSize = normalizedVariant === 'ghost' ? 14 : 15;

  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-semibold transition-opacity cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      style={{
        minHeight,
        padding,
        fontSize,
        borderRadius: 'var(--radius-btn)',
        ...baseStyle,
        ...style,
      }}
      {...props}
    >
      {loading ? (
        <span
          className="inline-block w-4 h-4 rounded-full border-2 animate-spin"
          style={{
            borderColor: 'currentColor',
            borderTopColor: 'transparent',
          }}
        />
      ) : null}
      {children}
    </button>
  );
};
