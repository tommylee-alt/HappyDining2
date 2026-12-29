import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attendanceLogs,
  auditLogs,
  ownerSetupState,
  salaryRecords,
  shiftSchedules,
  staffUsers,
  userSessions,
  users,
  type PaymentMethod,
  type StaffRole,
} from '../db/schema.ts';
import { getOwnerSetupState, writeAuditLog } from '../db/users.ts';
import { ASSIGNABLE_ROLES, ROLE_LABELS, resolvePermissions } from '../lib/permissions.ts';
import { requireAuth, requirePermission, type AuthRequest } from '../middleware/auth.ts';
import { emitStaffAlert } from './realtime.ts';
import { createRateLimiter, getEatTodayString, isValidDateString } from './timeAndRateLimit.ts';

export const ownerAndHrRouter = express.Router();

const ownerSetupLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  max: 8,
  message: 'Too many setup attempts. Please wait 15 minutes before trying again.',
});

const VALID_ROLES = new Set<StaffRole>([
  'admin',
  'manager',
  'receptionist',
  'waiter',
  'chef',
  'kitchen_staff',
  'cashier',
  'inventory_manager',
  'host',
  'kitchen',
]);

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// ---------------------------------------------------------------------------
// One-Time Primary Owner Registration (BRUCE ODHIAMBO)
// ---------------------------------------------------------------------------

ownerAndHrRouter.get('/owner/setup-status', async (_req: Request, res: Response) => {
  try {
    const setup = await getOwnerSetupState();
    const tokenConfigured = Boolean(process.env['OWNER_SETUP_TOKEN']?.trim());
    res.json({
      isClaimed: setup.isClaimed,
      authorizedEmail: setup.authorizedEmail,
      ownerFullName: setup.ownerFullName,
      claimedAt: setup.claimedAt,
      tokenConfigured,
    });
  } catch (error) {
    console.error('Failed to read owner setup status:', error);
    res.status(500).json({ error: 'Unable to check owner setup status.' });
  }
});

ownerAndHrRouter.post(
  '/owner/setup',
  ownerSetupLimiter,
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const configuredToken = (process.env['OWNER_SETUP_TOKEN'] ?? '').trim();
      if (!configuredToken || configuredToken.length < 12) {
        res.status(503).json({
          error:
            'Owner setup token is not configured on the server yet. Set OWNER_SETUP_TOKEN (at least 12 characters) in your server environment.',
        });
        return;
      }

      const providedToken = String(req.body?.setupToken ?? '').trim();
      if (!providedToken || !constantTimeEquals(providedToken, configuredToken)) {
        await writeAuditLog({
          actorEmail: req.user?.email ?? 'unknown',
          actorRole: 'unverified',
          action: 'owner.setup_denied_token',
          entityType: 'owner_setup_state',
          entityId: 1,
          summary: `Blocked owner setup claim attempt with invalid token from ${req.user?.email ?? 'unknown'}`,
        });
        res.status(403).json({ error: 'Invalid one-time setup token.' });
        return;
      }

      const authEmail = (req.user?.email ?? '').trim().toLowerCase();
      const authUid = req.user?.uid ?? '';
      if (!authUid || !authEmail) {
        res.status(401).json({ error: 'Authenticated email account required.' });
        return;
      }

      const result = await db.transaction(async (tx) => {
        const [lockRow] = await tx
          .select()
          .from(ownerSetupState)
          .where(eq(ownerSetupState.id, 1))
          .for('update');

        if (!lockRow) {
          return { status: 500 as const, error: 'Owner setup state row is missing.' };
        }
        if (lockRow.isClaimed) {
          return {
            status: 410 as const,
            error: 'Primary owner registration has already been completed and is permanently disabled.',
          };
        }
        if (authEmail !== lockRow.authorizedEmail.trim().toLowerCase()) {
          return {
            status: 403 as const,
            error: `Owner registration is locked exclusively to the pre-authorized email address (${lockRow.authorizedEmail}).`,
          };
        }
        if (!req.user?.email_verified) {
          return {
            status: 403 as const,
            error: 'Please verify your email address first before claiming primary ownership.',
            code: 'EMAIL_NOT_VERIFIED',
          };
        }

        const [existingUser] = await tx
          .select()
          .from(users)
          .where(eq(users.uid, authUid))
          .limit(1);

        const [userRow] = existingUser
          ? await tx
              .update(users)
              .set({
                email: authEmail,
                displayName: lockRow.ownerFullName,
                emailVerified: true,
                lastLoginAt: new Date(),
              })
              .where(eq(users.id, existingUser.id))
              .returning()
          : await tx
              .insert(users)
              .values({
                uid: authUid,
                email: authEmail,
                displayName: lockRow.ownerFullName,
                emailVerified: true,
                lastLoginAt: new Date(),
              })
              .returning();

        const [ownerStaff] = await tx
          .insert(staffUsers)
          .values({
            userId: userRow.id,
            email: authEmail,
            displayName: lockRow.ownerFullName,
            role: 'owner',
            isPrimaryOwner: true,
            isActive: true,
            jobTitle: 'Website Owner / Super Administrator',
            permissionsOverride: {},
            invitedBy: 'one_time_owner_setup',
          })
          .onConflictDoUpdate({
            target: staffUsers.email,
            set: {
              userId: userRow.id,
              displayName: lockRow.ownerFullName,
              role: 'owner',
              isPrimaryOwner: true,
              isActive: true,
              jobTitle: 'Website Owner / Super Administrator',
              suspendedReason: null,
              updatedAt: new Date(),
            },
          })
          .returning();

        await tx
          .update(ownerSetupState)
          .set({
            isClaimed: true,
            ownerUid: authUid,
            ownerUserId: userRow.id,
            claimedAt: new Date(),
            emailVerifiedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(ownerSetupState.id, 1));

        return { status: 200 as const, ownerStaff };
      });

      if (result.status !== 200) {
        res.status(result.status).json({
          error: result.error,
          ...('code' in result && result.code ? { code: result.code } : {}),
        });
        return;
      }

      await writeAuditLog({
        actorEmail: authEmail,
        actorRole: 'owner',
        action: 'owner.setup_completed',
        entityType: 'staff_user',
        entityId: result.ownerStaff.id,
        summary: `Primary owner ${result.ownerStaff.displayName} claimed ownership and permanently locked setup.`,
      });

      await emitStaffAlert({
        category: 'security',
        severity: 'info',
        title: 'Primary owner account activated',
        body: `${result.ownerStaff.displayName} completed one-time owner verification. Initial setup is now permanently closed.`,
        targetRoles: ['owner', 'admin'],
        entityType: 'owner_setup_state',
        entityId: 1,
      });

      res.json({
        ok: true,
        message: 'Primary ownership verified and permanently locked to your account.',
        owner: {
          id: result.ownerStaff.id,
          email: result.ownerStaff.email,
          displayName: result.ownerStaff.displayName,
          role: 'owner',
          isPrimaryOwner: true,
        },
      });
    } catch (error) {
      console.error('Owner setup claim failed:', error);
      res.status(500).json({ error: 'Unable to complete owner setup right now.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Profile & Active Sessions
// ---------------------------------------------------------------------------

ownerAndHrRouter.patch(
  '/staff/profile',
  requireAuth,
  requirePermission('dashboard.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const userUpdates: Partial<typeof users.$inferInsert> = {};
      if (body.preferredTheme === 'light' || body.preferredTheme === 'dark') {
        userUpdates.preferredTheme = body.preferredTheme;
      }
      if (typeof body.phone === 'string') {
        userUpdates.phone = body.phone.trim().slice(0, 32) || null;
      }
      if (typeof body.mfaEnabled === 'boolean') {
        userUpdates.mfaEnabled = body.mfaEnabled;
      }
      if (typeof body.displayName === 'string' && body.displayName.trim()) {
        // Keep primary owner's canonical name locked unless explicitly sent
        if (!req.staff!.isPrimaryOwner) {
          userUpdates.displayName = body.displayName.trim().slice(0, 100);
        }
      }

      if (Object.keys(userUpdates).length > 0) {
        await db.update(users).set(userUpdates).where(eq(users.id, req.staff!.userId));
      }

      if (typeof body.phone === 'string' || (!req.staff!.isPrimaryOwner && typeof body.displayName === 'string' && body.displayName.trim())) {
        const staffUpdates: Partial<typeof staffUsers.$inferInsert> = { updatedAt: new Date() };
        if (typeof body.phone === 'string') staffUpdates.phone = body.phone.trim().slice(0, 32) || null;
        if (!req.staff!.isPrimaryOwner && typeof body.displayName === 'string' && body.displayName.trim()) {
          staffUpdates.displayName = body.displayName.trim().slice(0, 100);
        }
        await db.update(staffUsers).set(staffUpdates).where(eq(staffUsers.id, req.staff!.id));
      }

      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to update profile:', error);
      res.status(500).json({ error: 'Unable to update your profile right now.' });
    }
  },
);

ownerAndHrRouter.get(
  '/staff/sessions',
  requireAuth,
  requirePermission('dashboard.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      const currentKey = req.header('X-Session-Key') ?? '';
      const sessions = await db
        .select({
          id: userSessions.id,
          deviceLabel: userSessions.deviceLabel,
          isSuspicious: userSessions.isSuspicious,
          lastSeenAt: userSessions.lastSeenAt,
          revokedAt: userSessions.revokedAt,
          createdAt: userSessions.createdAt,
          sessionKey: userSessions.sessionKey,
        })
        .from(userSessions)
        .where(and(eq(userSessions.userId, req.staff!.userId), isNull(userSessions.revokedAt)))
        .orderBy(desc(userSessions.lastSeenAt))
        .limit(20);

      res.json({
        sessions: sessions.map((s) => ({
          id: s.id,
          deviceLabel: s.deviceLabel,
          isSuspicious: s.isSuspicious,
          lastSeenAt: s.lastSeenAt,
          createdAt: s.createdAt,
          isCurrent: Boolean(currentKey && s.sessionKey === currentKey),
        })),
      });
    } catch (error) {
      console.error('Failed to load sessions:', error);
      res.status(500).json({ error: 'Unable to load active sessions.' });
    }
  },
);

ownerAndHrRouter.delete(
  '/staff/sessions/:id',
  requireAuth,
  requirePermission('dashboard.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid session ID.' });
        return;
      }

      const [revoked] = await db
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(userSessions.id, id), eq(userSessions.userId, req.staff!.userId)))
        .returning({ id: userSessions.id, deviceLabel: userSessions.deviceLabel });

      if (!revoked) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'session.revoked',
        entityType: 'user_session',
        entityId: id,
        summary: `Revoked session on ${revoked.deviceLabel}`,
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to revoke session:', error);
      res.status(500).json({ error: 'Unable to revoke that session.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Employees Directory & Permissions (Owner Protected)
// ---------------------------------------------------------------------------

ownerAndHrRouter.get(
  '/staff/employees',
  requireAuth,
  requirePermission(['employees.view', 'employees.manage']),
  async (req: AuthRequest, res: Response) => {
    try {
      const canSeeSalaries =
        req.staff!.isPrimaryOwner ||
        req.staff!.permissions.includes('salaries.manage');
      const rows = await db
        .select()
        .from(staffUsers)
        .orderBy(desc(staffUsers.isPrimaryOwner), asc(staffUsers.displayName));

      res.json({
        assignableRoles: ASSIGNABLE_ROLES,
        employees: rows.map((m) => ({
          id: m.id,
          email: m.email,
          displayName: m.displayName,
          role: m.isPrimaryOwner ? 'owner' : m.role,
          roleLabel: m.isPrimaryOwner ? 'Owner / Super Admin' : ROLE_LABELS[m.role] ?? m.role,
          isPrimaryOwner: m.isPrimaryOwner,
          isActive: m.isActive,
          phone: m.phone,
          jobTitle: m.jobTitle,
          hireDate: m.hireDate,
          baseSalaryKes: canSeeSalaries ? m.baseSalaryKes : null,
          salaryPayStatus: canSeeSalaries ? m.salaryPayStatus : null,
          suspendedReason: m.suspendedReason,
          permissionsOverride: m.permissionsOverride ?? {},
          resolvedPermissions: resolvePermissions(
            m.role,
            m.isPrimaryOwner,
            m.permissionsOverride,
          ),
          notes: m.notes,
          invitedBy: m.invitedBy,
          createdAt: m.createdAt,
        })),
      });
    } catch (error) {
      console.error('Failed to list employees:', error);
      res.status(500).json({ error: 'Unable to load employees.' });
    }
  },
);

ownerAndHrRouter.post(
  '/staff/employees',
  requireAuth,
  requirePermission('employees.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const email = String(body.email ?? '').trim().toLowerCase();
      const displayName = String(body.displayName ?? '').trim().slice(0, 100);
      const roleRaw = String(body.role ?? 'receptionist') as StaffRole;

      if (!email.includes('@') || !displayName) {
        res.status(400).json({ error: 'Valid email and full name are required.' });
        return;
      }
      if (roleRaw === 'owner') {
        res.status(403).json({ error: 'Owner privileges cannot be assigned through staff invitations.' });
        return;
      }
      const role: StaffRole = VALID_ROLES.has(roleRaw) ? roleRaw : 'receptionist';

      const [existing] = await db
        .select()
        .from(staffUsers)
        .where(eq(staffUsers.email, email))
        .limit(1);

      if (existing?.isPrimaryOwner) {
        res.status(403).json({ error: 'The primary owner account cannot be modified here.' });
        return;
      }

      const [created] = existing
        ? await db
            .update(staffUsers)
            .set({
              displayName,
              role,
              phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) || null : existing.phone,
              jobTitle: typeof body.jobTitle === 'string' ? body.jobTitle.trim().slice(0, 80) || null : existing.jobTitle,
              hireDate: typeof body.hireDate === 'string' ? body.hireDate.trim().slice(0, 20) || null : existing.hireDate,
              baseSalaryKes:
                req.staff!.isPrimaryOwner || req.staff!.permissions.includes('salaries.manage')
                  ? Math.max(0, Math.round(Number(body.baseSalaryKes ?? existing.baseSalaryKes)))
                  : existing.baseSalaryKes,
              permissionsOverride:
                body.permissionsOverride && typeof body.permissionsOverride === 'object'
                  ? body.permissionsOverride
                  : existing.permissionsOverride,
              isActive: true,
              suspendedReason: null,
              updatedAt: new Date(),
            })
            .where(eq(staffUsers.id, existing.id))
            .returning()
        : await db
            .insert(staffUsers)
            .values({
              email,
              displayName,
              role,
              isPrimaryOwner: false,
              phone: typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) || null : null,
              jobTitle: typeof body.jobTitle === 'string' ? body.jobTitle.trim().slice(0, 80) || null : null,
              hireDate: typeof body.hireDate === 'string' ? body.hireDate.trim().slice(0, 20) || getEatTodayString() : getEatTodayString(),
              baseSalaryKes:
                req.staff!.isPrimaryOwner || req.staff!.permissions.includes('salaries.manage')
                  ? Math.max(0, Math.round(Number(body.baseSalaryKes ?? 0)))
                  : 0,
              permissionsOverride:
                body.permissionsOverride && typeof body.permissionsOverride === 'object'
                  ? body.permissionsOverride
                  : {},
              isActive: true,
              invitedBy: req.staff!.email,
              notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) || null : null,
            })
            .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: existing ? 'employee.updated' : 'employee.invited',
        entityType: 'staff_user',
        entityId: created.id,
        summary: `${existing ? 'Updated' : 'Invited'} ${displayName} (${email}) as ${ROLE_LABELS[role]}`,
      });

      await emitStaffAlert({
        category: 'employee',
        severity: 'info',
        title: existing ? 'Employee profile updated' : 'New team member invited',
        body: `${displayName} assigned role: ${ROLE_LABELS[role]}.`,
        targetRoles: ['owner', 'admin', 'manager'],
        entityType: 'staff_user',
        entityId: created.id,
      });

      res.status(existing ? 200 : 201).json({ employee: created });
    } catch (error) {
      console.error('Failed to save employee:', error);
      res.status(500).json({ error: 'Unable to save employee record.' });
    }
  },
);

ownerAndHrRouter.patch(
  '/staff/employees/:id',
  requireAuth,
  requirePermission('employees.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid employee ID.' });
        return;
      }

      const [target] = await db.select().from(staffUsers).where(eq(staffUsers.id, id)).limit(1);
      if (!target) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      if (target.isPrimaryOwner) {
        res.status(403).json({
          error: 'The primary website owner account is permanently protected and cannot be modified, demoted, or suspended.',
        });
        return;
      }

      const body = req.body ?? {};
      const updates: Partial<typeof staffUsers.$inferInsert> = { updatedAt: new Date() };
      if (typeof body.displayName === 'string' && body.displayName.trim()) {
        updates.displayName = body.displayName.trim().slice(0, 100);
      }
      if (typeof body.role === 'string') {
        if (body.role === 'owner') {
          res.status(403).json({ error: 'Owner privileges cannot be delegated via employee updates.' });
          return;
        }
        if (VALID_ROLES.has(body.role as StaffRole)) {
          updates.role = body.role as StaffRole;
        }
      }
      if (typeof body.isActive === 'boolean') {
        updates.isActive = body.isActive;
        updates.suspendedReason = body.isActive
          ? null
          : typeof body.suspendedReason === 'string'
            ? body.suspendedReason.trim().slice(0, 300) || 'Suspended by administrator'
            : 'Suspended by administrator';
      }
      if (typeof body.phone === 'string') updates.phone = body.phone.trim().slice(0, 32) || null;
      if (typeof body.jobTitle === 'string') updates.jobTitle = body.jobTitle.trim().slice(0, 80) || null;
      if (typeof body.notes === 'string') updates.notes = body.notes.trim().slice(0, 500) || null;
      if (body.permissionsOverride && typeof body.permissionsOverride === 'object') {
        updates.permissionsOverride = body.permissionsOverride;
      }
      if (
        body.baseSalaryKes != null &&
        (req.staff!.isPrimaryOwner || req.staff!.permissions.includes('salaries.manage'))
      ) {
        updates.baseSalaryKes = Math.max(0, Math.round(Number(body.baseSalaryKes)));
      }
      if (
        (body.salaryPayStatus === 'pending' || body.salaryPayStatus === 'paid' || body.salaryPayStatus === 'partial') &&
        (req.staff!.isPrimaryOwner || req.staff!.permissions.includes('salaries.manage'))
      ) {
        updates.salaryPayStatus = body.salaryPayStatus;
      }

      const [updated] = await db
        .update(staffUsers)
        .set(updates)
        .where(eq(staffUsers.id, id))
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: updates.isActive === false ? 'employee.suspended' : 'employee.updated',
        entityType: 'staff_user',
        entityId: id,
        summary: `Updated employee ${updated.displayName} (${updated.role}, active=${updated.isActive})`,
      });

      res.json({ employee: updated });
    } catch (error) {
      console.error('Failed to update employee:', error);
      res.status(500).json({ error: 'Unable to update employee.' });
    }
  },
);

ownerAndHrRouter.delete(
  '/staff/employees/:id',
  requireAuth,
  requirePermission('employees.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const [target] = await db.select().from(staffUsers).where(eq(staffUsers.id, id)).limit(1);
      if (!target) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      if (target.isPrimaryOwner) {
        res.status(403).json({
          error: 'The primary website owner account cannot be deleted.',
        });
        return;
      }
      if (target.id === req.staff!.id) {
        res.status(400).json({ error: 'You cannot delete your own active account.' });
        return;
      }

      await db.delete(staffUsers).where(eq(staffUsers.id, id));
      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'employee.removed',
        entityType: 'staff_user',
        entityId: id,
        summary: `Removed employee ${target.displayName} (${target.email})`,
      });
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to remove employee:', error);
      res.status(500).json({ error: 'Unable to remove employee.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Staff Attendance (Clock In / Out)
// ---------------------------------------------------------------------------

ownerAndHrRouter.get(
  '/staff/attendance',
  requireAuth,
  requirePermission(['attendance.self', 'attendance.manage']),
  async (req: AuthRequest, res: Response) => {
    try {
      const canManageAll =
        req.staff!.isPrimaryOwner || req.staff!.permissions.includes('attendance.manage');
      const date =
        typeof req.query.date === 'string' && isValidDateString(req.query.date)
          ? req.query.date
          : null;

      const conditions = [];
      if (!canManageAll) {
        conditions.push(eq(attendanceLogs.staffUserId, req.staff!.id));
      }
      if (date) {
        conditions.push(eq(attendanceLogs.workDate, date));
      }

      const rows = await db
        .select({
          id: attendanceLogs.id,
          staffUserId: attendanceLogs.staffUserId,
          staffName: staffUsers.displayName,
          staffRole: staffUsers.role,
          workDate: attendanceLogs.workDate,
          clockInAt: attendanceLogs.clockInAt,
          clockOutAt: attendanceLogs.clockOutAt,
          minutesWorked: attendanceLogs.minutesWorked,
          status: attendanceLogs.status,
          notes: attendanceLogs.notes,
        })
        .from(attendanceLogs)
        .innerJoin(staffUsers, eq(attendanceLogs.staffUserId, staffUsers.id))
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(desc(attendanceLogs.clockInAt))
        .limit(120);

      res.json({ logs: rows, canManageAll });
    } catch (error) {
      console.error('Failed to load attendance logs:', error);
      res.status(500).json({ error: 'Unable to load attendance logs.' });
    }
  },
);

ownerAndHrRouter.post(
  '/staff/attendance/clock-in',
  requireAuth,
  requirePermission('attendance.self'),
  async (req: AuthRequest, res: Response) => {
    try {
      const today = getEatTodayString();
      const [openShift] = await db
        .select()
        .from(attendanceLogs)
        .where(
          and(
            eq(attendanceLogs.staffUserId, req.staff!.id),
            eq(attendanceLogs.workDate, today),
            isNull(attendanceLogs.clockOutAt),
          ),
        )
        .limit(1);

      if (openShift) {
        res.status(409).json({ error: 'You are already clocked in for today.' });
        return;
      }

      const [created] = await db
        .insert(attendanceLogs)
        .values({
          staffUserId: req.staff!.id,
          workDate: today,
          status: 'on_duty',
          notes: typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 240) || null : null,
        })
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'attendance.clock_in',
        entityType: 'attendance_log',
        entityId: created.id,
        summary: `${req.staff!.displayName} clocked in (${today})`,
      });

      res.status(201).json({ log: created });
    } catch (error) {
      console.error('Clock-in failed:', error);
      res.status(500).json({ error: 'Unable to clock in right now.' });
    }
  },
);

ownerAndHrRouter.post(
  '/staff/attendance/clock-out',
  requireAuth,
  requirePermission('attendance.self'),
  async (req: AuthRequest, res: Response) => {
    try {
      const [openShift] = await db
        .select()
        .from(attendanceLogs)
        .where(
          and(
            eq(attendanceLogs.staffUserId, req.staff!.id),
            isNull(attendanceLogs.clockOutAt),
          ),
        )
        .orderBy(desc(attendanceLogs.clockInAt))
        .limit(1);

      if (!openShift) {
        res.status(404).json({ error: 'No active clock-in session found.' });
        return;
      }

      const now = new Date();
      const minutesWorked = Math.max(
        1,
        Math.round((now.getTime() - new Date(openShift.clockInAt).getTime()) / 60_000),
      );

      const [updated] = await db
        .update(attendanceLogs)
        .set({
          clockOutAt: now,
          minutesWorked,
          status: 'clocked_out',
        })
        .where(eq(attendanceLogs.id, openShift.id))
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'attendance.clock_out',
        entityType: 'attendance_log',
        entityId: updated.id,
        summary: `${req.staff!.displayName} clocked out (${minutesWorked} min)`,
      });

      res.json({ log: updated });
    } catch (error) {
      console.error('Clock-out failed:', error);
      res.status(500).json({ error: 'Unable to clock out right now.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Shift Scheduling
// ---------------------------------------------------------------------------

ownerAndHrRouter.get(
  '/staff/shifts',
  requireAuth,
  requirePermission(['shifts.view', 'shifts.manage']),
  async (req: AuthRequest, res: Response) => {
    try {
      const canManage = req.staff!.isPrimaryOwner || req.staff!.permissions.includes('shifts.manage');
      const rows = await db
        .select({
          id: shiftSchedules.id,
          staffUserId: shiftSchedules.staffUserId,
          staffName: staffUsers.displayName,
          staffRole: staffUsers.role,
          shiftDate: shiftSchedules.shiftDate,
          startTime: shiftSchedules.startTime,
          endTime: shiftSchedules.endTime,
          roleArea: shiftSchedules.roleArea,
          notes: shiftSchedules.notes,
          assignedBy: shiftSchedules.assignedBy,
        })
        .from(shiftSchedules)
        .innerJoin(staffUsers, eq(shiftSchedules.staffUserId, staffUsers.id))
        .where(canManage ? undefined : eq(shiftSchedules.staffUserId, req.staff!.id))
        .orderBy(desc(shiftSchedules.shiftDate), asc(shiftSchedules.startTime))
        .limit(120);

      res.json({ shifts: rows, canManage });
    } catch (error) {
      console.error('Failed to load shifts:', error);
      res.status(500).json({ error: 'Unable to load shifts.' });
    }
  },
);

ownerAndHrRouter.post(
  '/staff/shifts',
  requireAuth,
  requirePermission('shifts.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const staffUserId = Number(body.staffUserId);
      const shiftDate = String(body.shiftDate ?? '').trim();
      const startTime = String(body.startTime ?? '').trim();
      const endTime = String(body.endTime ?? '').trim();
      const roleArea = String(body.roleArea ?? 'Main floor').trim().slice(0, 80);

      if (!Number.isInteger(staffUserId) || !isValidDateString(shiftDate) || !startTime || !endTime) {
        res.status(400).json({ error: 'Staff member, date, start time, and end time are required.' });
        return;
      }

      const [created] = await db
        .insert(shiftSchedules)
        .values({
          staffUserId,
          shiftDate,
          startTime,
          endTime,
          roleArea,
          notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 300) || null : null,
          assignedBy: req.staff!.email,
        })
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'shift.assigned',
        entityType: 'shift_schedule',
        entityId: created.id,
        summary: `Scheduled shift on ${shiftDate} ${startTime}–${endTime} (${roleArea})`,
      });

      res.status(201).json({ shift: created });
    } catch (error) {
      console.error('Failed to create shift:', error);
      res.status(500).json({ error: 'Unable to schedule shift.' });
    }
  },
);

ownerAndHrRouter.delete(
  '/staff/shifts/:id',
  requireAuth,
  requirePermission('shifts.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const [deleted] = await db.delete(shiftSchedules).where(eq(shiftSchedules.id, id)).returning();
      if (!deleted) {
        res.status(404).json({ error: 'Shift not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Failed to delete shift:', error);
      res.status(500).json({ error: 'Unable to remove shift.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Salary Records / Payroll
// ---------------------------------------------------------------------------

ownerAndHrRouter.get(
  '/staff/salaries',
  requireAuth,
  requirePermission('salaries.manage'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          id: salaryRecords.id,
          staffUserId: salaryRecords.staffUserId,
          staffName: staffUsers.displayName,
          staffRole: staffUsers.role,
          payPeriod: salaryRecords.payPeriod,
          baseSalaryKes: salaryRecords.baseSalaryKes,
          bonusKes: salaryRecords.bonusKes,
          deductionsKes: salaryRecords.deductionsKes,
          netPayKes: salaryRecords.netPayKes,
          status: salaryRecords.status,
          paymentMethod: salaryRecords.paymentMethod,
          referenceCode: salaryRecords.referenceCode,
          paidAt: salaryRecords.paidAt,
          recordedBy: salaryRecords.recordedBy,
        })
        .from(salaryRecords)
        .innerJoin(staffUsers, eq(salaryRecords.staffUserId, staffUsers.id))
        .orderBy(desc(salaryRecords.payPeriod), asc(staffUsers.displayName))
        .limit(120);

      res.json({ records: rows });
    } catch (error) {
      console.error('Failed to load salary records:', error);
      res.status(500).json({ error: 'Unable to load payroll records.' });
    }
  },
);

ownerAndHrRouter.post(
  '/staff/salaries',
  requireAuth,
  requirePermission('salaries.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const body = req.body ?? {};
      const staffUserId = Number(body.staffUserId);
      const payPeriod = String(body.payPeriod ?? getEatTodayString().slice(0, 7)).slice(0, 7);
      const baseSalaryKes = Math.max(0, Math.round(Number(body.baseSalaryKes ?? 0)));
      const bonusKes = Math.max(0, Math.round(Number(body.bonusKes ?? 0)));
      const deductionsKes = Math.max(0, Math.round(Number(body.deductionsKes ?? 0)));
      const netPayKes = Math.max(0, baseSalaryKes + bonusKes - deductionsKes);
      const status = body.status === 'paid' ? 'paid' : 'pending';
      const methodRaw = String(body.paymentMethod ?? 'bank_transfer');
      const paymentMethod: PaymentMethod =
        methodRaw === 'cash' || methodRaw === 'mpesa' || methodRaw === 'card'
          ? methodRaw
          : 'bank_transfer';

      if (!Number.isInteger(staffUserId) || !/^\d{4}-\d{2}$/.test(payPeriod)) {
        res.status(400).json({ error: 'Valid employee and YYYY-MM pay period are required.' });
        return;
      }

      const [created] = await db
        .insert(salaryRecords)
        .values({
          staffUserId,
          payPeriod,
          baseSalaryKes,
          bonusKes,
          deductionsKes,
          netPayKes,
          status,
          paymentMethod,
          referenceCode: typeof body.referenceCode === 'string' ? body.referenceCode.trim().slice(0, 80) || null : null,
          paidAt: status === 'paid' ? new Date() : null,
          recordedBy: req.staff!.email,
        })
        .returning();

      await writeAuditLog({
        actorEmail: req.staff!.email,
        actorRole: req.staff!.role,
        action: 'salary.recorded',
        entityType: 'salary_record',
        entityId: created.id,
        summary: `Recorded ${payPeriod} payroll entry KSh ${netPayKes.toLocaleString()} (${status})`,
      });

      res.status(201).json({ record: created });
    } catch (error) {
      console.error('Failed to record salary:', error);
      res.status(500).json({ error: 'Unable to save payroll record.' });
    }
  },
);

ownerAndHrRouter.patch(
  '/staff/salaries/:id',
  requireAuth,
  requirePermission('salaries.manage'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const status = req.body?.status === 'paid' ? 'paid' : 'pending';
      const [updated] = await db
        .update(salaryRecords)
        .set({
          status,
          paidAt: status === 'paid' ? new Date() : null,
          referenceCode:
            typeof req.body?.referenceCode === 'string'
              ? req.body.referenceCode.trim().slice(0, 80) || null
              : undefined,
        })
        .where(eq(salaryRecords.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Payroll record not found.' });
        return;
      }
      res.json({ record: updated });
    } catch (error) {
      console.error('Failed to update salary record:', error);
      res.status(500).json({ error: 'Unable to update payroll record.' });
    }
  },
);

// ---------------------------------------------------------------------------
// Audit / Activity Logs (with search & action filter)
// ---------------------------------------------------------------------------

ownerAndHrRouter.get(
  '/staff/activity-logs',
  requireAuth,
  requirePermission('audit.view'),
  async (req: AuthRequest, res: Response) => {
    try {
      const limit = Math.min(250, Math.max(20, Number(req.query.limit ?? 120)));
      const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const rows = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(limit);

      const filtered = q
        ? rows.filter(
            (r) =>
              r.action.toLowerCase().includes(q) ||
              r.summary.toLowerCase().includes(q) ||
              (r.actorEmail ?? '').toLowerCase().includes(q) ||
              r.entityType.toLowerCase().includes(q),
          )
        : rows;

      res.json({ logs: filtered });
    } catch (error) {
      console.error('Failed to load activity logs:', error);
      res.status(500).json({ error: 'Unable to load activity logs.' });
    }
  },
);
