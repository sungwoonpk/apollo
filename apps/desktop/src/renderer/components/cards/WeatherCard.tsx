import React from 'react';
import { fmtDateIso, STRINGS, type WeatherDay, type WeatherNow } from '@apollo/shared';
import { WeatherGlyph } from '../WeatherGlyph';

/** The weather answer: now with its icon, then the next days as icon and high/low, like Home. */
export function WeatherCard({ place, now, days }: { place: string; now: WeatherNow; days: WeatherDay[] }): React.JSX.Element {
  return (
    <div>
      <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-2)' }}>{place}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', margin: 'var(--sp-1) 0 var(--sp-3)' }}>
        <WeatherGlyph condition={now.condition} night={now.night === true} size={30} />
        <span style={{ fontSize: 32, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{now.tempF}°</span>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ color: 'var(--text-2)' }}>{now.condition}</span>
          <span style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{STRINGS.cards.feelsLike(now.feelsF)}</span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 'var(--sp-4)' }}>
        {days.slice(0, 4).map((d) => (
          <div key={d.dateIso} title={d.condition} style={{ textAlign: 'center', minWidth: 48, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div style={{ fontSize: 'var(--fs-caption)', color: 'var(--text-3)' }}>{fmtDateIso(d.dateIso, 'weekday-short')}</div>
            <span style={{ color: 'var(--text-2)', display: 'flex' }}>
              <WeatherGlyph condition={d.condition} size={20} />
            </span>
            <div style={{ fontSize: 'var(--fs-caption)', fontVariantNumeric: 'tabular-nums' }}>
              {d.hiF}° <span style={{ color: 'var(--text-3)' }}>{d.loF}°</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
