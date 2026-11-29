import { json, requireViewer } from "@/lib/auth";
import { getBackup, restoreFromPayload, type BackupPayload } from "@/lib/backup";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/backup/:id — baixa o JSON completo do backup. */
export async function GET(request: Request, ctx: Ctx) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;

  const { id } = await ctx.params;
  const backup = await getBackup(id);
  if (!backup) {
    return json({ error: "Backup não encontrado" }, { status: 404 });
  }

  return json({
    id: backup.id,
    dayKey: backup.day_key,
    trigger: backup.trigger,
    rowCounts: backup.row_counts,
    createdAt: backup.created_at,
    payload: backup.payload,
  });
}

/**
 * POST /api/backup/:id — restaura por upsert (nunca DELETE/TRUNCATE).
 * Body: { "confirm": "RESTORE" }
 */
export async function POST(request: Request, ctx: Ctx) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;

  const body = (await request.json().catch(() => ({}))) as {
    confirm?: string;
    payload?: BackupPayload;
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

  const { id } = await ctx.params;
  let payload = body.payload;
  if (!payload) {
    const backup = await getBackup(id);
    if (!backup) {
      return json({ error: "Backup não encontrado" }, { status: 404 });
    }
    payload = backup.payload;
  }

  const stats = await restoreFromPayload(payload);
  return json({ ok: true, mode: "upsert-only", stats });
}
