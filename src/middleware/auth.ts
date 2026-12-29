import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import type { StaffRole } from '../db/schema.ts';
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

export const requireStaff = (allowedRoles?: StaffRole[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user?.uid || !req.user.email) {
        res.status(401).json({ error: 'Verified email account required.' });
        return;
      }

      const { staff } = await upsertUserAndLoadStaff(
        req.user.uid,
        req.user.email,
        req.user.name,
      );

      if (!staff) {
        res.status(403).json({
          error: 'This account does not have active staff access for Happy Dining.',
        });
        return;
      }

      if (allowedRoles && !allowedRoles.includes(staff.role)) {
        res.status(403).json({
          error: 'Your staff role does not have permission for this action.',
        });
        return;
      }

      req.staff = staff;
      next();
    } catch (error) {
      console.error('Staff authorization check failed:', error);
      res.status(500).json({ error: 'Unable to verify staff permissions right now.' });
    }
  };
};
