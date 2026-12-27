import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from '../../lib/errors.js';
import { RefreshToken } from '../../models/RefreshToken.js';
import { User, type UserDoc, type UserRole } from '../../models/User.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';

export const BCRYPT_COST = 10;
export const REFRESH_COOKIE_NAME = 'lf_refresh';
const REFRESH_GRACE_MS = 30_000;

// Used when an email is not found so login takes a comparable amount of CPU time.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('dummy-password-for-timing-check', BCRYPT_COST);

export interface AuthConfig {
  jwtAccessSecret: string;
  accessTokenTtlMinutes: number;
  refreshTokenTtlDays: number;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  isDemo: boolean;
}

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateRefreshToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function isDuplicateEmailError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const mongoErr = err as { code?: number; keyPattern?: Record<string, unknown> };
  return mongoErr.code === 11000 && Boolean(mongoErr.keyPattern && 'email' in mongoErr.keyPattern);
}

export function toPublicUser(user: UserDoc): PublicUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    isDemo: user.isDemo,
  };
}

function signAccessToken(user: UserDoc, config: AuthConfig): string {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      name: user.name,
    },
    config.jwtAccessSecret,
    {
      algorithm: 'HS256',
      expiresIn: config.accessTokenTtlMinutes * 60,
    },
  );
}

async function createRefreshTokenRecord(
  userId: UserDoc['_id'],
  familyId: string,
  config: AuthConfig,
): Promise<string> {
  const now = new Date();
  const rawToken = generateRefreshToken();
  const expiresAt = new Date(now.getTime() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    userId,
    familyId,
    tokenHash: hashToken(rawToken),
    usedAt: null,
    expiresAt,
    createdAt: now,
  });

  return rawToken;
}

export async function registerCustomer(
  input: RegisterInput,
  config: AuthConfig,
): Promise<AuthResult> {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  let user: UserDoc;
  try {
    const created = await User.create({
      name: input.name,
      email: input.email,
      phone: input.phone,
      passwordHash,
      role: 'CUSTOMER',
      isDemo: false,
    });
    user = created.toObject() as unknown as UserDoc;
  } catch (err) {
    if (isDuplicateEmailError(err)) {
      throw new AppError('EMAIL_TAKEN');
    }
    throw err;
  }

  const familyId = crypto.randomUUID();
  const refreshToken = await createRefreshTokenRecord(user._id, familyId, config);
  const accessToken = signAccessToken(user, config);

  return {
    user: toPublicUser(user),
    accessToken,
    refreshToken,
  };
}

export async function loginUser(input: LoginInput, config: AuthConfig): Promise<AuthResult> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash').lean<UserDoc>();
  const hashToCheck = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const passwordMatches = await bcrypt.compare(input.password, hashToCheck);

  if (!user || !passwordMatches) {
    throw new AppError('INVALID_CREDENTIALS');
  }

  const familyId = crypto.randomUUID();
  const refreshToken = await createRefreshTokenRecord(user._id, familyId, config);
  const accessToken = signAccessToken(user, config);

  return {
    user: toPublicUser(user),
    accessToken,
    refreshToken,
  };
}

export async function refreshSession(
  rawToken: string | undefined,
  config: AuthConfig,
): Promise<AuthResult> {
  if (!rawToken) {
    throw new AppError('REFRESH_TOKEN_INVALID');
  }

  const now = new Date();
  const tokenHash = hashToken(rawToken);
  const existing = await RefreshToken.findOne({ tokenHash });

  if (!existing) {
    throw new AppError('REFRESH_TOKEN_INVALID');
  }

  if (existing.expiresAt.getTime() <= now.getTime()) {
    await RefreshToken.deleteMany({ familyId: existing.familyId });
    throw new AppError('REFRESH_TOKEN_INVALID');
  }

  if (existing.usedAt) {
    const elapsedMs = now.getTime() - existing.usedAt.getTime();
    if (elapsedMs > REFRESH_GRACE_MS) {
      await RefreshToken.deleteMany({ familyId: existing.familyId });
      throw new AppError('REFRESH_TOKEN_INVALID');
    }
  } else {
    const marked = await RefreshToken.findOneAndUpdate(
      { _id: existing._id, usedAt: null },
      { $set: { usedAt: now } },
      { returnDocument: 'after' },
    );
    if (!marked) {
      const reloaded = await RefreshToken.findById(existing._id);
      if (!reloaded || !reloaded.usedAt) {
        throw new AppError('REFRESH_TOKEN_INVALID');
      }
      if (now.getTime() - reloaded.usedAt.getTime() > REFRESH_GRACE_MS) {
        await RefreshToken.deleteMany({ familyId: existing.familyId });
        throw new AppError('REFRESH_TOKEN_INVALID');
      }
    }
  }

  const user = await User.findById(existing.userId).lean<UserDoc>();
  if (!user) {
    await RefreshToken.deleteMany({ familyId: existing.familyId });
    throw new AppError('REFRESH_TOKEN_INVALID');
  }

  const newRefreshToken = await createRefreshTokenRecord(user._id, existing.familyId, config);
  const accessToken = signAccessToken(user, config);

  return {
    user: toPublicUser(user),
    accessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  const existing = await RefreshToken.findOne({ tokenHash });
  if (!existing) return;
  await RefreshToken.deleteMany({ familyId: existing.familyId });
}

export async function getUserById(userId: string): Promise<PublicUser> {
  const user = await User.findById(userId).lean<UserDoc>();
  if (!user) {
    throw new AppError('UNAUTHENTICATED');
  }
  return toPublicUser(user);
}
