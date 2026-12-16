import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { hashPassword, normalizeEmail, validatePassword, verifyPassword } from './lib/password';
import {
  accountSetupSchema,
  availableModels,
  encodeSse,
  emailSchema,
  entitlementsSchema,
  llmRequestSchema,
  looksLikeEmail,
  normalizeUsername,
  resolveModelChoice,
  isReservedUsername,
  usernameSchema,
  type Entitlements,
  type LlmProviderId,
  type LlmSseEvent,
} from '@apollo/shared';
import { createAuth, ACCESS_TTL_SEC, type Auth } from './lib/auth';
import { type LlmProvider, type SearchProvider, type SttProvider } from './lib/providers';
import { type Mailer } from './lib/mailer';
import { EmailTakenError, UsernameTakenError, periodResetIso, type Store, type User } from './store/store';

/**
 * L0.1 Apollo backend: auth, inference proxying, metering, and what has to be
 * on a server to follow a person between computers (their settings).
 * Conversations are never stored, and no content is
 * logged. Providers and the store are injected so the suite runs offline.
 */
export interface IdentityProvider {
  /** Exchanges an OIDC authorization code (+PKCE verifier) for verified claims. */
  exchangeCode(input: { code: string; codeVerifier: string; redirectUri: string }): Promise<{ subject: string; name: string; email: string }>;
  /** Best-effort revocation at the identity provider on logout. */
  revoke?(subject: string): Promise<void>;
}

export interface ServerDeps {
  store: Store;
  identity: IdentityProvider;
  /** The default (Anthropic) provider; every deployment has one. */
  llm: LlmProvider;
  /** Optional additional providers; a request naming an absent one gets a
   *  typed 400, and /v1/models simply omits it. */
  llmProviders?: Partial<Record<LlmProviderId, LlmProvider>>;
  stt: SttProvider;
  search: SearchProvider;
  sessionSecret: Uint8Array;
  /** Sends the forgotten-password code. Without one, the request is accepted and nothing is sent. */
  mailer?: Mailer;
  now?: () => number;
  logger?: boolean;
}

const PLAN_LIMITS: Record<string, Entitlements['limits']> = {
  free: { monthlyTurns: 200, maxTokensPerTurn: 2048 },
  pro: { monthlyTurns: 10_000, maxTokensPerTurn: 8192 },
};

function limitsFor(plan: string): Entitlements['limits'] {
  return PLAN_LIMITS[plan] ?? PLAN_LIMITS['free']!;
}

export function buildServer(deps: ServerDeps): FastifyInstance {
  const now = deps.now ?? Date.now;
  const auth: Auth = createAuth(deps.sessionSecret, now);
  const app = Fastify({
    logger: deps.logger
      ? {
          // L6: never log content or credentials.
          redact: { paths: ['req.headers.authorization', 'req.body.system', 'req.body.messages', 'req.body.profile', 'req.body.skills', 'req.body.chat', '*.refreshToken', '*.accessToken', '*.token'], remove: true },
        }
      : false,
  });

  // L6 standard web hardening headers (helmet-class, hand-rolled to avoid a dep).
  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
    reply.header('strict-transport-security', 'max-age=63072000; includeSubDomains');
    return payload;
  });

  /** Authenticates a request from the bearer session JWT. 401 on any failure. */
  async function requireUser(req: FastifyRequest, reply: FastifyReply): Promise<User | null> {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      void reply.code(401).send({ error: 'unauthorized' });
      return null;
    }
    try {
      const claims = await auth.verifyAccessToken(header.slice(7));
      const user = await deps.store.getUser(claims.sub);
      if (!user) {
        void reply.code(401).send({ error: 'unauthorized' });
        return null;
      }
      return user;
    } catch {
      void reply.code(401).send({ error: 'unauthorized' });
      return null;
    }
  }

  /** L0.1 quota: typed 429 with a reset time the client renders as friendly copy. */
  async function checkQuota(user: User, reply: FastifyReply): Promise<boolean> {
    const limit = limitsFor(user.plan).monthlyTurns;
    const usage = await deps.store.getUsage(user.id, limit, now());
    if (usage.used >= limit) {
      void reply.code(429).send({ error: 'quota_exceeded', used: usage.used, limit, resetIso: usage.resetIso });
      return false;
    }
    return true;
  }

  // ---- Auth ----

  const exchangeBody = z.object({
    code: z.string().min(1),
    codeVerifier: z.string().min(43).max(128), // RFC 7636 verifier length
    redirectUri: z.string().url(),
  });

  app.post('/auth/token', async (req, reply) => {
    const parsed = exchangeBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    let claims;
    try {
      claims = await deps.identity.exchangeCode(parsed.data);
    } catch {
      return reply.code(401).send({ error: 'invalid_grant' });
    }
    const user = await deps.store.upsertUserBySubject(claims);
    const accessToken = await auth.signAccessToken(user);
    const refreshToken = await auth.issueRefreshToken(deps.store, user.id);
    return reply.send({
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TTL_SEC,
      user: { id: user.id, name: user.name, email: user.email, plan: user.plan },
    });
  });

  /**
   * A real scrypt record for a random password. Verifying against this when the
   * account does not exist makes the failure path cost the same as a wrong
   * password, so timing does not disclose which addresses are registered.
   */
  let decoyHash: Promise<string> | null = null;
  const decoy = (): Promise<string> => (decoyHash ??= hashPassword(randomUUID()));

  // ---- L1.4 in-app password sign-in ----
  //
  // The desktop app posts credentials here from its own native form. Two
  // properties matter and are tested: responses never reveal whether an email
  // is registered, and repeated failures for one email are throttled so a
  // stolen password list cannot be replayed at speed.

  const signupBody = z.object({
    email: emailSchema,
    username: usernameSchema,
    password: z.string().min(1).max(200),
    name: z.string().min(1).max(80).optional(),
  });
  // Signing in takes the email or the username in `login`. `email` is the older name for the same box.
  const loginBody = z
    .object({
      login: z.string().trim().min(1).max(254).optional(),
      email: z.string().trim().min(1).max(254).optional(),
      password: z.string().min(1).max(200),
    })
    .refine((b) => b.login !== undefined || b.email !== undefined);

  /**
   * Failed-attempt counters, keyed by the normalized email or username typed, and
   * (once the account is found) by the account itself, so the email and the
   * username of one account share a single budget and a reset clears all of them.
   */
  const attempts = new Map<string, { count: number; until: number }>();
  /** The same counters per account id. Apart from `attempts` so no typed login can ever land on an account's key. */
  const accountAttempts = new Map<string, { count: number; until: number }>();
  const MAX_ATTEMPTS = 8;
  const LOCKOUT_MS = 15 * 60_000;

  function throttled(email: string, book = attempts): boolean {
    const rec = book.get(email);
    if (!rec) return false;
    if (now() > rec.until) {
      book.delete(email);
      return false;
    }
    return rec.count >= MAX_ATTEMPTS;
  }

  function noteFailure(email: string, book = attempts): void {
    const rec = book.get(email);
    const at = now();
    if (!rec || at > rec.until) book.set(email, { count: 1, until: at + LOCKOUT_MS });
    else book.set(email, { count: rec.count + 1, until: rec.until });
  }

  async function issueSession(user: { id: string; name: string; email: string; plan: string; subject: string; username?: string | null }) {
    const accessToken = await auth.signAccessToken(user);
    const refreshToken = await auth.issueRefreshToken(deps.store, user.id);
    return {
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TTL_SEC,
      user: { id: user.id, name: user.name, email: user.email, plan: user.plan, username: user.username ?? null },
    };
  }

  app.post('/auth/signup', async (req, reply) => {
    const parsed = signupBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    const email = normalizeEmail(parsed.data.email);
    const username = normalizeUsername(parsed.data.username);
    const policy = validatePassword(parsed.data.password);
    if (!policy.ok) return reply.code(400).send({ error: 'weak_password', message: policy.reason });

    const existing = await deps.store.getUserByEmail(email);
    if (existing) {
      // Deliberately the same shape as a successful-looking failure: signup
      // must not confirm which addresses already have accounts.
      return reply.code(409).send({ error: 'signup_failed' });
    }
    // A taken username is said out loud: the person has to pick another. Checked after the email,
    // so this can never be used to find out which addresses have accounts.
    if (isReservedUsername(username) || (await deps.store.getUserByUsername(username))) return reply.code(409).send({ error: 'username_taken' });
    const passwordHash = await hashPassword(parsed.data.password);
    let user: User;
    try {
      user = await deps.store.createPasswordUser({
        name: parsed.data.name?.trim() || username,
        email,
        username,
        passwordHash,
      });
    } catch (e) {
      // Another signup for the same address finished while this one was hashing.
      if (e instanceof EmailTakenError) return reply.code(409).send({ error: 'signup_failed' });
      if (e instanceof UsernameTakenError) return reply.code(409).send({ error: 'username_taken' });
      throw e;
    }
    return reply.send(await issueSession(user));
  });

  app.post('/auth/login', async (req, reply) => {
    const parsed = loginBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    const typed = (parsed.data.login ?? parsed.data.email ?? '').trim();
    // An @ means an email; a username can never have one.
    const byEmail = looksLikeEmail(typed);
    const email = byEmail ? normalizeEmail(typed) : normalizeUsername(typed);
    if (throttled(email)) return reply.code(429).send({ error: 'too_many_attempts' });

    const user = byEmail ? await deps.store.getUserByEmail(email) : await deps.store.getUserByUsername(email);
    // Verify against a decoy hash when the account is missing or is an IdP
    // account, so the response time does not disclose which case it was.
    const stored = user?.passwordHash ?? (await decoy());
    const ok = await verifyPassword(parsed.data.password, stored);
    if (user && throttled(user.id, accountAttempts)) return reply.code(429).send({ error: 'too_many_attempts' });
    if (!ok || !user || !user.passwordHash) {
      noteFailure(email);
      if (user) noteFailure(user.id, accountAttempts);
      return reply.code(401).send({ error: 'invalid_credentials' });
    }
    attempts.delete(email);
    accountAttempts.delete(user.id);
    if (user.username) attempts.delete(normalizeUsername(user.username));
    if (user.email) attempts.delete(normalizeEmail(user.email));
    return reply.send(await issueSession(user));
  });

  // ---- Forgotten password ----
  //
  // A six-digit code goes to the address on the account, and the code plus a new
  // password sets it. Asking never reveals whether an address has an account,
  // a code works once and expires, a few wrong guesses burn it, and a reset
  // signs the account out everywhere.

  const RESET_TTL_MS = 15 * 60_000;
  const RESET_MAX_GUESSES = 5;
  const RESET_MAX_REQUESTS = 3;
  const resetRequests = new Map<string, { count: number; until: number }>();

  const hashCode = (code: string, userId: string): string => createHash('sha256').update(`${userId}:${code}`).digest('hex');

  app.post('/auth/password/forgot', async (req, reply) => {
    const parsed = z.object({ email: emailSchema }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    const email = normalizeEmail(parsed.data.email);

    const at = now();
    const rec = resetRequests.get(email);
    if (rec && at <= rec.until && rec.count >= RESET_MAX_REQUESTS) return reply.code(429).send({ error: 'too_many_attempts' });
    resetRequests.set(email, !rec || at > rec.until ? { count: 1, until: at + LOCKOUT_MS } : { count: rec.count + 1, until: rec.until });

    const user = await deps.store.getUserByEmail(email);
    // An account that signs in through a provider has no password to reset.
    if (user?.passwordHash) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      await deps.store.putPasswordReset(user.id, { codeHash: hashCode(code, user.id), expiresAt: at + RESET_TTL_MS });
      if (deps.mailer) {
        // Not waited for: a mail round trip would make an address with an account answer slower than one without.
        deps.mailer.sendPasswordResetCode(user.email, code).catch((e: unknown) => {
          req.log.error({ err: e instanceof Error ? e.message : String(e) }, 'password reset mail failed');
        });
      } else {
        req.log.warn('password reset asked for, but no mailer is set up');
      }
    }
    // The same answer whether or not the address has an account.
    return reply.send({ ok: true });
  });

  /** Checks an emailed code. A wrong guess counts, and too many wipe the code (a right one does not count). Null means it is not good. */
  const checkResetCode = async (email: string, code: string): Promise<User | null> => {
    const user = await deps.store.getUserByEmail(email);
    const rec = user ? await deps.store.getPasswordReset(user.id) : null;
    if (!user || !rec || now() > rec.expiresAt) return null;

    // The guess is counted first, in one step, so parallel guesses cannot slip past the limit. A right code
    // gives its guess back, so it can be checked twice (once to move on, once to set the password).
    // A count of 0 means the code is already gone (wiped by a guess that went over), so the copy read above is stale.
    const guesses = await deps.store.notePasswordResetAttempt(user.id);
    if (guesses === 0) return null;
    // A new code may have been asked for between the read and the count; then the guess was
    // counted against the new code without being checked against it. It fails, its count is
    // given back, and it never wipes the new code.
    const current = await deps.store.getPasswordReset(user.id);
    if (!current) return null;
    if (current.codeHash !== rec.codeHash) {
      await deps.store.refundPasswordResetAttempt(user.id);
      return null;
    }
    if (guesses > RESET_MAX_GUESSES) {
      await deps.store.deletePasswordReset(user.id);
      return null;
    }
    const given = Buffer.from(hashCode(code, user.id));
    const wanted = Buffer.from(rec.codeHash);
    if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
    await deps.store.refundPasswordResetAttempt(user.id);
    return user;
  };

  // Step two of a reset: is the emailed code right? It is not used up, the reset call still needs it.
  app.post('/auth/password/verify', async (req, reply) => {
    const parsed = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    const user = await checkResetCode(normalizeEmail(parsed.data.email), parsed.data.code);
    if (!user) return reply.code(400).send({ error: 'invalid_code' });
    return reply.send({ ok: true });
  });

  app.post('/auth/password/reset', async (req, reply) => {
    const parsed = z
      .object({ email: emailSchema, code: z.string().regex(/^\d{6}$/), password: z.string().min(1).max(200) })
      .safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    const email = normalizeEmail(parsed.data.email);
    const policy = validatePassword(parsed.data.password);
    if (!policy.ok) return reply.code(400).send({ error: 'weak_password', message: policy.reason });

    const user = await checkResetCode(email, parsed.data.code);
    if (!user) return reply.code(400).send({ error: 'invalid_code' });

    await deps.store.setPasswordHash(user.id, await hashPassword(parsed.data.password));
    await deps.store.deletePasswordReset(user.id);
    await deps.store.revokeUserRefresh(user.id); // signed out everywhere, then signed in here
    attempts.delete(email);
    accountAttempts.delete(user.id);
    if (user.username) attempts.delete(normalizeUsername(user.username));
    if (user.email) attempts.delete(normalizeEmail(user.email));
    return reply.send(await issueSession(user));
  });

  app.post('/auth/refresh', async (req, reply) => {
    const parsed = z.object({ refreshToken: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    const rotated = await auth.rotateRefreshToken(deps.store, parsed.data.refreshToken);
    if (!rotated) return reply.code(401).send({ error: 'invalid_grant' });
    const accessToken = await auth.signAccessToken(rotated.user);
    return reply.send({
      accessToken,
      refreshToken: rotated.refreshToken,
      expiresIn: ACCESS_TTL_SEC,
      user: { id: rotated.user.id, name: rotated.user.name, email: rotated.user.email, plan: rotated.user.plan },
    });
  });

  app.post('/auth/logout', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;
    await deps.store.revokeUserRefresh(user.id);
    await deps.identity.revoke?.(user.subject);
    return reply.send({ ok: true });
  });

  // ---- Inference proxy ----

  app.post('/v1/llm', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;
    const parsed = llmRequestSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    if (!(await checkQuota(user, reply))) return reply;

    const limits = limitsFor(user.plan);
    // Provider dispatch: omitted → anthropic, so pre-multi-provider clients
    // keep working. The model is clamped to the shared catalog, an id the
    // translation layer has never seen is replaced by the provider default,
    // never forwarded upstream.
    const providerId: LlmProviderId = parsed.data.provider ?? 'anthropic';
    const provider = providerId === 'anthropic' ? deps.llm : deps.llmProviders?.[providerId];
    if (!provider) return reply.code(400).send({ error: 'provider_unavailable', provider: providerId });
    const { model } = resolveModelChoice(providerId, parsed.data.model ?? null);
    const body = { ...parsed.data, model, maxTokens: Math.min(parsed.data.maxTokens, limits.maxTokensPerTurn) };

    reply.raw.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-content-type-options': 'nosniff',
    });

    const abort = new AbortController();
    req.raw.on('close', () => abort.abort());

    const write = (e: LlmSseEvent): void => {
      if (!reply.raw.writableEnded) reply.raw.write(encodeSse(e));
    };

    try {
      await provider.stream(body, write, abort.signal);
    } catch {
      write({ type: 'error', code: 'internal', message: 'stream failed' });
    }
    // Meter the turn (token counts only; never content).
    await deps.store.recordTurn(user.id, limits.monthlyTurns, now());
    if (!reply.raw.writableEnded) reply.raw.end();
    return reply;
  });

  // Which providers this deployment holds keys for; drives the model picker.
  app.get('/v1/models', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;
    const configured: LlmProviderId[] = ['anthropic', ...(Object.keys(deps.llmProviders ?? {}) as LlmProviderId[])];
    return reply.send(availableModels(configured));
  });

  // ---- Account setup: the settings that follow a person between computers ----

  app.get('/v1/setup', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;
    return reply.send({ setup: await deps.store.getSetup(user.id) });
  });

  app.put('/v1/setup', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;
    // Parsing drops unknown keys, so only the listed settings can be stored.
    const parsed = accountSetupSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    await deps.store.putSetup(user.id, parsed.data, now());
    return reply.send({ ok: true });
  });

  app.post('/v1/stt', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;
    if (!(await checkQuota(user, reply))) return reply;
    try {
      const minted = await deps.stt.mintToken();
      return reply.send({ ...minted, provider: 'deepgram' as const });
    } catch {
      return reply.code(502).send({ error: 'provider_unavailable' });
    }
  });

  app.get('/v1/search', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;
    const parsed = z.object({ q: z.string().min(1).max(400) }).safeParse(req.query);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_request' });
    if (!(await checkQuota(user, reply))) return reply;
    try {
      return reply.send(await deps.search.search(parsed.data.q));
    } catch {
      return reply.code(502).send({ error: 'provider_unavailable' });
    }
  });

  // ---- Account ----

  app.get('/v1/me', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;
    const limit = limitsFor(user.plan).monthlyTurns;
    const usage = await deps.store.getUsage(user.id, limit, now());
    return reply.send({
      user: { id: user.id, name: user.name, email: user.email, plan: user.plan },
      usage: { used: usage.used, limit, resetIso: usage.resetIso ?? periodResetIso(now()) },
    });
  });

  app.get('/v1/entitlements', async (req, reply) => {
    const user = await requireUser(req, reply);
    if (!user) return reply;
    return reply.send(
      entitlementsSchema.parse({
        plan: user.plan,
        features: { llm: true, stt: true, search: true },
        limits: limitsFor(user.plan),
      }),
    );
  });

  app.get('/health', async () => ({ ok: true }));

  return app;
}
