import React from 'react';
import { STRINGS } from '@apollo/shared';
import { AccountsTab } from './AccountsTab';
import { SkillsSection } from './SkillsSection';
import { Section } from './TimeFocusTab';
import { PageTitle } from './PageTitle';

/**
 * Connectors and sources, the parts of Apollo the user extends themselves.
 *
 * Deliberately only real things: the Google connector and the news feeds that
 * actually drive the brief. Skills/plugins would need an execution model,
 * permission story, and distribution channel before a screen for them means
 * anything, so they are tracked in HUMAN_TODO rather than shipped as an empty
 * shell that implies capability the app does not have.
 */
export function CustomizeTab(): React.JSX.Element {
  const c = STRINGS.settings.customize;
  return (
    <div>
      <PageTitle title={c.title} info={c.subtitle} />

      <Section title={c.skills} info={c.skillsBody}>
        <SkillsSection />
      </Section>

      <Section title={c.connectors} info={c.connectorsBody}>
        <AccountsTab embedded />
      </Section>
    </div>
  );
}
