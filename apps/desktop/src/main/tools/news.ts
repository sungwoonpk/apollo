import { z } from 'zod';
import Parser from 'rss-parser';
import { type ToolDef } from '@apollo/shared';
import { type HttpClient } from '../net/httpClient';
import { type FeedsRepo } from '../db/repos/misc';
import { type LlmClient } from '../agent/llm';

/** One LLM call for all summaries (C7). Returns null on any failure so the tool degrades to snippets. */
export function createLlmSummarizer(llm: LlmClient): (items: Array<{ title: string; snippet: string }>) => Promise<string[] | null> {
  return async (items) => {
    try {
      let streamed = '';
      const res = await llm.stream({
        system:
          'You summarize news items. Reply with only a JSON array of strings: one summary of exactly 2 short sentences per item, in the same order as the input. No markdown, no other text.',
        messages: [{ role: 'user', content: [{ type: 'text', text: JSON.stringify(items) }] }],
        tools: [],
        maxTokens: 1024,
        onText: (t) => {
          streamed += t;
        },
      });
      const raw = res.text || streamed;
      const m = raw.match(/\[[\s\S]*\]/);
      if (!m) return null;
      const arr: unknown = JSON.parse(m[0]);
      return Array.isArray(arr) ? arr.map(String) : null;
    } catch {
      return null;
    }
  };
}

export interface NewsToolDeps {
  http: HttpClient;
  feeds: FeedsRepo;
  /** One LLM call summarizing all items (2 sentences each); null → fall back to feed snippets. */
  summarize?: (items: Array<{ title: string; snippet: string }>) => Promise<string[] | null>;
}

export const DEFAULT_FEEDS: Array<{ url: string; category: string }> = [
  { url: 'https://feeds.apnews.com/rss/apf-topnews', category: 'news' },
  { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', category: 'news' },
  { url: 'https://www.theverge.com/rss/index.xml', category: 'tech' },
  { url: 'https://hnrss.org/frontpage', category: 'tech' },
];

const parser = new Parser();

/** Fetches and parses every feed in parallel; a failing feed is reported, never thrown. */
async function loadFeedItems(
  deps: Pick<NewsToolDeps, 'http'>,
  feeds: Array<{ url: string }>,
): Promise<{ items: FeedItem[]; failures: string[] }> {
  const items: FeedItem[] = [];
  const failures: string[] = [];
  await Promise.all(
    feeds.map(async (f) => {
      try {
        const xml = await deps.http.getText(f.url, { timeoutMs: 8000 });
        const parsed = await parser.parseString(xml);
        const source = parsed.title ?? new URL(f.url).hostname;
        for (const it of parsed.items.slice(0, 15)) {
          if (!it.title || !it.link) continue;
          items.push({
            title: it.title,
            url: it.link,
            source,
            snippet: (it.contentSnippet ?? it.content ?? '').slice(0, 300),
            ts: it.isoDate ? Date.parse(it.isoDate) : 0,
          });
        }
      } catch {
        failures.push(new URL(f.url).hostname);
      }
    }),
  );
  return { items, failures };
}

/** Newest first, one entry per canonical URL, at most `limit`. */
function newestUnique(items: FeedItem[], limit: number): FeedItem[] {
  const seen = new Set<string>();
  return [...items]
    .sort((x, y) => y.ts - x.ts)
    .filter((it) => {
      const c = canonicalUrl(it.url);
      if (seen.has(c)) return false;
      seen.add(c);
      return true;
    })
    .slice(0, limit);
}

/** The topics Home shows, one headline each, in this order. The words are the common ones. */
export const HOME_TOPICS: ReadonlyArray<{ label: string; query: string }> = [
  { label: 'Politics', query: 'politics' },
  { label: 'Business', query: 'business' },
  { label: 'Tech', query: 'technology' },
  { label: 'Sports', query: 'sports' },
  { label: 'Entertainment', query: 'entertainment' },
  { label: 'Health', query: 'health' },
];

export interface Headline {
  title: string;
  source: string;
  url: string;
  /** Which topic this headline stands for (only when the news is about the person's country). */
  topic?: string;
}

/**
 * Today view headlines: title, source and link. No LLM and no summaries, so
 * opening Home costs nothing beyond the feed requests.
 *
 * With a location, Home shows one English headline per topic about that
 * country (Politics, Business, ...). If that comes back empty (offline,
 * blocked), it falls through to the usual feeds, at most `limit` of them.
 */
export async function fetchHeadlines(
  deps: Pick<NewsToolDeps, 'http' | 'feeds'>,
  limit: number,
  country?: string,
): Promise<Headline[]> {
  if (country?.trim()) {
    const perTopic = await Promise.all(
      HOME_TOPICS.map(async (t) => ({ topic: t.label, items: newestUnique((await loadFeedItems(deps, [{ url: topicNewsUrl(country, t.query) }])).items, 5) })),
    );
    // A story that fits two topics is shown once; the later topic takes its next one.
    const used = new Set<string>();
    const found: Headline[] = [];
    for (const { topic, items } of perTopic) {
      const pick = items.find((it) => !used.has(canonicalUrl(it.url)));
      if (!pick) continue;
      used.add(canonicalUrl(pick.url));
      found.push({ ...splitPublisher({ title: pick.title, source: pick.source, url: pick.url }), topic });
    }
    if (found.length > 0) return found;
  }
  const feeds = deps.feeds.list({ enabledOnly: true });
  if (feeds.length === 0) return [];
  const { items } = await loadFeedItems(deps, feeds);
  return newestUnique(items, limit).map(({ title, source, url }) => ({ title, source, url }));
}

/** English headlines about a country from the last day, newest first. */
export function countryNewsUrl(country: string): string {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(`${country.trim()} when:1d`)}&hl=en-US&gl=US&ceid=US:en`;
}

/** English headlines about one topic in a country from the last day, newest first. */
export function topicNewsUrl(country: string, topicQuery: string): string {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(`${country.trim()} ${topicQuery} when:1d`)}&hl=en-US&gl=US&ceid=US:en`;
}

/** The feed puts the publisher at the end of each title: "Headline - Publisher". */
function splitPublisher(h: { title: string; source: string; url: string }): { title: string; source: string; url: string } {
  const i = h.title.lastIndexOf(' - ');
  return i > 0 ? { title: h.title.slice(0, i), source: h.title.slice(i + 3), url: h.url } : h;
}

/** Canonical URL for dedupe: lowercase host, no query/fragment, no trailing slash. */
export function canonicalUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.toLowerCase()}${u.pathname.replace(/\/$/, '')}`;
  } catch {
    return url;
  }
}

interface FeedItem {
  title: string;
  url: string;
  source: string;
  snippet: string;
  ts: number;
}

export function createNewsTool(deps: NewsToolDeps): ToolDef {
  const params = z.object({ category: z.string().optional() });
  const brief: ToolDef<typeof params> = {
    name: 'news.brief',
    tier: 1,
    networked: true,
    description:
      'Fetch and summarize headlines from the user\'s feeds. Optional category filter (e.g. "tech", "news"). Use for "what\'s in the news".',
    params,
    async execute(a) {
      const feeds = deps.feeds.list({ enabledOnly: true, category: a.category });
      if (feeds.length === 0) {
        return { llmText: a.category ? `WARNING no enabled feeds in category "${a.category}".` : 'WARNING no news feeds are configured.' };
      }

      const { items, failures } = await loadFeedItems(deps, feeds);

      if (items.length === 0) {
        return { llmText: `ERROR no feed could be fetched${failures.length ? ` (failed: ${failures.join(', ')})` : ''}.` };
      }

      // dedupe by canonical URL, newest first, top 8 (C7)
      const top = newestUnique(items, 8);

      let summaries: string[] | null = null;
      if (deps.summarize) {
        try {
          summaries = await deps.summarize(top.map((t) => ({ title: t.title, snippet: t.snippet })));
        } catch {
          summaries = null; // degrade to snippets
        }
      }

      const withSummaries = top.map((t, i) => ({
        ...t,
        summary: summaries?.[i]?.trim() || t.snippet.slice(0, 200) || t.title,
      }));

      const warning = failures.length ? ` WARNING could not fetch: ${failures.join(', ')}.` : '';
      return {
        llmText:
          withSummaries.map((t, i) => `${i + 1}. ${t.title} (${t.source}): ${t.summary}`).join('\n') + warning,
        card: {
          kind: 'newsList',
          items: withSummaries.map((t) => ({ title: t.title, source: t.source, url: t.url, summary: t.summary })),
        },
        untrusted: true,
      };
    },
  };
  return brief;
}
