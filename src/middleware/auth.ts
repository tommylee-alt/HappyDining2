import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import type { StaffRole } from '../db/schema.ts';
import { hasPermission, type PermissionKey } from '../lib/permissions.ts';
import { upsertUserAndLoadStaff, type VerifiedStaffProfile } from '../db/users.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  staff?: VerifiedStaffProfile;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
};

async function attachVerifiedStaff(req: AuthRequest, res: Response): Promise<VerifiedStaffProfile | null> {
  if (!req.user?.uid || !req.user.email) {
    res.status(401).json({ error: 'Verified email account required.' });
    return null;
  }

  const sessionKey = req.header('X-Session-Key');
  const { staff, sessionRevoked, emailNotVerified } = await upsertUserAndLoadStaff(
    req.user.uid,
    req.user.email,
    req.user.name,
    {
      emailVerified: Boolean(req.user.email_verified),
      session: sessionKey
        ? {
            sessionKey,
            userAgent: req.header('User-Agent') ?? null,
            ipAddress: req.ip ?? null,
          }
        : undefined,
    },
  );

  if (sessionRevoked) {
    res.status(401).json({
      error: 'This session has been revoked. Please sign in again.',
      code: 'SESSION_REVOKED',
    });
    return null;
  }

  if (emailNotVerified) {
    res.status(403).json({
      error: 'Please verify your email address before accessing the Staff Console.',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return null;
  }

  if (!staff) {
    res.status(403).json({
      error: 'This account does not have active staff access for Happy Dining.',
    });
    return null;
  }

  req.staff = staff;
  return staff;
}

export const requireStaff = (allowedRoles?: StaffRole[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const staff = await attachVerifiedStaff(req, res);
      if (!staff) return;

      if (
        allowedRoles &&
        !staff.isPrimaryOwner &&
        staff.role !== 'owner' &&
        !allowedRoles.includes(staff.role)
      ) {
        res.status(403).json({
          error: 'Your staff role does not have permission for this action.',
        });
        return;
      }

      next();
    } catch (error) {
      console.error('Staff authorization check failed:', error);
      res.status(500).json({ error: 'Unable to verify staff permissions right now.' });
    }
  };
};

export const requirePermission = (permission: PermissionKey | PermissionKey[]) => {
  const required = Array.isArray(permission) ? permission : [permission];
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const staff = await attachVerifiedStaff(req, res);
      if (!staff) return;

      if (
        staff.isPrimaryOwner ||
        staff.role === 'owner' ||
        required.some((perm) => hasPermission(staff.permissions, perm))
      ) {
        next();
        return;
      }

      res.status(403).json({
        error: 'You do not have permission to perform this action.',
        requiredPermission: required[0],
      });
    } catch (error) {
      console.error('Permission check failed:', error);
      res.status(500).json({ error: 'Unable to verify permissions right now.' });
    }
  };
};
