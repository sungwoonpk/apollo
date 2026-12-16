import React, { useEffect } from 'react';

/** Shared modal shell: dimmed backdrop, Esc closes, centered card. */
export function Modal({ children, onClose, width = 460 }: { children: React.ReactNode; onClose: () => void; width?: number }): React.JSX.Element {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      className="apollo-scrim"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--scrim)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
    >
      <div
        className="apollo-dialog"
        role="dialog"
        aria-modal="true"
        style={{
          width,
          maxWidth: 'calc(100vw - 32px)',
          maxHeight: '86vh',
          overflowY: 'auto',
          overflowX: 'hidden',
          boxSizing: 'border-box',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-card)',
          boxShadow: 'var(--shadow-card)',
          padding: 'var(--sp-5)',
        }}
      >
        {children}
      </div>
    </div>
  );
}
