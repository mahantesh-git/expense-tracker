import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input: React.FC<InputProps> = ({ label, error, className = '', ...props }) => (
  <div className="w-full">
    {label && (
      <label
        className="block text-[13px] font-medium mb-1.5"
        style={{ color: 'var(--muted)' }}
      >
        {label}
      </label>
    )}
    <input className={`nb-input ${className}`} {...props} />
    {error && (
      <p className="text-[12px] mt-1" style={{ color: 'var(--ink)' }}>
        {error}
      </p>
    )}
  </div>
);
