import crypto from 'node:crypto';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;

  const rawUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const supabaseAnonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_KEY
  )?.trim();

  if (rawUrl && supabaseAnonKey) {
    const normalizedUrl = rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
    return crypto
      .createHmac('sha256', supabaseAnonKey)
      .update(`skpi-umm-session-v1:${normalizedUrl}`)
      .digest('hex');
  }

  return EPHEMERAL_SESSION_SECRET;
}

export function hashSecret(plainText: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainText, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

export function verifySecret(plainText: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plainText, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface SessionPayload {
  profileId: string;
  role: 'student' | 'admin';
  exp: number;
}

export function signSessionToken(profileId: string, role: 'student' | 'admin', ttlMs = 8 * 60 * 60 * 1000): string {
  const payload: SessionPayload = {
    profileId,
    role,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.profileId || (parsed.role !== 'student' && parsed.role !== 'admin')) {
      return null;
    }
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface RateLimitEntry {
  failures: number[];
  lockedUntil: number;
}

const loginAttempts = new Map<string, RateLimitEntry>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_DURATION_MS = 15 * 60 * 1000;

export function checkRateLimit(key: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) return { allowed: true, retryAfterSeconds: 0 };

  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
    };
  }

  entry.failures = entry.failures.filter((ts) => now - ts < WINDOW_MS);
  if (entry.failures.length === 0) {
    loginAttempts.delete(key);
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordAuthFailure(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key) ?? { failures: [], lockedUntil: 0 };
  entry.failures = entry.failures.filter((ts) => now - ts < WINDOW_MS);
  entry.failures.push(now);
  if (entry.failures.length >= MAX_ATTEMPTS) {
    entry.lockedUntil = now + LOCK_DURATION_MS;
    entry.failures = [];
  }
  loginAttempts.set(key, entry);
}

export function clearAuthFailures(key: string): void {
  loginAttempts.delete(key);
}
