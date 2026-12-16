import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer } from '../server';
import { createPostgresStore } from './postgres';
import { UsernameTakenError, type Store } from './store';

/**
 * Concurrency tests against a real PostgreSQL. The memory store runs on one
 * thread, so races between database connections only show up here. Skipped
 * unless APOLLO_TEST_DATABASE_URL points at a disposable database.
 */
const url = process.env.APOLLO_TEST_DATABASE_URL;

describe.skipIf(!url)('postgres store under concurrent requests', () => {
  let store: Store;
  let db: pg.Pool;
  let app: ReturnType<typeof buildServer>;

  const address = () => `user-${randomUUID()}@example.com`;
  const username = () => `u${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const signup = (email: string) => app.inject({ method: 'POST', url: '/auth/signup', payload: { email, username: username(), password: 'Correct horse battery staple!' } });
  const refresh = (refreshToken: string) => app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken } });

  beforeAll(async () => {
    db = new pg.Pool({ connectionString: url });
    store = await createPostgresStore(url!);
    app = buildServer({
      store,
      identity: { exchangeCode: async () => Promise.reject(new Error('unused')) },
      // The inference side is never reached by these requests.
      llm: {} as never,
      stt: {} as never,
      search: {} as never,
      sessionSecret: new TextEncoder().encode('test-secret-test-secret-test-secret!'),
    });
  });

  afterAll(async () => {
    await app?.close();
    await db?.end();
  });

  it('accepts one refresh token once, however many requests carry it', async () => {
    for (let round = 0; round < 10; round++) {
      const { refreshToken } = (await signup(address())).json<{ refreshToken: string }>();
      const replies = await Promise.all(Array.from({ length: 5 }, () => refresh(refreshToken)));
      const accepted = replies.filter((r) => r.statusCode === 200);
      expect(accepted).toHaveLength(1);
      // The extra copies count as reuse, so the winner's new token dies too.
      expect((await refresh(accepted[0]!.json<{ refreshToken: string }>().refreshToken)).statusCode).toBe(401);
    }
  });

  it('creates password users side by side', async () => {
    for (let round = 0; round < 5; round++) {
      const users = await Promise.all(Array.from({ length: 10 }, () => store.createPasswordUser({ name: 'n', email: address(), username: username(), passwordHash: 'h' })));
      for (const u of users) expect(u.subject).toBe(`local:${u.id}`);
    }
  });

  it('answers simultaneous signups for one address with one account and 409s', async () => {
    const email = address();
    const replies = await Promise.all(Array.from({ length: 5 }, () => signup(email)));
    expect(replies.map((r) => r.statusCode).sort()).toEqual([200, 409, 409, 409, 409]);
  });

  it('repairs a half-created account left by an interrupted signup', async () => {
    const id = `usr_${randomUUID()}`;
    await db.query("INSERT INTO users(id, subject, name, email) VALUES ($1, 'local:pending', 'n', $2)", [id, address()]);
    await createPostgresStore(url!); // what the next boot does
    const { rows } = await db.query<{ subject: string }>('SELECT subject FROM users WHERE id=$1', [id]);
    expect(rows[0]?.subject).toBe(`local:${id}`);
    expect((await signup(address())).statusCode).toBe(200);
  });

  it('refuses a second account with the same username, whatever its case, and finds the account by it', async () => {
    const name = username();
    const user = await store.createPasswordUser({ name: 'n', email: address(), username: name, passwordHash: 'h' });
    await expect(store.createPasswordUser({ name: 'n', email: address(), username: name.toUpperCase(), passwordHash: 'h' })).rejects.toBeInstanceOf(UsernameTakenError);
    expect((await store.getUserByUsername(name))?.id).toBe(user.id);
  });

  it('keeps one setup per account, replacing it on the next save', async () => {
    const user = await store.createPasswordUser({ name: 'n', email: address(), username: username(), passwordHash: 'h' });
    expect(await store.getSetup(user.id)).toBeNull();
    await store.putSetup(user.id, { skills: [] }, 1);
    await store.putSetup(user.id, { skills: [{ id: 's1', name: 'Short', prompt: 'Be brief.', enabled: true }] }, 2);
    expect((await store.getSetup(user.id))?.skills).toHaveLength(1);
  });

  it('keeps one forgotten-password code per account and counts wrong guesses', async () => {
    const user = await store.createPasswordUser({ name: 'n', email: address(), username: username(), passwordHash: 'h' });
    expect(await store.getPasswordReset(user.id)).toBeNull();
    await store.putPasswordReset(user.id, { codeHash: 'a', expiresAt: 100 });
    expect(await store.notePasswordResetAttempt(user.id)).toBe(1);
    expect(await store.notePasswordResetAttempt(user.id)).toBe(2);
    // A right code gives its guess back, and the count never goes below none.
    await store.refundPasswordResetAttempt(user.id);
    expect((await store.getPasswordReset(user.id))?.attempts).toBe(1);
    await store.refundPasswordResetAttempt(user.id);
    await store.refundPasswordResetAttempt(user.id);
    expect((await store.getPasswordReset(user.id))?.attempts).toBe(0);
    await store.notePasswordResetAttempt(user.id);
    await store.notePasswordResetAttempt(user.id);
    // A newer code replaces the old one and starts the count again.
    await store.putPasswordReset(user.id, { codeHash: 'b', expiresAt: 200 });
    expect(await store.getPasswordReset(user.id)).toEqual({ codeHash: 'b', expiresAt: 200, attempts: 0 });
    await store.setPasswordHash(user.id, 'new-hash');
    expect((await store.getUserByEmail(user.email))?.passwordHash).toBe('new-hash');
    await store.deletePasswordReset(user.id);
    expect(await store.getPasswordReset(user.id)).toBeNull();
  });
});
