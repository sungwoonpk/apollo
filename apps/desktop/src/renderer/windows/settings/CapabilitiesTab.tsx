import React from 'react';
import { STRINGS } from '@apollo/shared';
import { VoiceTab } from './VoiceTab';
import { ProactiveTab } from './ProactiveTab';
import { CalendarsTab } from './CalendarsTab';
import { Section } from './TimeFocusTab';
import { PageTitle } from './PageTitle';

/**
 * What Apollo is allowed to do. Voice, proactive nudges, and calendars used to
 * be three sibling tabs, which split one question ("what can it do?") across
 * three places. They are composed here rather than rewritten, so their existing
 * behavior and tests are untouched, each renders with `embedded` so only this
 * page owns the display-size heading.
 */
export function CapabilitiesTab(): React.JSX.Element {
  const c = STRINGS.settings.capabilities;
  return (
    <div>
      <PageTitle title={c.title} info={c.subtitle} />

      <Section title={c.voiceSection}>
        <VoiceTab embedded />
      </Section>

      <Section title={c.proactiveSection} info={STRINGS.settings.proactive.what}>
        <ProactiveTab embedded />
      </Section>

      <Section title={c.calendarSection} info={STRINGS.settings.calendars.subtitle}>
        <CalendarsTab embedded />
      </Section>
    </div>
  );
}
