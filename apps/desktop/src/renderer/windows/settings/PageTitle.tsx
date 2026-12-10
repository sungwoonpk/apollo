import React from 'react';
import { InfoTip } from '../../components/InfoTip';

/** A settings page heading. What the page is about sits behind the "i". */
export function PageTitle({ title, info }: { title: string; info: string }): React.JSX.Element {
  return (
    <h2 style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 'var(--fs-display)', margin: '0 0 var(--sp-4)' }}>
      {title}
      <InfoTip text={info} align="start" />
    </h2>
  );
}
