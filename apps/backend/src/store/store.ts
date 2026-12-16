import { type AccountSetup } from '@apollo/shared';
/**
 * L0.1 persistence boundary: accounts, usage and each account's settings. The
 * desktop app's notes, calendar and chats stay on the device. Abstracted so the test suite runs fully in-memory with no
 * Postgres, keeping the offline CI story intact.
 */
export interface User {
  id: string;
  name: string;
  email: string;
  plan: string;
  /** Subject claim from the identity provider (OIDC `sub`). For a
   *  password account this is `local:<userId>`, so one users table serves
   *  both sign-in paths without a nullable discriminator. */
  subject: string;
  /** L1.4 scrypt record for password accounts; null for IdP accounts. */
  passwordHash?: string | null;
  /** The name an account can sign in with, in lower case. null for IdP accounts and accounts from before usernames. */
  username?: string | null;
}

export interface RefreshRecord {
  /** SHA-256 of the token; raw refresh tokens are never stored. */
  tokenHash: string;
  userId: string;
  expiresAt: number;
  /** Set when the token has been consumed by a rotation. */
  rotatedAt: number | null;
}

export interface UsageWindow {
  used: number;
  limit: number;
  resetIso: string;
}

/** createPasswordUser found the address already registered. */
export class EmailTakenError extends Error {
  constructor() {
    super('email already registered');
    this.name = 'EmailTakenError';
  }
}

/** createPasswordUser found the username already taken. */
export class UsernameTakenError extends Error {
  constructor() {
    super('username already taken');
    this.name = 'UsernameTakenError';
  }
}

export interface Store {
  upsertUserBySubject(input: { subject: string; name: string; email: string }): Promise<User>;
  getUser(id: string): Promise<User | null>;

  // L1.4 in-app password accounts.
  getUserByEmail(email: string): Promise<User | null>;
  /** The account with this username (already lower case), or null. */
  getUserByUsername(username: string): Promise<User | null>;
  /** Throws EmailTakenError when the address is already registered, UsernameTakenError when the username is. */
  createPasswordUser(input: { name: string; email: string; username: string; passwordHash: string }): Promise<User>;

  putRefresh(rec: RefreshRecord): Promise<void>;
  getRefresh(tokenHash: string): Promise<RefreshRecord | null>;
  /**
   * Spends `tokenHash` and stores `next` for the same user, as one step: of any
   * number of concurrent calls at most one returns true. A call that finds the
   * token already spent revokes all of the user's tokens and returns false.
   */
  rotateRefresh(tokenHash: string, next: RefreshRecord, at: number): Promise<boolean>;
  /** Revoke every refresh token for a user (logout, or reuse-detection). */
  revokeUserRefresh(userId: string): Promise<void>;

  /** A forgotten-password code: only its hash is kept, and a new request replaces the old one. */
  putPasswordReset(userId: string, rec: { codeHash: string; expiresAt: number }): Promise<void>;
  getPasswordReset(userId: string): Promise<{ codeHash: string; expiresAt: number; attempts: number } | null>;
  /** Counts one wrong guess and returns how many there have been. */
  notePasswordResetAttempt(userId: string): Promise<number>;
  /** Takes one guess back, for a code that turned out right. */
  refundPasswordResetAttempt(userId: string): Promise<void>;
  deletePasswordReset(userId: string): Promise<void>;
  setPasswordHash(userId: string, passwordHash: string): Promise<void>;

  /** The settings that follow an account between computers. null = never saved. */
  getSetup(userId: string): Promise<AccountSetup | null>;
  putSetup(userId: string, setup: AccountSetup, at: number): Promise<void>;

  /** Increments the period counter and returns the window AFTER the increment. */
  recordTurn(userId: string, limit: number, now: number): Promise<UsageWindow>;
  getUsage(userId: string, limit: number, now: number): Promise<UsageWindow>;
}

/** First day of next month, UTC, the usage period boundary. */
export function periodResetIso(now: number): string {
  const d = new Date(now);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();
}

function periodKey(now: number): string {
  const d = new Date(now);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function createMemoryStore(): Store {
  const users = new Map<string, User>();
  const bySubject = new Map<string, string>();
  const byEmail = new Map<string, string>();
  const byUsername = new Map<string, string>();
  const refresh = new Map<string, RefreshRecord>();
  const usage = new Map<string, number>(); // `${userId}:${period}` → turns
  const setups = new Map<string, AccountSetup>();
  const resets = new Map<string, { codeHash: string; expiresAt: number; attempts: number }>();

  function revoke(userId: string): void {
    for (const [hash, rec] of refresh) if (rec.userId === userId) refresh.delete(hash);
  }

  let seq = 0;
  return {
    async upsertUserBySubject({ subject, name, email }) {
      const existingId = bySubject.get(subject);
      if (existingId) {
        const u = users.get(existingId)!;
        const updated: User = { ...u, name, email };
        users.set(u.id, updated);
        return updated;
      }
      seq += 1;
      const user: User = { id: `usr_${seq}`, name, email, plan: 'free', subject };
      users.set(user.id, user);
      bySubject.set(subject, user.id);
      byEmail.set(email.toLowerCase(), user.id);
      return user;
    },
    async getUser(id) {
      return users.get(id) ?? null;
    },
    async getUserByEmail(email) {
      const id = byEmail.get(email.toLowerCase());
      return id ? (users.get(id) ?? null) : null;
    },
    async getUserByUsername(username) {
      const id = byUsername.get(username.toLowerCase());
      return id ? (users.get(id) ?? null) : null;
    },
    async createPasswordUser({ name, email, username, passwordHash }) {
      if (byEmail.has(email.toLowerCase())) throw new EmailTakenError();
      if (byUsername.has(username.toLowerCase())) throw new UsernameTakenError();
      seq += 1;
      // subject is synthesized so password and IdP accounts share one table.
      const user: User = { id: `usr_${seq}`, name, email, username: username.toLowerCase(), plan: 'free', subject: `local:usr_${seq}`, passwordHash };
      users.set(user.id, user);
      byEmail.set(email.toLowerCase(), user.id);
      byUsername.set(username.toLowerCase(), user.id);
      bySubject.set(user.subject, user.id);
      return user;
    },
    async putRefresh(rec) {
      refresh.set(rec.tokenHash, rec);
    },
    async getRefresh(tokenHash) {
      return refresh.get(tokenHash) ?? null;
    },
    async rotateRefresh(tokenHash, next, at) {
      // No await between the check and the writes, so this cannot interleave.
      const r = refresh.get(tokenHash);
      if (!r || r.userId !== next.userId) return false;
      if (r.rotatedAt !== null) {
        revoke(r.userId);
        return false;
      }
      refresh.set(tokenHash, { ...r, rotatedAt: at });
      refresh.set(next.tokenHash, next);
      return true;
    },
    async revokeUserRefresh(userId) {
      revoke(userId);
    },
    async putPasswordReset(userId, rec) {
      resets.set(userId, { ...rec, attempts: 0 });
    },
    async getPasswordReset(userId) {
      return resets.get(userId) ?? null;
    },
    async notePasswordResetAttempt(userId) {
      const r = resets.get(userId);
      if (!r) return 0;
      r.attempts += 1;
      return r.attempts;
    },
    async refundPasswordResetAttempt(userId) {
      const r = resets.get(userId);
      if (r && r.attempts > 0) r.attempts -= 1;
    },
    async deletePasswordReset(userId) {
      resets.delete(userId);
    },
    async setPasswordHash(userId, passwordHash) {
      const u = users.get(userId);
      if (u) users.set(userId, { ...u, passwordHash });
    },
    async getSetup(userId) {
      return setups.get(userId) ?? null;
    },
    async putSetup(userId, setup) {
      setups.set(userId, setup);
    },
    async recordTurn(userId, limit, now) {
      const key = `${userId}:${periodKey(now)}`;
      const used = (usage.get(key) ?? 0) + 1;
      usage.set(key, used);
      return { used, limit, resetIso: periodResetIso(now) };
    },
    async getUsage(userId, limit, now) {
      return { used: usage.get(`${userId}:${periodKey(now)}`) ?? 0, limit, resetIso: periodResetIso(now) };
    },
  };
}
