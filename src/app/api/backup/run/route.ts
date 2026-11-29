import { json, requireViewer } from "@/lib/auth";
import {
  authorizeBackupSecret,
  backupSecretConfigured,
  runBackup,
  type BackupTrigger,
} from "@/lib/backup";

/**
 * POST /api/backup/run
 * Auth: Bearer BACKUP_SECRET (cron) OR signed-in Cursor viewer (manual).
 * Read-only export → stores JSON in app_backups; never truncates live tables.
 */
export async function POST(request: Request) {
  const bySecret = authorizeBackupSecret(request);
  let trigger: BackupTrigger = "cron";
  let force = false;

  if (!bySecret) {
    const viewer = await requireViewer(request);
    if (viewer instanceof Response) {
      if (!backupSecretConfigured()) {
        return json(
          {
            error:
              "Não autorizado. Configure BACKUP_SECRET ou entre com sua conta Cursor.",
          },
          { status: 401 },
        );
      }
      return json({ error: "Não autorizado" }, { status: 401 });
    }
    trigger = "manual";
    try {
      const body = (await request.json().catch(() => ({}))) as { force?: boolean };
      force = body.force === true;
    } catch {
      force = false;
    }
  } else {
    const url = new URL(request.url);
    force = url.searchParams.get("force") === "1";
    try {
      const body = (await request.json().catch(() => ({}))) as {
        force?: boolean;
        trigger?: string;
      };
      if (body.force === true) force = true;
      if (body.trigger === "cron" || body.trigger === "manual" || body.trigger === "lazy") {
        trigger = body.trigger;
      }
    } catch {
      /* empty body is fine for cron */
    }
  }

  const result = await runBackup(trigger, {
    force,
    includePayload: bySecret,
  });

  return json({
    ok: true,
    skipped: result.skipped,
    reason: result.reason,
    backup: result.backup
      ? {
          id: result.backup.id,
          dayKey: result.backup.day_key,
          trigger: result.backup.trigger,
          rowCounts: result.backup.row_counts,
          createdAt: result.backup.created_at,
          ...(result.backup.payload ? { payload: result.backup.payload } : {}),
        }
      : undefined,
    webhook: result.webhook,
  });
}
