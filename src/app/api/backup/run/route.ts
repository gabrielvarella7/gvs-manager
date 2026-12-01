import { json, requireViewer } from "@/lib/auth";
import {
  authorizeBackupSecret,
  backupSecretConfigured,
  runBackup,
  type BackupTrigger,
} from "@/lib/backup";

/**
 * POST /api/backup/run
 * Auth: Bearer BACKUP_SECRET (full DB cron) OR signed-in viewer (own data only).
 * Read-only export → stores JSON in app_backups; never truncates live tables.
 * HTTP response is metadata only — never returns the backup payload body
 * (full multi-tenant data stays in DB / optional webhook, not in this response).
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

    const result = await runBackup(trigger, {
      force,
      includePayload: false,
      owner: { sub: viewer.sub, stage: viewer.stage },
    });

    return json(backupRunResponse(result));
  }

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

  // Service credential: full-database snapshot stored server-side (no owner scope).
  // Do not echo the payload over HTTP — only metadata for cron/ops.
  const result = await runBackup(trigger, {
    force,
    includePayload: false,
  });

  return json(backupRunResponse(result));
}

function backupRunResponse(result: Awaited<ReturnType<typeof runBackup>>) {
  return {
    ok: true as const,
    skipped: result.skipped,
    reason: result.reason,
    backup: result.backup
      ? {
          id: result.backup.id,
          dayKey: result.backup.day_key,
          trigger: result.backup.trigger,
          rowCounts: result.backup.row_counts,
          createdAt: result.backup.created_at,
        }
      : undefined,
    webhook: result.webhook,
  };
}
