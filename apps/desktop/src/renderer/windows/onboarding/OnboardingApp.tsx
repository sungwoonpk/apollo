import React, { useEffect, useState } from 'react';
import { SignInForm } from '../../components/auth/SignInForm';
import { Toggle } from '../../components/Toggle';
import { STRINGS, type KeyProvider, type AuthStatus } from '@apollo/shared';
import { HomeLocation, type HomePlace } from '../../components/HomeLocation';
import { PermissionButton } from '../../components/PermissionButton';
import { InfoTip } from '../../components/InfoTip';
import { shortcutLabel } from '../../lib/choices';

const KEY_PROVIDERS: Array<{ id: KeyProvider; required: boolean }> = [
  { id: 'anthropic', required: true },
  { id: 'deepgram', required: true },
  { id: 'brave', required: false },
  { id: 'picovoice', required: false },
];

/**
 * First run. Where there are accounts, the first screen is sign-up or sign-in:
 * signing up leads through setup once, and signing in to an account that has
 * been set up closes this window straight into the app (main does that).
 * Continuing without an account asks for a name instead, as does a build with
 * no account service.
 */

export function OnboardingApp(): React.JSX.Element {
  const [step, setStep] = useState(0);
  const [profileName, setProfileName] = useState('');
  const [accounts, setAccounts] = useState<boolean | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  const [guest, setGuest] = useState(false);
  const [triedWithoutName, setTriedWithoutName] = useState(false);

  useEffect(() => {
    void window.apollo.call('settings.get', {}).then((s) => setProfileName(s.profile.name));
    void window.apollo.call('app.mode', {}).then((m) => {
      setAccounts(m.accounts);
      setShowKeys(m.showKeys);
    });
  }, []);

  const finish = (): void => {
    void window.apollo.call('onboarding.finish', {}).then(() => window.close());
  };

  // Nothing is drawn until the first screen is known, so it never swaps under the user.
  if (accounts === null) return <div style={{ height: '100vh', background: 'var(--bg)' }} />;

  const askName = !accounts || guest;
  const steps = [
    accounts ? (
      <AccountStep key="a" onSignedUp={() => { setGuest(false); setStep(1); }} onSkip={() => { setGuest(true); setStep(1); }} />
    ) : (
      <Welcome key="w" />
    ),
    ...(askName ? [<Profile key="pr" onNameChange={setProfileName} showNameError={triedWithoutName && !profileName.trim()} />] : []),
    // With an account there is no profile page, so the location is asked here.
    <Permissions key="p" askLocation={!askName} />,
    // The credentials step is developer setup, not onboarding: keys come from the
    // environment, and a first-run screen listing vendor names is plumbing shown
    // to a user. Revealed only with APOLLO_SHOW_KEYS.
    ...(!accounts && showKeys ? [<Keys key="k" />] : []),
    <WakeWord key="wa" />,
    <AllSet key="t" />,
  ];
  /** The account screen has its own buttons. */
  const ownButtons = accounts && step === 0;

  // The profile page cannot be left without a name.
  const next = (): void => {
    if (askName && step === 1 && !profileName.trim()) {
      setTriedWithoutName(true);
      return;
    }
    setStep(step + 1);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', padding: 'var(--sp-6)', background: 'var(--bg)', color: 'var(--text-1)' }}>
      <div style={{ flex: 1 }}>{steps[step]}</div>
      <div style={{ display: ownButtons ? 'none' : 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--sp-4)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
          <div style={{ display: 'flex', gap: 'var(--sp-1)' }}>
            {steps.map((_, i) => (
              <span key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: i === step ? 'var(--accent)' : 'var(--border)' }} />
            ))}
          </div>
          <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{STRINGS.onboarding.stepIndicator(step + 1, steps.length)}</span>
        </div>
        <div style={{ display: 'flex', gap: 'var(--sp-2)' }}>
          {step > 0 ? (
            <button onClick={() => setStep(step - 1)} style={ghostButton}>
              {STRINGS.onboarding.back}
            </button>
          ) : null}
          {step < steps.length - 1 ? (
            <button onClick={next} style={primaryButton}>
              {STRINGS.onboarding.next}
            </button>
          ) : (
            <button onClick={finish} style={primaryButton}>
              {STRINGS.onboarding.done}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Welcome(): React.JSX.Element {
  return (
    <div style={{ textAlign: 'center', paddingTop: 'var(--sp-5)' }}>
      <div className="apollo-hero-orb" aria-hidden="true" />
      <h1 style={{ fontSize: 28, fontWeight: 700, letterSpacing: -0.4, margin: 'var(--sp-5) 0 var(--sp-3)' }}>{STRINGS.onboarding.welcomeTitle}</h1>
      <p style={{ ...body, maxWidth: 340, margin: '0 auto' }}>{STRINGS.onboarding.welcomeBody}</p>
    </div>
  );
}

/** For a signed-in user, who has no profile page. */
function LocationAsk(): React.JSX.Element {
  const [home, setHome] = useState<HomePlace | null>(null);
  useEffect(() => {
    void window.apollo.call('settings.get', {}).then((s) => setHome(s.profile.homePlace));
  }, []);
  const save = (homePlace: HomePlace | null): void => {
    setHome(homePlace);
    void window.apollo.call('settings.get', {}).then((s) => window.apollo.call('settings.set', { ...s, profile: { ...s.profile, homePlace } }));
  };
  return (
    <div style={{ marginTop: 'var(--sp-4)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 'var(--fs-caption)', color: 'var(--text-2)', marginBottom: 'var(--sp-1)' }}>
        {STRINGS.onboarding.profileHome}
        <InfoTip text={STRINGS.onboarding.profileHomeInfo} align="start" />
      </div>
      <HomeLocation value={home} onChange={save} />
    </div>
  );
}

function Permissions({ askLocation = false }: { askLocation?: boolean } = {}): React.JSX.Element {
  const [mic, setMic] = useState<boolean | null>(null);
  const [ax, setAx] = useState<boolean | null>(null);
  const request = (kind: 'mic' | 'accessibility', set: (v: boolean) => void): void => {
    void window.apollo.call('permissions.request', { kind }).then((r) => set(r.granted));
  };
  return (
    <Panel title={STRINGS.onboarding.permissionsTitle}>
      <p style={body}>{STRINGS.onboarding.permissionsBody}</p>
      <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-3)' }}>
        <PermissionButton label={STRINGS.onboarding.permissionMic} granted={mic} onClick={() => request('mic', setMic)} />
        <PermissionButton label={STRINGS.onboarding.permissionAccessibility} granted={ax} onClick={() => request('accessibility', setAx)} />
      </div>
      {askLocation ? <LocationAsk /> : null}
    </Panel>
  );
}

/**
 * The first screen where there are accounts: create one, or sign in to one.
 * The form is the same one Settings uses, so there is one sign-in implementation.
 * It can be skipped: notes, calendar and timers all work without an account.
 */
function AccountStep({ onSignedUp, onSkip }: { onSignedUp: () => void; onSkip: () => void }): React.JSX.Element {
  const [status, setStatus] = useState<AuthStatus>('signedOut');
  const [email, setEmail] = useState('');
  useEffect(() => {
    void window.apollo.call('auth.status', {}).then((s) => {
      setStatus(s.status);
      setEmail(s.user?.email ?? '');
    });
    return window.apollo.on('auth.state', (s) => {
      setStatus(s.status);
      setEmail(s.user?.email ?? '');
    });
  }, []);
  return (
    <div style={{ maxWidth: 340, margin: '0 auto' }}>
      <div style={{ textAlign: 'center' }}>
        <div className="apollo-hero-orb" aria-hidden="true" style={{ width: 52, height: 52, margin: '0 auto' }} />
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.3, margin: 'var(--sp-3) 0 var(--sp-1)' }}>{STRINGS.onboarding.welcomeTitle}</h1>
        <p style={{ ...body, margin: '0 0 var(--sp-4)' }}>{STRINGS.onboarding.welcomeBody}</p>
      </div>
      {status === 'signedIn' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--sp-3)' }}>
          <p style={body}>{STRINGS.onboarding.signedInAs(email)}</p>
          <button onClick={onSignedUp} style={primaryButton}>{STRINGS.onboarding.next}</button>
        </div>
      ) : (
        <>
          {/* A restored account closes this window from main; anything else carries on with setup. */}
          <SignInForm busy={status === 'signingIn'} initialMode="signUp" welcome onDone={({ restored }) => { if (!restored) onSignedUp(); }} />
          <div style={{ textAlign: 'center', marginTop: 'var(--sp-3)' }}>
            <button onClick={onSkip} style={{ border: 'none', background: 'transparent', color: 'var(--text-3)', cursor: 'pointer', fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)' }}>
              {STRINGS.onboarding.skipAccount}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Keys(): React.JSX.Element {
  const [values, setValues] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Record<string, { ok: boolean; message: string }>>({});

  const saveTest = (p: KeyProvider): void => {
    const v = values[p]?.trim();
    const run = v ? window.apollo.call('keys.set', { provider: p, value: v }).then(() => window.apollo.call('keys.test', { provider: p })) : window.apollo.call('keys.test', { provider: p });
    void run.then((r) => setStatus((s) => ({ ...s, [p]: r })));
  };

  return (
    <Panel title={STRINGS.onboarding.keysTitle}>
      <p style={body}>{STRINGS.onboarding.keysBody}</p>
      {KEY_PROVIDERS.map(({ id, required }) => (
        <div key={id} style={{ marginTop: 'var(--sp-3)' }}>
          <label style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)' }}>
            {STRINGS.settings.keys.providers[id]}{required ? ' *' : ''}
          </label>
          <div style={{ display: 'flex', gap: 'var(--sp-2)', marginTop: 'var(--sp-1)' }}>
            <input
              type="password"
              value={values[id] ?? ''}
              onChange={(e) => setValues((s) => ({ ...s, [id]: e.target.value }))}
              style={{ flex: 1, ...inputStyle }}
            />
            <button onClick={() => saveTest(id)} style={ghostButton}>
              {STRINGS.onboarding.test}
            </button>
          </div>
          {status[id] ? (
            <div style={{ fontSize: 'var(--fs-caption)', color: status[id].ok ? 'var(--success)' : 'var(--danger)', marginTop: 'var(--sp-1)' }}>
              {status[id].message}
            </div>
          ) : null}
        </div>
      ))}
    </Panel>
  );
}

function Profile({ onNameChange, showNameError }: { onNameChange: (name: string) => void; showNameError: boolean }): React.JSX.Element {
  const [name, setName] = useState('');
  const [home, setHome] = useState<HomePlace | null>(null);

  // Load current profile so re-running onboarding shows existing values.
  useEffect(() => {
    void window.apollo.call('settings.get', {}).then((s) => {
      setName(s.profile.name);
      onNameChange(s.profile.name);
      setHome(s.profile.homePlace);
    });
  }, [onNameChange]);

  const persist = (partial: { name?: string; homePlace?: { label: string; lat: number; lon: number; tz: string; country?: string } | null }): void => {
    void window.apollo.call('settings.get', {}).then((s) => {
      void window.apollo.call('settings.set', { ...s, profile: { ...s.profile, ...partial } });
    });
  };

  const onNameEdit = (v: string): void => {
    const next = v.slice(0, 60);
    setName(next);
    onNameChange(next); // clears the error as soon as there is a name
  };

  return (
    <Panel title={STRINGS.onboarding.profileTitle}>
      <label style={{ display: 'block', fontSize: 'var(--fs-caption)', color: 'var(--text-2)', margin: 'var(--sp-3) 0 var(--sp-1)' }}>{STRINGS.onboarding.profileName}</label>
      <input
        value={name}
        onChange={(e) => onNameEdit(e.target.value)}
        onBlur={() => persist({ name })}
        aria-invalid={showNameError}
        style={{ ...inputStyle, width: '100%', boxSizing: 'border-box', ...(showNameError ? { borderColor: 'var(--danger)' } : {}) }}
      />
      {showNameError ? (
        <div role="alert" style={{ fontSize: 'var(--fs-caption)', color: 'var(--danger)', marginTop: 'var(--sp-1)' }}>{STRINGS.onboarding.profileNameMissing}</div>
      ) : null}
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 'var(--fs-caption)', color: 'var(--text-2)', margin: 'var(--sp-3) 0 var(--sp-1)' }}>
        {STRINGS.onboarding.profileHome}
        <InfoTip text={STRINGS.onboarding.profileHomeInfo} align="start" />
      </div>
      <HomeLocation value={home} onChange={(hp) => { setHome(hp); persist({ homePlace: hp }); }} />
    </Panel>
  );
}

function WakeWord(): React.JSX.Element {
  const [enabled, setEnabled] = useState(true);
  const [pttKey, setPttKey] = useState('');

  useEffect(() => {
    void window.apollo.call('settings.get', {}).then((s) => {
      setEnabled(s.wake.enabled);
      setPttKey(shortcutLabel(s.voice.pttHotkey, navigator.platform.toUpperCase().includes('MAC')));
    });
  }, []);

  const persist = (next: boolean): void => {
    setEnabled(next);
    void window.apollo.call('settings.get', {}).then((s) => {
      void window.apollo.call('settings.set', { ...s, wake: { ...s.wake, enabled: next } });
    });
  };

  return (
    <Panel title={STRINGS.onboarding.wakeTitle}>
      <p style={body}>{STRINGS.onboarding.wakeBody(pttKey)}</p>
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: 'var(--sp-3) 0', fontSize: 'var(--fs-body)' }}>
        {STRINGS.onboarding.wakeToggle}
        <Toggle checked={enabled} onChange={persist} ariaLabel={STRINGS.onboarding.wakeToggle} />
      </label>
    </Panel>
  );
}

function AllSet(): React.JSX.Element {
  // Read here, not passed down: the name may have arrived with sign-up a moment ago.
  const [name, setName] = useState('');
  useEffect(() => {
    void window.apollo.call('settings.get', {}).then((s) => setName(s.profile.name.trim()));
  }, []);
  return (
    <div style={{ textAlign: 'center', paddingTop: 'var(--sp-5)' }}>
      <div className="apollo-hero-orb" aria-hidden="true" />
      <h1 style={{ fontSize: 28, fontWeight: 700, letterSpacing: -0.4, margin: 'var(--sp-5) 0 var(--sp-3)' }}>{STRINGS.onboarding.doneTitle(name)}</h1>
      <p style={{ ...body, maxWidth: 340, margin: '0 auto' }}>{STRINGS.onboarding.doneBody}</p>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div>
      <h1 style={{ fontSize: 'var(--fs-display)', margin: '0 0 var(--sp-3)' }}>{title}</h1>
      {children}
    </div>
  );
}

const body: React.CSSProperties = { fontSize: 'var(--fs-body)', color: 'var(--text-2)', lineHeight: 1.5 };
const primaryButton: React.CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 'var(--fs-body)',
  padding: 'var(--sp-2) var(--sp-5)',
  border: 'none',
  borderRadius: 'var(--radius-ctl)',
  background: 'var(--accent)',
  color: '#fff',
  cursor: 'pointer',
};
const ghostButton: React.CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 'var(--fs-body)',
  padding: 'var(--sp-2) var(--sp-4)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-ctl)',
  background: 'var(--surface)',
  color: 'var(--text-1)',
  cursor: 'pointer',
};
const inputStyle: React.CSSProperties = {
  fontFamily: 'var(--font-sans)',
  fontSize: 'var(--fs-body)',
  padding: 'var(--sp-2) var(--sp-3)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-ctl)',
  background: 'var(--surface)',
  color: 'var(--text-1)',
};
