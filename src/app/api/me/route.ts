import { json, requireViewer } from "@/lib/auth";
import { maybeLazyDailyBackup } from "@/lib/backup";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;

  // Fallback se o cron externo falhar: após 06:00 America/Sao_Paulo, backup só deste viewer.
  let dailyBackup: { skipped: boolean; id?: string } | undefined;
  try {
    const result = await maybeLazyDailyBackup({
      sub: viewer.sub,
      stage: viewer.stage,
    });
    if (result) {
      dailyBackup = {
        skipped: result.skipped,
        id: result.backup?.id,
      };
    }
  } catch {
    /* backup nunca deve derrubar o /api/me */
  }

  return json({
    name: viewer.name,
    email: viewer.email,
    simulated: viewer.simulated,
    stage: viewer.stage,
    dailyBackup,
  });
}
