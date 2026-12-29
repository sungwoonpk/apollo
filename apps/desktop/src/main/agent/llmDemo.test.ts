import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { createDemoLlm } from './llmDemo';
import type { LlmStreamRequest } from './llm';

const NOW = DateTime.fromISO('2026-11-08T15:00:00');

// A chat turn always carries the tool list; a request without one is a background job.
const TOOLS = [{ name: 'note.save', description: '', input_schema: {} }];

function req(text: string): LlmStreamRequest {
  return { system: '', tools: TOOLS, messages: [{ role: 'user', content: [{ type: 'text', text }] }] } as unknown as LlmStreamRequest;
}

async function run(text: string) {
  return createDemoLlm(() => NOW).stream({ ...req(text), onText: () => {} } as LlmStreamRequest);
}

describe('demo assistant', () => {
  it('creates an event with a title, a time and a one hour length', async () => {
    const r = await run('Schedule team standup tomorrow at 9am');
    expect(r.toolUses[0]).toMatchObject({
      name: 'calendar.create',
      input: { title: 'Team standup', startIso: '2026-11-09T09:00:00', endIso: '2026-11-09T10:00:00' },
    });
  });

  it('rolls a reminder to tomorrow when the time has passed today', async () => {
    const r = await run('Remind me to call mom at 9am');
    expect(r.toolUses[0]).toMatchObject({ name: 'reminder.create', input: { text: 'Call mom', dueIso: '2026-11-09T09:00:00' } });
  });

  it('saves notes and list items', async () => {
    expect((await run('note: ideas for the demo')).toolUses[0]?.name).toBe('note.save');
    expect((await run('add milk to my shopping list')).toolUses[0]).toMatchObject({
      name: 'note.appendChecklistItem',
      input: { item: 'milk' },
    });
  });

  it('lists the calendar for a question about the day', async () => {
    const r = await run("What's on my calendar tomorrow?");
    expect(r.toolUses[0]?.name).toBe('calendar.list');
  });

  it('routes math, conversions and world clocks to the utility tools', async () => {
    expect((await run("What's 15% of 240?")).toolUses[0]).toMatchObject({ name: 'math.calculate', input: { expression: '15% of 240' } });
    expect((await run('Convert 5 miles to km')).toolUses[0]).toMatchObject({ name: 'convert.units', input: { value: 5, from: 'miles', to: 'km' } });
    expect((await run('What time is it in Tokyo?')).toolUses[0]).toMatchObject({ name: 'time.world', input: { place: 'Tokyo' } });
  });

  it('says it is a demo for anything else', async () => {
    const r = await run('Write me a poem');
    expect(r.toolUses).toHaveLength(0);
    expect(r.text).toContain('demo mode');
  });

  it('does not read out notes the tool wrote for the model', async () => {
    const r = await createDemoLlm(() => NOW).stream({
      system: '',
      tools: TOOLS,
      messages: [
        { role: 'assistant', content: [{ type: 'tool_use', id: 'rule_t', name: 'calendar.create', input: {} }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'rule_t', content: 'Created "Standup" Sun 9:00 AM. WARNING start time is in the past.' }] },
      ],
      onText: () => {},
    } as unknown as LlmStreamRequest);
    expect(r.text).toBe('Done. Created "Standup" Sun 9:00 AM.');
  });
});
