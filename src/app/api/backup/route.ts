import { json, requireViewer } from "@/lib/auth";
import { listBackups } from "@/lib/backup";

/** GET /api/backup — lista metadados dos backups (requer login Cursor). */
export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;

  const url = new URL(request.url);
  const limitRaw = Number(url.searchParams.get("limit") ?? "60");
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(Math.trunc(limitRaw), 1), 200)
    : 60;

  const backups = await listBackups(limit);
  return json({
    backups: backups.map((b) => ({
      id: b.id,
      dayKey: b.day_key,
      trigger: b.trigger,
      rowCounts: b.row_counts,
      createdAt: b.created_at,
    })),
  });
}
