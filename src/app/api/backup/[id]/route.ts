import { json, requireViewer } from "@/lib/auth";
import {
  backupVisibleToOwner,
  getBackup,
  restoreFromPayload,
  scopePayloadToOwner,
} from "@/lib/backup";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/backup/:id — JSON do backup, filtrado ao owner_sub do viewer. */
export async function GET(request: Request, ctx: Ctx) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;

  const owner = { sub: viewer.sub, stage: viewer.stage };
  const { id } = await ctx.params;
  const backup = await getBackup(id);
  if (!backup || !backupVisibleToOwner(backup, owner)) {
    return json({ error: "Backup não encontrado" }, { status: 404 });
  }

  const payload = scopePayloadToOwner(backup.payload, owner);

  return json({
    id: backup.id,
    dayKey: backup.day_key,
    trigger: backup.trigger,
    rowCounts: Object.fromEntries(
      Object.entries(payload.tables).map(([k, rows]) => [k, rows.length]),
    ),
    createdAt: backup.created_at,
    payload,
  });
}

/**
 * POST /api/backup/:id — restaura só dados do viewer (upsert, nunca DELETE/TRUNCATE).
 * Body: { "confirm": "RESTORE" } — client-supplied payload is rejected.
 */
export async function POST(request: Request, ctx: Ctx) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;

  const body = (await request.json().catch(() => ({}))) as {
    confirm?: string;
    payload?: unknown;
  };
  if (body.confirm !== "RESTORE") {
    return json(
      {
        error:
          'Confirmação necessária. Envie { "confirm": "RESTORE" } para restaurar por upsert (sem apagar dados extras).',
      },
      { status: 400 },
    );
  }
  if (body.payload !== undefined) {
    return json(
      {
        error:
          "Payload customizado não é aceito. Restaure apenas a partir de um backup armazenado.",
      },
      { status: 400 },
    );
  }

  const owner = { sub: viewer.sub, stage: viewer.stage };
  const { id } = await ctx.params;
  const backup = await getBackup(id);
  if (!backup || !backupVisibleToOwner(backup, owner)) {
    return json({ error: "Backup não encontrado" }, { status: 404 });
  }

  const stats = await restoreFromPayload(backup.payload, owner);
  return json({ ok: true, mode: "upsert-only-owner-scoped", stats });
}
