import type { Response } from 'express';
import { db } from '../db/index.ts';
import {
  staffNotifications,
  type StaffAlertCategory,
  type StaffAlertSeverity,
} from '../db/schema.ts';

interface SseClient {
  id: number;
  res: Response;
  staffId: number;
  role: string;
  isPrimaryOwner: boolean;
}

const clients = new Set<SseClient>();
let nextClientId = 1;

export function registerNotificationClient(
  res: Response,
  meta: { staffId: number; role: string; isPrimaryOwner: boolean },
): () => void {
  const client: SseClient = {
    id: nextClientId++,
    res,
    ...meta,
  };
  clients.add(client);

  // Send keepalive comment every 25s so proxies keep the SSE connection warm
  const timer = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clients.delete(client);
      clearInterval(timer);
    }
  }, 25_000);

  return () => {
    clearInterval(timer);
    clients.delete(client);
  };
}

export async function emitStaffAlert(input: {
  category: StaffAlertCategory;
  severity?: StaffAlertSeverity;
  title: string;
  body: string;
  targetRoles?: string[];
  targetStaffId?: number | null;
  entityType?: string | null;
  entityId?: string | number | null;
}) {
  try {
    const [saved] = await db
      .insert(staffNotifications)
      .values({
        category: input.category,
        severity: input.severity ?? 'info',
        title: input.title.slice(0, 160),
        body: input.body.slice(0, 600),
        targetRoles: input.targetRoles ?? [],
        targetStaffId: input.targetStaffId ?? null,
        entityType: input.entityType ?? null,
        entityId: input.entityId != null ? String(input.entityId) : null,
        readBy: [],
      })
      .returning();

    if (!saved) return null;

    const payload = `event: notification\ndata: ${JSON.stringify(saved)}\n\n`;
    for (const client of clients) {
      const roleMatch =
        client.isPrimaryOwner ||
        client.role === 'owner' ||
        client.role === 'admin' ||
        !saved.targetRoles.length ||
        saved.targetRoles.includes(client.role);
      const userMatch = !saved.targetStaffId || saved.targetStaffId === client.staffId;
      if (roleMatch && userMatch) {
        try {
          client.res.write(payload);
        } catch {
          clients.delete(client);
        }
      }
    }
    return saved;
  } catch (error) {
    console.error('Failed to emit staff notification:', error);
    return null;
  }
}
