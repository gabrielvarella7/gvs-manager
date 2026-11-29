import { json, requireViewer } from "@/lib/auth";
import { listBackupsForOwner } from "@/lib/backup";

/** GET /api/backup — metadados dos backups do viewer (+ sistema). */
export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;

  const url = new URL(request.url);
  const limitRaw = Number(url.searchParams.get("limit") ?? "60");
  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(Math.trunc(limitRaw), 1), 200)
    : 60;

  const owner = { sub: viewer.sub, stage: viewer.stage };
  const backups = await listBackupsForOwner(owner, limit);

  return json({
    backups: backups.map((b) => ({
      id: b.id,
      dayKey: b.day_key,
      trigger: b.trigger,
      // Never expose other owners' aggregate counts from a full snapshot as "yours".
      rowCounts:
        b.owner_sub == null
          ? { scoped: "own-data-on-download" }
          : b.row_counts,
      createdAt: b.created_at,
      scope: b.owner_sub == null ? "system" : "owner",
    })),
  });
}
