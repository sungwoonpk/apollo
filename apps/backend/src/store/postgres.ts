import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { accountSetupSchema } from '@apollo/shared';
import { EmailTakenError, periodResetIso, UsernameTakenError, type RefreshRecord, type Store, type User, type UsageWindow } from './store';

/**
 * Postgres store (production). Schema is created on boot so a fresh deploy
 * works without a migration tool. Besides accounts, tokens and usage counters it
 * holds each account's settings.
 * Most tests use createMemoryStore; postgres.test.ts runs this store against a
 * real server for what only separate connections can show.
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  subject TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  password_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- L1.4: added after the first deploy, so guard it for existing databases.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
-- Signup once took two statements; one that stopped between them left this
-- placeholder, which the UNIQUE constraint then held against every later signup.
UPDATE users SET subject = 'local:' || id WHERE subject = 'local:pending';
-- One account per address, case-insensitive, across both sign-in paths.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users(lower(email));
ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users(lower(username)) WHERE username IS NOT NULL;
CREATE TABLE IF NOT EXISTS refresh_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL,
  rotated_at BIGINT
);
CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(user_id);
CREATE TABLE IF NOT EXISTS password_resets (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS account_setups (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  setup JSONB NOT NULL,
  updated_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS usage_counters (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  turns INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, period)
);
`;

function periodKey(now: number): string {
  const d = new Date(now);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export async function createPostgresStore(connectionString: string): Promise<Store> {
  const pool = new pg.Pool({ connectionString });
  await pool.query(SCHEMA);

  /**
   * Runs `fn` in a transaction that holds the user's row, so rotation and
   * revocation for one account happen one at a time. Without it a revocation
   * could miss a token that a concurrent rotation was still writing.
   */
  async function withUserLock<T>(userId: string, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
      // READ COMMITTED: statements after the lock see what the last holder wrote.
      await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      await client.query('SELECT 1 FROM users WHERE id=$1 FOR NO KEY UPDATE', [userId]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async function insertRefresh(db: pg.Pool | pg.PoolClient, rec: RefreshRecord): Promise<void> {
    await db.query('INSERT INTO refresh_tokens(token_hash, user_id, expires_at, rotated_at) VALUES ($1,$2,$3,$4)', [
      rec.tokenHash,
      rec.userId,
      rec.expiresAt,
      rec.rotatedAt,
    ]);
  }

  async function passwordUserWhere(where: string, value: string): Promise<User | null> {
    const { rows } = await pool.query<User & { password_hash: string | null }>(
      `SELECT id, name, email, username, plan, subject, password_hash FROM users WHERE ${where}`,
      [value],
    );
    const r = rows[0];
    return r ? { id: r.id, name: r.name, email: r.email, username: r.username ?? null, plan: r.plan, subject: r.subject, passwordHash: r.password_hash } : null;
  }

  return {
    async upsertUserBySubject({ subject, name, email }) {
      const { rows } = await pool.query<User>(
        `INSERT INTO users(id, subject, name, email)
         VALUES ('usr_' || substr(md5(random()::text), 1, 16), $1, $2, $3)
         ON CONFLICT (subject) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email
         RETURNING id, name, email, username, plan, subject`,
        [subject, name, email],
      );
      return rows[0]!;
    },
    async getUser(id) {
      const { rows } = await pool.query<User>('SELECT id, name, email, username, plan, subject FROM users WHERE id=$1', [id]);
      return rows[0] ?? null;
    },
    async getUserByEmail(email) {
      return passwordUserWhere('lower(email)=lower($1)', email);
    },
    async getUserByUsername(username) {
      return passwordUserWhere('lower(username)=lower($1)', username);
    },
    async createPasswordUser({ name, email, username, passwordHash }) {
      // The subject is derived from the id, so the id is made here and the row
      // is written complete in one statement.
      const id = `usr_${randomBytes(8).toString('hex')}`;
      try {
        const { rows } = await pool.query<User>(
          `INSERT INTO users(id, subject, name, email, username, password_hash) VALUES ($1,$2,$3,$4,$5,$6)
           RETURNING id, name, email, username, plan, subject`,
          [id, `local:${id}`, name, email, username.toLowerCase(), passwordHash],
        );
        return { ...rows[0]!, passwordHash };
      } catch (e) {
        const { code, constraint } = e as { code?: string; constraint?: string };
        if (code === '23505' && constraint === 'idx_users_email_lower') throw new EmailTakenError();
        if (code === '23505' && constraint === 'idx_users_username_lower') throw new UsernameTakenError();
        throw e;
      }
    },
    async putRefresh(rec) {
      await insertRefresh(pool, rec);
    },
    async getRefresh(tokenHash) {
      const { rows } = await pool.query<{ token_hash: string; user_id: string; expires_at: string; rotated_at: string | null }>(
        'SELECT token_hash, user_id, expires_at, rotated_at FROM refresh_tokens WHERE token_hash=$1',
        [tokenHash],
      );
      const r = rows[0];
      if (!r) return null;
      const out: RefreshRecord = {
        tokenHash: r.token_hash,
        userId: r.user_id,
        expiresAt: Number(r.expires_at),
        rotatedAt: r.rotated_at === null ? null : Number(r.rotated_at),
      };
      return out;
    },
    async rotateRefresh(tokenHash, next, at) {
      return withUserLock(next.userId, async (client) => {
        const { rows } = await client.query<{ rotated_at: string | null }>(
          'SELECT rotated_at FROM refresh_tokens WHERE token_hash=$1 AND user_id=$2',
          [tokenHash, next.userId],
        );
        if (!rows[0]) return false;
        if (rows[0].rotated_at !== null) {
          await client.query('DELETE FROM refresh_tokens WHERE user_id=$1', [next.userId]);
          return false;
        }
        await client.query('UPDATE refresh_tokens SET rotated_at=$2 WHERE token_hash=$1', [tokenHash, at]);
        await insertRefresh(client, next);
        return true;
      });
    },
    async putPasswordReset(userId, rec) {
      await pool.query(
        `INSERT INTO password_resets(user_id, code_hash, expires_at, attempts) VALUES ($1,$2,$3,0)
         ON CONFLICT (user_id) DO UPDATE SET code_hash=$2, expires_at=$3, attempts=0`,
        [userId, rec.codeHash, rec.expiresAt],
      );
    },
    async getPasswordReset(userId) {
      const { rows } = await pool.query<{ code_hash: string; expires_at: string; attempts: number }>(
        'SELECT code_hash, expires_at, attempts FROM password_resets WHERE user_id=$1',
        [userId],
      );
      const r = rows[0];
      return r ? { codeHash: r.code_hash, expiresAt: Number(r.expires_at), attempts: r.attempts } : null;
    },
    async notePasswordResetAttempt(userId) {
      const { rows } = await pool.query<{ attempts: number }>(
        'UPDATE password_resets SET attempts = attempts + 1 WHERE user_id=$1 RETURNING attempts',
        [userId],
      );
      return rows[0]?.attempts ?? 0;
    },
    async refundPasswordResetAttempt(userId) {
      await pool.query('UPDATE password_resets SET attempts = GREATEST(attempts - 1, 0) WHERE user_id=$1', [userId]);
    },
    async deletePasswordReset(userId) {
      await pool.query('DELETE FROM password_resets WHERE user_id=$1', [userId]);
    },
    async setPasswordHash(userId, passwordHash) {
      await pool.query('UPDATE users SET password_hash=$2 WHERE id=$1', [userId, passwordHash]);
    },
    async getSetup(userId) {
      const r = await pool.query<{ setup: unknown }>('SELECT setup FROM account_setups WHERE user_id=$1', [userId]);
      if (!r.rows[0]) return null;
      // Re-checked on the way out: a row written by an older schema must not reach a client unread.
      const parsed = accountSetupSchema.safeParse(r.rows[0].setup);
      return parsed.success ? parsed.data : null;
    },
    async putSetup(userId, setup, at) {
      await pool.query(
        `INSERT INTO account_setups(user_id, setup, updated_at) VALUES ($1,$2,$3)
         ON CONFLICT (user_id) DO UPDATE SET setup=$2, updated_at=$3`,
        [userId, JSON.stringify(setup), at],
      );
    },
    async revokeUserRefresh(userId) {
      await withUserLock(userId, (client) => client.query('DELETE FROM refresh_tokens WHERE user_id=$1', [userId]));
    },
    async recordTurn(userId, limit, now): Promise<UsageWindow> {
      const { rows } = await pool.query<{ turns: number }>(
        `INSERT INTO usage_counters(user_id, period, turns) VALUES ($1,$2,1)
         ON CONFLICT (user_id, period) DO UPDATE SET turns = usage_counters.turns + 1
         RETURNING turns`,
        [userId, periodKey(now)],
      );
      return { used: rows[0]?.turns ?? 1, limit, resetIso: periodResetIso(now) };
    },
    async getUsage(userId, limit, now): Promise<UsageWindow> {
      const { rows } = await pool.query<{ turns: number }>('SELECT turns FROM usage_counters WHERE user_id=$1 AND period=$2', [
        userId,
        periodKey(now),
      ]);
      return { used: rows[0]?.turns ?? 0, limit, resetIso: periodResetIso(now) };
    },
  };
}
