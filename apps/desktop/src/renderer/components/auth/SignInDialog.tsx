import React, { useEffect, useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { Icon } from '../Icon';
import { InfoTip } from '../InfoTip';
import { SignInForm } from './SignInForm';

type AuthStatus = 'signedOut' | 'signingIn' | 'signedIn';

/**
 * Sign in without leaving the window you are in. A small sheet over the
 * current screen: it closes by itself once the account is signed in, and with
 * Escape, the close button or a click outside it.
 */
export function SignInDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const a = STRINGS.settings.account;
  const [status, setStatus] = useState<AuthStatus>('signedOut');

  useEffect(() => {
    void window.apollo.call('auth.status', {}).then((s) => setStatus(s.status));
    return window.apollo.on('auth.state', (s) => setStatus(s.status));
  }, []);

  useEffect(() => {
    if (status === 'signedIn') onClose();
  }, [status, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300 }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={a.title}
        style={{ width: 380, maxWidth: 'calc(100vw - 32px)', maxHeight: '90vh', overflowY: 'auto', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-card)', padding: 'var(--sp-5)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--sp-4)' }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-1)', fontSize: 'var(--fs-title)', margin: 0 }}>
            {a.title}
            <InfoTip text={a.signInBody} align="start" />
          </h2>
          <button className="apollo-x" onClick={onClose} aria-label="Close" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-3)' }}>
            <Icon name="close" size={14} />
          </button>
        </div>
        <SignInForm busy={status === 'signingIn'} />
      </div>
    </div>
  );
}
