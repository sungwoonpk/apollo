/**
 * Finds a model in Ollama on this computer. Asked every turn, so the answer is
 * kept for a few seconds: starting or stopping Ollama is noticed within that
 * time, without a request to it on every message.
 */
export interface OllamaProbeDeps {
  baseUrl: string;
  /** A model asked for by name; when it is not installed, the first one that is. */
  preferred?: string;
  fetchFn?: typeof fetch;
  clock?: () => number;
  cacheMs?: number;
  timeoutMs?: number;
}

export interface OllamaProbe {
  /** The model to use, or null when Ollama is not running or has no model. */
  model: () => Promise<string | null>;
  /** The last model found, for the adapter to name in its request. */
  current: () => string | null;
}

/** Ollama lists `llama3.2:latest`; a name without a tag means `:latest`. */
function sameModel(a: string, b: string): boolean {
  const norm = (s: string): string => (s.includes(':') ? s : `${s}:latest`);
  return norm(a) === norm(b);
}

export function createOllamaProbe(deps: OllamaProbeDeps): OllamaProbe {
  const fetchFn = deps.fetchFn ?? fetch;
  const clock = deps.clock ?? Date.now;
  const cacheMs = deps.cacheMs ?? 15_000;
  let found: string | null = null;
  let checkedAt = -Infinity;
  let inFlight: Promise<string | null> | null = null;

  async function look(): Promise<string | null> {
    try {
      const res = await fetchFn(`${deps.baseUrl}/api/tags`, { signal: AbortSignal.timeout(deps.timeoutMs ?? 1500) });
      if (!res.ok) return null;
      const body = (await res.json()) as { models?: Array<{ name?: string }> };
      const names = (body.models ?? []).flatMap((m) => (m.name ? [m.name] : []));
      if (deps.preferred) {
        const hit = names.find((n) => sameModel(n, deps.preferred!));
        if (hit) return hit;
      }
      return names[0] ?? null;
    } catch {
      return null;
    }
  }

  return {
    async model() {
      if (clock() - checkedAt < cacheMs) return found;
      inFlight ??= look().then((m) => {
        found = m;
        checkedAt = clock();
        inFlight = null;
        return m;
      });
      return inFlight;
    },
    current: () => found,
  };
}
