import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { env } from '../env';
import { prisma } from '../db';
import { ApiError } from './http';

export interface AuthUser {
  id: string;
  name: string;
  role: 'VOLUNTEER' | 'SECURITY' | 'ADMIN' | string;
}

export function signToken(user: { id: string; name: string; role: string }) {
  return jwt.sign({ sub: user.id, name: user.name, role: user.role }, env.jwtSecret, {
    expiresIn: '12h',
  });
}

export function verifyToken(token: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, env.jwtSecret) as any;
    if (!payload?.sub) return null;
    return { id: payload.sub, name: payload.name || '', role: payload.role || 'VOLUNTEER' };
  } catch {
    return null;
  }
}

export function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export function comparePassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

function readToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7);
}

/**
 * JWT carries a snapshot of the user, but roles must be re-checked against the
 * database on every privileged request so demotions/removals take effect
 * immediately instead of waiting for the 12h token to expire.
 */
async function loadRequestUser(req: Request): Promise<AuthUser | null> {
  const token = readToken(req);
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    select: { id: true, name: true, role: true },
  });
  if (!user) return null;
  return { id: user.id, name: user.name, role: user.role };
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  if (token) {
    const user = verifyToken(token);
    if (user) (req as any).user = user;
  }
  next();
}

export async function authRequired(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await loadRequestUser(req);
    if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in required.');
    (req as any).user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function adminRequired(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await loadRequestUser(req);
    if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in required.');
    if (user.role !== 'ADMIN' && user.role !== 'SECURITY') {
      throw new ApiError(403, 'FORBIDDEN', 'Admin or security access required.');
    }
    (req as any).user = user;
    next();
  } catch (err) {
    next(err);
  }
}
