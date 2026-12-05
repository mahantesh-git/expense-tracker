import React from 'react';
import { X } from 'lucide-react';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

export const Sheet: React.FC<SheetProps> = ({ open, onClose, title, children }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ backgroundColor: 'rgba(27, 26, 23, 0.45)' }}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg)',
          color: 'var(--ink)',
          borderTop: '1px solid var(--line-strong)',
          borderLeft: '1px solid var(--line)',
          borderRight: '1px solid var(--line)',
          borderRadius: 'var(--radius-sheet) var(--radius-sheet) 0 0',
          padding: '12px var(--page-pad) 24px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center mb-3 sm:hidden">
          <div
            style={{
              width: 36,
              height: 4,
              borderRadius: 2,
              backgroundColor: 'var(--line-strong)',
            }}
          />
        </div>
        {title && (
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[18px] font-semibold" style={{ color: 'var(--ink)' }}>
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex items-center justify-center cursor-pointer"
              style={{
                minWidth: 44,
                minHeight: 44,
                color: 'var(--muted)',
                background: 'transparent',
                border: 'none',
              }}
            >
              <X size={18} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
};
