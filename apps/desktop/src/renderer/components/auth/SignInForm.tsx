import React, { useRef, useState } from 'react';
import { CodeBoxes } from './CodeBoxes';
import { DEV_ADMIN, isDevAdminLogin, looksLikeEmail, STRINGS, USERNAME_MAX } from '@apollo/shared';
import { buttonStyle } from '../cards/TimerCard';
import { canSubmit, EMPTY_FORM, errorMessage, forSubmit, validate, type FormMode, type FormValues } from './signInModel';
import { SwapIcon } from '../SwapIcon';
import { InfoTip } from '../InfoTip';
import * as ui from '../../ui/controls';

/**
 * L1.4 sign-in, rendered in Apollo's own UI. Not a browser window and not an
 * embedded web view: a native form whose values go to main over IPC and from
 * there to the Apollo backend over TLS. The password lives in this component's
 * state for the duration of the keystroke-to-submit window and nowhere else,
 * it is never written to settings, never logged, and never sent to any host
 * but the backend.
 */
export function SignInForm({ busy, initialMode = 'signIn', welcome = false, heading = false, subtitle, onDone }: {
  busy: boolean;
  initialMode?: FormMode;
  /** Show the title that names the form: Welcome Back when signing in, Welcome to Apollo when signing up. */
  heading?: boolean;
  /** A line under that title. */
  subtitle?: string;
  /** The first-run layout: no explanation, one wide button. */
  welcome?: boolean;
  /** restored: the account's setup came with the sign-in, so there is nothing left to ask. */
  onDone?: (result: { restored: boolean }) => void;
}): React.JSX.Element {
  const a = STRINGS.settings.account;
  const [mode, setMode] = useState<FormMode>(initialMode);
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [touched, setTouched] = useState<{ name?: boolean; username?: boolean; email?: boolean; password?: boolean; code?: boolean; confirm?: boolean }>({});
  const [failure, setFailure] = useState<string | null>(null);
  // A username the service said is taken, so the message stays on that box until it is changed.
  const [takenUsername, setTakenUsername] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const [sending, setSending] = useState(false); // a forgot-password request is in flight
  const [notice, setNotice] = useState<string | null>(null);
  const working = busy || sending;
  const recovering = mode === 'forgot' || mode === 'code' || mode === 'reset';

  const formRef = useRef<HTMLFormElement>(null);
  // A field's error shows only after the button was pressed with something wrong or missing,
  // never because Tab moved on. Once shown it follows the typing.

  const errors = validate(values, mode);

  const set = (patch: Partial<FormValues>): void => {
    setValues((v) => ({ ...v, ...patch }));
    setFailure(null); // a new keystroke clears the last rejection
  };

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    // Working on Apollo (run from source only): admin / admin signs in to a local account made for it.
    const devAdmin = import.meta.env.DEV && mode === 'signIn' && !working && isDevAdminLogin(values.email, values.password);
    // The button stays pressable, so pressing it early says what is missing.
    if (!devAdmin && !canSubmit(values, mode, working)) {
      setTouched({ name: true, username: true, email: true, password: true, code: true, confirm: true });
      return;
    }
    const { email, username, password, name, code } = devAdmin ? { email: DEV_ADMIN.email, username: '', password: DEV_ADMIN.password, name: '', code: '' } : forSubmit(values);
    if (mode === 'forgot') {
      setSending(true);
      void window.apollo.call('auth.requestPasswordReset', { email }).then((res) => {
        setSending(false);
        if (!res.ok) {
          setFailure(errorMessage(res.error));
          return;
        }
        // The answer is the same whether or not the address has an account, so this says nothing about that.
        goTo('code', { email, notice: a.codeSent });
      });
      return;
    }
    if (mode === 'code') {
      setSending(true);
      void window.apollo.call('auth.verifyResetCode', { email, code }).then((res) => {
        setSending(false);
        if (!res.ok) {
          setFailure(errorMessage(res.error));
          return;
        }
        // The code is right: on to choosing the new password. It is kept for the final step.
        goTo('reset', { email, code });
      });
      return;
    }
    const call =
      mode === 'signUp'
        ? window.apollo.call('auth.signUpWithPassword', { email, username, password, ...(name ? { name } : {}) })
        : mode === 'reset'
          ? window.apollo.call('auth.resetPassword', { email, code, password })
          : window.apollo.call('auth.signInWithPassword', { login: email, password });
    void call.then((res) => {
      if (res.ok) {
        // Drop the credential from memory as soon as it is no longer needed.
        setValues(EMPTY_FORM);
        onDone?.({ restored: 'restored' in res && res.restored === true });
        return;
      }
      // A code that ran out while the new password was being typed: back to asking for one.
      if (mode === 'reset' && res.error === 'invalidCode') {
        goTo('forgot', { email, notice: a.errCodeWrong });
        return;
      }
      if (mode === 'signUp' && res.error === 'usernameTaken') {
        setTakenUsername(username);
        return;
      }
      setFailure(errorMessage(res.error));
    });
  };

  // A fresh code without leaving the code screen.
  const resend = (): void => {
    const email = values.email.trim();
    setSending(true);
    void window.apollo.call('auth.requestPasswordReset', { email }).then((res) => {
      setSending(false);
      setValues((v) => ({ ...v, code: '' }));
      setTouched({});
      if (!res.ok) {
        setFailure(errorMessage(res.error));
        return;
      }
      setFailure(null);
      setNotice(a.codeSent);
    });
  };

  const goTo = (next: FormMode, keep?: { email: string; notice?: string; code?: string }): void => {
    setMode(next);
    // Each form starts empty: what was typed for one is not carried to the other.
    setValues({ ...EMPTY_FORM, email: keep?.email ?? '', code: keep?.code ?? '' });
    setReveal(false);
    setFailure(null);
    setNotice(keep?.notice ?? null);
    setTouched({});
    setTakenUsername(null);
  };
  const switchMode = (): void => goTo(mode === 'signIn' ? 'signUp' : 'signIn');

  const showError = (field: 'name' | 'username' | 'email' | 'password' | 'code' | 'confirm'): string | null => {
    if (field === 'username' && takenUsername !== null && takenUsername === values.username.trim().toLowerCase()) return a.errUsernameTaken;
    return touched[field] && errors[field] ? (errors[field] as string) : null;
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      {heading ? (
        <div style={{ textAlign: 'center', marginBottom: 'var(--sp-4)' }}>
          <h2 style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.3, margin: 0 }}>{mode === 'signUp' ? a.welcomeToApollo : mode === 'forgot' ? a.forgotTitle : mode === 'code' ? a.codeTitle : mode === 'reset' ? a.resetTitle : a.welcomeBack}</h2>
          {/* The tagline belongs to signing in and up; the password steps say only what they are. */}
          {subtitle && !recovering ? <p style={{ margin: 'var(--sp-1) 0 0', fontSize: 'var(--fs-body)', color: 'var(--text-2)' }}>{subtitle}</p> : null}
        </div>
      ) : null}
      {mode === 'signUp' ? (
        <Field label={a.nameLabel} error={showError('name')}>
          <input
            value={values.name}
            onChange={(e) => set({ name: e.target.value })}
            autoComplete="name"
            autoFocus
            aria-invalid={showError('name') ? true : undefined}
            style={{ ...inputStyle, ...(showError('name') ? errorBorder : {}) }}
          />
        </Field>
      ) : null}

      {mode === 'signUp' ? (
        <Field label={a.usernameLabel} error={showError('username')}>
          <input
            value={values.username}
            onChange={(e) => set({ username: e.target.value })}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={USERNAME_MAX}
            aria-invalid={showError('username') ? true : undefined}
            style={{ ...inputStyle, ...(showError('username') ? errorBorder : {}) }}
          />
        </Field>
      ) : null}

      {mode !== 'code' && mode !== 'reset' ? (
      <Field label={mode === 'signIn' ? a.loginLabel : a.emailLabel} error={showError('email')}>
        <input
          // An email or a username when signing in, so not the email-only box.
          type={mode === 'signIn' ? 'text' : 'email'}
          autoCapitalize="none"
          spellCheck={false}
          value={values.email}
          onChange={(e) => set({ email: e.target.value })}
          autoComplete="username"
          autoFocus={mode === 'signIn' || mode === 'forgot'}
          aria-invalid={showError('email') ? true : undefined}
            style={{ ...inputStyle, ...(showError('email') ? errorBorder : {}) }}
        />
      </Field>
      ) : null}

      {notice ? (
        <p role="status" style={{ margin: '0 0 var(--sp-3)', fontSize: 'var(--fs-caption)', color: 'var(--text-2)' }}>{notice}</p>
      ) : null}

      {mode === 'code' ? (
        <>
          <Field label={a.codeLabel} error={showError('code')}>
            <CodeBoxes
              value={values.code}
              invalid={Boolean(showError('code'))}
              onChange={(code) => set({ code })}
              // The last digit sends it, once the new value is in place.
              onComplete={() => window.setTimeout(() => formRef.current?.requestSubmit(), 0)}
            />
          </Field>
          <div style={{ textAlign: 'right', margin: 'calc(-1 * var(--sp-1)) 0 var(--sp-3)', fontSize: 'var(--fs-caption)' }}>
            <button type="button" onMouseDown={keepFocus} onClick={resend} disabled={working} style={plainLinkButton}>
              {a.resendCode}
            </button>
          </div>
        </>
      ) : null}

      {mode !== 'forgot' && mode !== 'code' ? (
      <Field label={mode === 'reset' ? a.newPasswordLabel : a.passwordLabel} info={mode === 'signUp' || mode === 'reset' ? a.passwordHint : undefined} error={showError('password')}>
        <div style={{ position: 'relative', display: 'flex' }}>
          <input
            type={reveal ? 'text' : 'password'}
            value={values.password}
            onChange={(e) => set({ password: e.target.value })}
            autoFocus={mode === 'reset'}
            autoComplete={mode === 'signUp' || mode === 'reset' ? 'new-password' : 'current-password'}
            aria-invalid={showError('password') ? true : undefined}
            style={{ ...inputStyle, flex: 1, paddingRight: 40, ...(showError('password') ? errorBorder : {}) }}
          />
          <button
            type="button"
            onMouseDown={keepFocus}
            onClick={() => setReveal((r) => !r)}
            aria-pressed={reveal}
            aria-label={reveal ? a.hidePassword : a.showPassword}
            title={reveal ? a.hidePassword : a.showPassword}
            style={revealStyle}
          >
            <SwapIcon names={['eye', 'eyeOff']} show={reveal ? 'eyeOff' : 'eye'} />
          </button>
        </div>
      </Field>
      ) : null}

      {mode === 'reset' ? (
        <Field label={a.confirmPasswordLabel} error={showError('confirm')}>
          <input
            type={reveal ? 'text' : 'password'}
            value={values.confirm}
            onChange={(e) => set({ confirm: e.target.value })}
            autoComplete="new-password"
            aria-invalid={showError('confirm') ? true : undefined}
            style={{ ...inputStyle, ...(showError('confirm') ? errorBorder : {}) }}
          />
        </Field>
      ) : null}

      {mode === 'signIn' ? (
        <div style={{ textAlign: 'right', margin: 'calc(-1 * var(--sp-1)) 0 var(--sp-3)', fontSize: 'var(--fs-caption)' }}>
          <button type="button" onMouseDown={keepFocus} onClick={() => goTo('forgot', { email: looksLikeEmail(values.email.trim()) ? values.email.trim() : '' })} style={plainLinkButton}>
            {a.forgotPassword}
          </button>
        </div>
      ) : null}

      {failure ? (
        <div role="alert" style={{ color: 'var(--danger)', fontSize: 'var(--fs-caption)', marginBottom: 'var(--sp-3)' }}>
          {failure}
        </div>
      ) : null}

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', ...(welcome ? { flexDirection: 'column' } : {}) }}>
        <button
          type="submit"
          disabled={working}
          aria-busy={working}
          // While it works, the button itself becomes the progress: a light runs along it
          // (it stays at full color, since a faded button reads as switched off).
          className={working ? 'apollo-busy' : undefined}
          style={{
            ...ui.primaryBtn,
            cursor: working ? 'default' : 'pointer',
            // As wide as Continue with Google below it, in every place the form appears.
            width: '100%',
          }}
        >
          {working ? <span className="apollo-busy-bar" aria-hidden="true" /> : null}
          {submitLabel(mode, working)}
        </button>
      </div>

      {recovering ? (
        <div style={{ textAlign: 'center', marginTop: 'var(--sp-4)', fontSize: 'var(--fs-caption)' }}>
          <button type="button" onMouseDown={keepFocus} onClick={() => goTo('signIn')} style={plainLinkButton}>
            {a.backToSignIn}
          </button>
        </div>
      ) : (
      <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', margin: 'var(--sp-4) 0', color: 'var(--text-3)', fontSize: 'var(--fs-caption)' }}>
        <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
        {a.or}
        <span style={{ flex: 1, height: 1, background: 'var(--border)' }} />
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void window.apollo.call('auth.signIn', {})}
        // Plain text and an outline, not the pale blue pill: that one disappears into the page color.
        style={{ ...buttonStyle, width: '100%', padding: 'var(--sp-2)', fontSize: 'var(--fs-body)', color: 'var(--text-1)', background: 'transparent', border: '1px solid var(--text-3)', cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}
      >
        {a.continueWithGoogle}
      </button>

      <div style={{ textAlign: 'center', marginTop: 'var(--sp-4)', fontSize: 'var(--fs-caption)', color: 'var(--text-2)' }}>
        {mode === 'signUp' ? a.haveAccountText : a.needAccountText}{' '}
        {/* Pressing here must not blur the field being typed in: the blur
            validates it, the error pushes this button down, and the click is lost. */}
        <button type="button" onMouseDown={keepFocus} onClick={switchMode} style={linkButton}>
          {mode === 'signUp' ? a.signInLink : a.signUpLink}
        </button>
      </div>
      </>
      )}
    </form>
  );
}

function submitLabel(mode: FormMode, working: boolean): string {
  const a = STRINGS.settings.account;
  switch (mode) {
    case 'signUp':
      return working ? a.creatingAccount : a.createAccount;
    case 'forgot':
      return working ? a.sendingCode : a.sendCode;
    case 'code':
      return working ? a.checkingCode : a.continueLabel;
    case 'reset':
      return working ? a.resettingPassword : a.resetPassword;
    default:
      return working ? a.signingIn : a.signIn;
  }
}

const keepFocus = (e: React.MouseEvent): void => e.preventDefault();

function Field({ label, info, error, children }: { label: string; info?: string; error?: string | null; children: React.ReactNode }): React.JSX.Element {
  return (
    <label style={{ display: 'block', marginBottom: 'var(--sp-3)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginBottom: 'var(--sp-2)' }}>
        {label}
        {info ? <InfoTip text={info} align="start" /> : null}
      </div>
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
  borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--border)',
  background: 'var(--surface)',
  color: 'var(--text-1)',
  fontSize: 'var(--fs-body)',
  fontFamily: 'var(--font-sans)',
};

const errorBorder: React.CSSProperties = { borderColor: 'var(--danger)' };

const linkButton: React.CSSProperties = { ...ui.linkBtn, textDecoration: 'underline' };

/** The links that only move between steps of recovery: same look, no underline. */
const plainLinkButton: React.CSSProperties = { ...linkButton, textDecoration: 'none' };
