import React, { useState } from 'react';
import { STRINGS } from '@apollo/shared';
import { buttonStyle } from '../cards/TimerCard';
import { canSubmit, EMPTY_FORM, errorMessage, forSubmit, validate, type FormMode, type FormValues } from './signInModel';
import { Icon } from '../Icon';

/**
 * L1.4 sign-in, rendered in Apollo's own UI. Not a browser window and not an
 * embedded web view: a native form whose values go to main over IPC and from
 * there to the Apollo backend over TLS. The password lives in this component's
 * state for the duration of the keystroke-to-submit window and nowhere else,
 * it is never written to settings, never logged, and never sent to any host
 * but the backend.
 */
export function SignInForm({ busy, initialMode = 'signIn', welcome = false, onDone }: {
  busy: boolean;
  initialMode?: FormMode;
  /** The first-run layout: no explanation, one wide button. */
  welcome?: boolean;
  /** restored: the account's setup came with the sign-in, so there is nothing left to ask. */
  onDone?: (result: { restored: boolean }) => void;
}): React.JSX.Element {
  const a = STRINGS.settings.account;
  const [mode, setMode] = useState<FormMode>(initialMode);
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [touched, setTouched] = useState<{ name?: boolean; email?: boolean; password?: boolean }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);

  const errors = validate(values, mode);

  const set = (patch: Partial<FormValues>): void => {
    setValues((v) => ({ ...v, ...patch }));
    setFailure(null); // a new keystroke clears the last rejection
  };

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    // The button stays pressable, so pressing it early says what is missing.
    if (!canSubmit(values, mode, busy)) {
      setTouched({ name: true, email: true, password: true });
      return;
    }
    const { email, password, name } = forSubmit(values);
    const call =
      mode === 'signUp'
        ? window.apollo.call('auth.signUpWithPassword', { email, password, ...(name ? { name } : {}) })
        : window.apollo.call('auth.signInWithPassword', { email, password });
    void call.then((res) => {
      if (res.ok) {
        // Drop the credential from memory as soon as it is no longer needed.
        setValues(EMPTY_FORM);
        onDone?.({ restored: 'restored' in res && res.restored === true });
        return;
      }
      setFailure(errorMessage(res.error));
    });
  };

  const switchMode = (): void => {
    setMode((m) => (m === 'signIn' ? 'signUp' : 'signIn'));
    setFailure(null);
    setTouched({});
  };

  const showError = (field: 'name' | 'email' | 'password'): string | null =>
    touched[field] && errors[field] ? (errors[field] as string) : null;

  return (
    <form onSubmit={submit} noValidate>
      {welcome ? null : (
        <p style={{ color: 'var(--text-2)', fontSize: 'var(--fs-body)', marginBottom: 'var(--sp-4)' }}>
          {mode === 'signUp' ? a.signUpBody : a.signInBody}
        </p>
      )}

      {mode === 'signUp' ? (
        <Field label={a.nameLabel} error={showError('name')}>
          <input
            value={values.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder={a.namePlaceholder}
            autoComplete="name"
            autoFocus
            style={{ ...inputStyle, ...(showError('name') ? errorBorder : {}) }}
          />
        </Field>
      ) : null}

      <Field label={a.emailLabel} error={showError('email')}>
        <input
          type="email"
          value={values.email}
          onChange={(e) => set({ email: e.target.value })}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          placeholder={a.emailPlaceholder}
          autoComplete="username"
          autoFocus={mode === 'signIn'}
          style={{ ...inputStyle, ...(showError('email') ? errorBorder : {}) }}
        />
      </Field>

      <Field label={a.passwordLabel} error={showError('password')}>
        <div style={{ position: 'relative', display: 'flex' }}>
          <input
            type={reveal ? 'text' : 'password'}
            value={values.password}
            onChange={(e) => set({ password: e.target.value })}
            onBlur={() => setTouched((t) => ({ ...t, password: true }))}
            placeholder={a.passwordPlaceholder}
            autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
            style={{ ...inputStyle, flex: 1, paddingRight: 40, ...(showError('password') ? errorBorder : {}) }}
          />
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            aria-pressed={reveal}
            aria-label={reveal ? a.hidePassword : a.showPassword}
            title={reveal ? a.hidePassword : a.showPassword}
            style={revealStyle}
          >
            <Icon name={reveal ? 'eyeOff' : 'eye'} size={16} />
          </button>
        </div>
        {mode === 'signUp' && !showError('password') ? (
          <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)', marginTop: 'var(--sp-1)' }}>{a.passwordHint}</div>
        ) : null}
      </Field>

      {failure ? (
        <div role="alert" style={{ color: 'var(--danger)', fontSize: 'var(--fs-caption)', marginBottom: 'var(--sp-3)' }}>
          {failure}
        </div>
      ) : null}

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', ...(welcome ? { flexDirection: 'column' } : {}) }}>
        <button
          type="submit"
          disabled={busy}
          style={{
            ...buttonStyle,
            background: 'var(--accent)',
            color: '#fff',
            borderColor: 'var(--accent)',
            opacity: busy ? 0.6 : 1,
            cursor: busy ? 'default' : 'pointer',
            ...(welcome ? { width: '100%', padding: 'var(--sp-2)', fontSize: 'var(--fs-body)' } : {}),
          }}
        >
          {busy ? (mode === 'signUp' ? a.creatingAccount : a.signingIn) : mode === 'signUp' ? a.createAccount : a.signIn}
        </button>
        <button type="button" onClick={switchMode} style={linkButton}>
          {mode === 'signUp' ? a.haveAccount : a.needAccount}
        </button>
      </div>
    </form>
  );
}

function Field({ label, error, children }: { label: string; error?: string | null; children: React.ReactNode }): React.JSX.Element {
  return (
    <label style={{ display: 'block', marginBottom: 'var(--sp-3)' }}>
      <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginBottom: 'var(--sp-1)' }}>{label}</div>
      {children}
      {error ? (
        <div role="alert" style={{ fontSize: 'var(--fs-caption)', color: 'var(--danger)', marginTop: 'var(--sp-1)' }}>
          {error}
        </div>
      ) : null}
    </label>
  );
}

const revealStyle: React.CSSProperties = {
  position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', width: 28, height: 28, padding: 0,
  display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', borderRadius: '50%',
  background: 'transparent', color: 'var(--text-2)', cursor: 'pointer',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: 'var(--sp-2)',
  borderRadius: 'var(--radius-ctl)',
  border: '1px solid var(--border)',
  background: 'var(--surface)',
  color: 'var(--text-1)',
  fontSize: 'var(--fs-body)',
  fontFamily: 'var(--font-sans)',
};

const errorBorder: React.CSSProperties = { borderColor: 'var(--danger)' };

const linkButton: React.CSSProperties = {
  border: 'none',
  background: 'transparent',
  color: 'var(--accent)',
  cursor: 'pointer',
  fontSize: 'var(--fs-caption)',
  fontFamily: 'var(--font-sans)',
  padding: 0,
};
