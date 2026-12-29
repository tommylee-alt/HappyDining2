import crypto from 'node:crypto';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  ownerSetupState,
  staffUsers,
  userSessions,
  users,
  type StaffRole,
} from './schema.ts';
import { resolvePermissions, type PermissionKey } from '../lib/permissions.ts';
import { emitStaffAlert } from '../server/realtime.ts';

export interface VerifiedStaffProfile {
  id: number;
  userId: number;
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole;
  isPrimaryOwner: boolean;
  isActive: boolean;
  emailVerified: boolean;
  permissions: PermissionKey[];
  preferredTheme: 'light' | 'dark';
  mfaEnabled: boolean;
  phone: string | null;
  jobTitle: string | null;
}

export interface SessionContext {
  sessionKey?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}

function hashIp(ip?: string | null): string | null {
  if (!ip) return null;
  return crypto.createHash('sha256').update(ip).digest('hex').slice(0, 24);
}

function deriveDeviceLabel(userAgent?: string | null): string {
  if (!userAgent) return 'Web browser';
  const ua = userAgent.toLowerCase();
  const os = ua.includes('android')
    ? 'Android'
    : ua.includes('iphone') || ua.includes('ipad')
      ? 'iOS'
      : ua.includes('windows')
        ? 'Windows'
        : ua.includes('mac os')
          ? 'macOS'
          : ua.includes('linux')
            ? 'Linux'
            : 'Device';
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('chrome/')
      ? 'Chrome'
      : ua.includes('firefox/')
        ? 'Firefox'
        : ua.includes('safari/')
          ? 'Safari'
          : 'Browser';
  return `${browser} on ${os}`;
}

export async function getOwnerSetupState() {
  const [row] = await db
    .select()
    .from(ownerSetupState)
    .where(eq(ownerSetupState.id, 1))
    .limit(1);
  return (
    row ?? {
      id: 1,
      authorizedEmail: 'bruce2005510@gmail.com',
      ownerFullName: 'BRUCE ODHIAMBO',
      isClaimed: false,
      ownerUid: null,
      ownerUserId: null,
      claimedAt: null,
      emailVerifiedAt: null,
      updatedAt: new Date(),
    }
  );
}

export async function upsertUserAndLoadStaff(
  uid: string,
  email: string,
  displayName?: string | null,
  options?: { emailVerified?: boolean; session?: SessionContext },
): Promise<{
  userId: number;
  staff: VerifiedStaffProfile | null;
  sessionRevoked?: boolean;
  emailNotVerified?: boolean;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  const emailVerified = Boolean(options?.emailVerified);
  try {
    await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: displayName?.trim() || null,
        emailVerified,
        lastLoginAt: new Date(),
      })
      .onConflictDoNothing({ target: users.uid });

    const [existingByUid] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (!existingByUid) {
      throw new Error('Could not load authenticated user record.');
    }

    const [userRow] = await db
      .update(users)
      .set({
        email: normalizedEmail,
        displayName: displayName?.trim() || existingByUid.displayName || null,
        emailVerified,
        lastLoginAt: new Date(),
      })
      .where(eq(users.id, existingByUid.id))
      .returning();

    const [staffRow] = await db
      .select()
      .from(staffUsers)
      .where(sql`lower(${staffUsers.email}) = ${normalizedEmail}`)
      .limit(1);

    // Track/validate session if client provided a session key
    if (options?.session?.sessionKey) {
      const sessionKey = options.session.sessionKey.trim().slice(0, 128);
      if (sessionKey.length >= 12) {
        const [existingSession] = await db
          .select()
          .from(userSessions)
          .where(eq(userSessions.sessionKey, sessionKey))
          .limit(1);

        if (existingSession) {
          if (existingSession.userId !== userRow.id) {
            return { userId: userRow.id, staff: null, sessionRevoked: true };
          }
          if (existingSession.revokedAt) {
            return { userId: userRow.id, staff: null, sessionRevoked: true };
          }
          await db
            .update(userSessions)
            .set({ lastSeenAt: new Date() })
            .where(eq(userSessions.id, existingSession.id));
        } else {
          const ipHash = hashIp(options.session.ipAddress);
          const recentSessions = await db
            .select({ ipHash: userSessions.ipHash, deviceLabel: userSessions.deviceLabel })
            .from(userSessions)
            .where(and(eq(userSessions.userId, userRow.id), isNull(userSessions.revokedAt)))
            .orderBy(desc(userSessions.lastSeenAt))
            .limit(5);

          const deviceLabel = deriveDeviceLabel(options.session.userAgent);
          const isSuspicious =
            recentSessions.length > 0 &&
            ipHash !== null &&
            !recentSessions.some((s) => s.ipHash === ipHash && s.deviceLabel === deviceLabel);

          const inserted = await db
            .insert(userSessions)
            .values({
              userId: userRow.id,
              staffUserId: staffRow?.id ?? null,
              sessionKey,
              deviceLabel,
              userAgent: options.session.userAgent?.slice(0, 280) ?? null,
              ipHash,
              isSuspicious,
            })
            .onConflictDoNothing({ target: userSessions.sessionKey })
            .returning({ id: userSessions.id });

          if (inserted.length === 0) {
            const [racedSession] = await db
              .select()
              .from(userSessions)
              .where(eq(userSessions.sessionKey, sessionKey))
              .limit(1);
            if (racedSession && (racedSession.userId !== userRow.id || racedSession.revokedAt)) {
              return { userId: userRow.id, staff: null, sessionRevoked: true };
            }
          } else if (isSuspicious && staffRow?.isActive) {
            await emitStaffAlert({
              category: 'security',
              severity: 'warning',
              title: 'New device sign-in detected',
              body: `${staffRow.displayName} signed in from ${deviceLabel}. Review active sessions if unfamiliar.`,
              targetRoles: ['owner', 'admin'],
              targetStaffId: staffRow.id,
              entityType: 'user_session',
            });
          }
        }
      }
    }

    if (!emailVerified) {
      return { userId: userRow.id, staff: null, emailNotVerified: true };
    }

    if (!staffRow || !staffRow.isActive) {
      return { userId: userRow.id, staff: null };
    }

    // Bind owner lock defensively: if this row is primary owner, ensure uid matches claimed ownerUid
    if (staffRow.isPrimaryOwner) {
      const setup = await getOwnerSetupState();
      if (setup.isClaimed && setup.ownerUid && setup.ownerUid !== uid) {
        return { userId: userRow.id, staff: null };
      }
    }

    if (staffRow.userId !== userRow.id) {
      await db
        .update(staffUsers)
        .set({ userId: userRow.id, updatedAt: new Date() })
        .where(eq(staffUsers.id, staffRow.id));
    }

    const permissions = resolvePermissions(
      staffRow.role,
      staffRow.isPrimaryOwner,
      staffRow.permissionsOverride,
    );

    return {
      userId: userRow.id,
      staff: {
        id: staffRow.id,
        userId: userRow.id,
        uid: userRow.uid,
        email: staffRow.email,
        displayName: staffRow.displayName || userRow.displayName || normalizedEmail,
        role: staffRow.isPrimaryOwner ? 'owner' : staffRow.role,
        isPrimaryOwner: staffRow.isPrimaryOwner,
        isActive: staffRow.isActive,
        emailVerified: userRow.emailVerified,
        permissions,
        preferredTheme: userRow.preferredTheme,
        mfaEnabled: userRow.mfaEnabled,
        phone: staffRow.phone ?? userRow.phone ?? null,
        jobTitle: staffRow.jobTitle ?? null,
      },
    };
  } catch (error) {
    console.error('Database user/staff sync failed:', error);
    throw new Error('Authentication check failed. Please try again shortly.', { cause: error });
  }
}

export async function writeAuditLog(entry: {
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  summary: string;
  metadata?: Record<string, unknown> | null;
}) {
  try {
    await db.insert(auditLogs).values({
      actorEmail: entry.actorEmail ?? null,
      actorRole: entry.actorRole ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId != null ? String(entry.entityId) : null,
      summary: entry.summary,
      metadata: entry.metadata ?? null,
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}
