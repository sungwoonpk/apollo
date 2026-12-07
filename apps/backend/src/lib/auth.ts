import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { type RefreshRecord, type Store, type User } from '../store/store';

/**
 * L1 session lifecycle, server side. Short-lived HS256 session JWT (15 min) +
 * an opaque rotating refresh token. Refresh tokens are stored only as SHA-256
 * hashes; reuse of an already-rotated token revokes the whole family (standard
 * OAuth refresh-token-rotation reuse detection).
 */
export const ACCESS_TTL_SEC = 15 * 60;
// 90 days, SLIDING: every rotation issues a fresh 90-day token, so anyone who
// uses Apollo at least quarterly stays signed in until they log out. Reuse
// detection still revokes the whole family instantly on a replayed token.
const REFRESH_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const ISSUER = 'apollo-backend';
const AUDIENCE = 'apollo-desktop';

export interface SessionClaims extends JWTPayload {
  sub: string; // user id
  plan: string;
}

export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export function createAuth(secret: Uint8Array, now: () => number = Date.now) {
  /** An opaque refresh token, with the record that stores only its hash. */
  function mintRefresh(userId: string): { raw: string; record: RefreshRecord } {
    const raw = randomBytes(32).toString('base64url');
    return { raw, record: { tokenHash: hashToken(raw), userId, expiresAt: now() + REFRESH_TTL_MS, rotatedAt: null } };
  }

  return {
    async signAccessToken(user: User): Promise<string> {
      const iat = Math.floor(now() / 1000);
      return new SignJWT({ plan: user.plan })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setIssuer(ISSUER)
        .setAudience(AUDIENCE)
        .setIssuedAt(iat)
        .setExpirationTime(iat + ACCESS_TTL_SEC)
        .sign(secret);
    },

    /** Verifies signature, alg, issuer, audience, and expiry. Throws on any failure. */
    async verifyAccessToken(token: string): Promise<SessionClaims> {
      const { payload } = await jwtVerify(token, secret, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: ['HS256'], // pin: never allow alg confusion / "none"
        currentDate: new Date(now()),
      });
      return payload as SessionClaims;
    },

    /** Mints an opaque refresh token and records only its hash. */
    async issueRefreshToken(store: Store, userId: string): Promise<string> {
      const { raw, record } = mintRefresh(userId);
      await store.putRefresh(record);
      return raw;
    },

    /**
     * Rotates a refresh token. Returns the user + a fresh refresh token, or
     * null when the token is unknown/expired. Reuse of a rotated token is
     * treated as compromise: the user's whole refresh family is revoked. That
     * includes concurrent use, so clients must send one refresh at a time.
     */
    async rotateRefreshToken(store: Store, raw: string): Promise<{ user: User; refreshToken: string } | null> {
      const rec = await store.getRefresh(hashToken(raw));
      if (!rec) return null;
      // A spent token goes on to the store even when expired: reuse still counts.
      if (rec.rotatedAt === null && rec.expiresAt <= now()) return null;
      const user = await store.getUser(rec.userId);
      if (!user) return null;
      const next = mintRefresh(user.id);
      if (!(await store.rotateRefresh(rec.tokenHash, next.record, now()))) return null;
      return { user, refreshToken: next.raw };
    },
  };
}

export type Auth = ReturnType<typeof createAuth>;
