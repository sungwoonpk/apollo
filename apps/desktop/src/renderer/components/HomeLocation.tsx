import React, { useState } from 'react';
import { STRINGS, zoneAbbreviation } from '@apollo/shared';
import { LocationPicker } from './LocationPicker';

export interface HomePlace {
  label: string;
  lat: number;
  lon: number;
  tz: string;
  /** Which country's news Home shows. */
  country?: string;
}

/**
 * The user's location. There is no default: nothing is looked up until they
 * press "Use my location", and they can pick a city themselves instead.
 */
export function HomeLocation({ value, onChange }: { value: HomePlace | null; onChange: (place: HomePlace | null) => void }): React.JSX.Element {
  const p = STRINGS.settings.profile;
  const [step, setStep] = useState<'idle' | 'locating' | 'failed'>('idle');

  const detect = (): void => {
    setStep('locating');
    void window.apollo
      .call('location.detect', {})
      .then((r) => {
        if (r.ok && r.place) {
          onChange(r.place);
          setStep('idle');
        } else setStep('failed');
      })
      .catch(() => setStep('failed'));
  };

  if (value) {
    // The zone sits next to the city: a looked-up city can be a neighbor in the same zone.
    const zone = zoneAbbreviation(value.tz);
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
        <span style={{ fontSize: 'var(--fs-body)', color: 'var(--text-1)' }}>{zone ? `${value.label} (${zone})` : value.label}</span>
        <button type="button" onClick={() => onChange(null)} style={link}>{p.clearHome}</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)', alignItems: 'stretch' }}>
      <button type="button" onClick={detect} disabled={step === 'locating'} style={{ ...pill, alignSelf: 'flex-start' }}>
        {step === 'locating' ? p.locating : p.useMyLocation}
      </button>
      {step === 'failed' ? <span role="alert" style={{ fontSize: 'var(--fs-caption)', color: 'var(--danger)' }}>{p.locateFailed}</span> : null}
      <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{p.orChooseCity}</span>
      <LocationPicker onSelect={(place) => onChange({ label: place.label, lat: place.lat, lon: place.lon, tz: place.tz, ...(place.country ? { country: place.country } : {}) })} />
    </div>
  );
}

const pill: React.CSSProperties = {
  padding: 'var(--sp-2) var(--sp-4)', borderRadius: 999, border: 'none', background: 'var(--accent-soft)',
  color: 'var(--accent)', cursor: 'pointer', fontSize: 'var(--fs-body)', fontFamily: 'var(--font-sans)',
};
const link: React.CSSProperties = {
  border: 'none', background: 'transparent', color: 'var(--accent)', cursor: 'pointer',
  fontSize: 'var(--fs-caption)', fontFamily: 'var(--font-sans)',
};
