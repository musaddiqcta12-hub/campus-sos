import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { env } from '../env';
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

export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  if (token) {
    const user = verifyToken(token);
    if (user) (req as any).user = user;
  }
  next();
}

export function authRequired(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  const user = token ? verifyToken(token) : null;
  if (!user) return next(new ApiError(401, 'UNAUTHORIZED', 'Sign in required.'));
  (req as any).user = user;
  next();
}

export function adminRequired(req: Request, _res: Response, next: NextFunction) {
  authRequired(req, _res, (err?: any) => {
    if (err) return next(err);
    const user = (req as any).user as AuthUser;
    if (user.role !== 'ADMIN' && user.role !== 'SECURITY') {
      return next(new ApiError(403, 'FORBIDDEN', 'Admin or security access required.'));
    }
    next();
  });
}
