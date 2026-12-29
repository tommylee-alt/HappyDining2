import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { auditLogs, staffUsers, users, type StaffRole } from './schema.ts';

export interface VerifiedStaffProfile {
  userId: number;
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole;
  isActive: boolean;
}

export async function upsertUserAndLoadStaff(
  uid: string,
  email: string,
  displayName?: string | null,
): Promise<{ userId: number; staff: VerifiedStaffProfile | null }> {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const [userRow] = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: displayName?.trim() || null,
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          displayName: displayName?.trim() || null,
          lastLoginAt: new Date(),
        },
      })
      .returning();

    const [staffRow] = await db
      .select()
      .from(staffUsers)
      .where(eq(staffUsers.email, normalizedEmail))
      .limit(1);

    if (!staffRow || !staffRow.isActive) {
      return { userId: userRow.id, staff: null };
    }

    if (staffRow.userId !== userRow.id) {
      await db
        .update(staffUsers)
        .set({ userId: userRow.id, updatedAt: new Date() })
        .where(eq(staffUsers.id, staffRow.id));
    }

    return {
      userId: userRow.id,
      staff: {
        userId: userRow.id,
        uid: userRow.uid,
        email: staffRow.email,
        displayName: staffRow.displayName || userRow.displayName || normalizedEmail,
        role: staffRow.role,
        isActive: staffRow.isActive,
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
