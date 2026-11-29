import { timingSafeEqual } from "node:crypto";
import { sql } from "./db";

export const BACKUP_TZ = "America/Sao_Paulo";
export const BACKUP_RETENTION_DAYS = 30;
export const BACKUP_FORMAT_VERSION = 1;

export type BackupTrigger = "cron" | "manual" | "lazy";

export type BackupPayload = {
  version: number;
  exportedAt: string;
  timezone: string;
  dayKey: string;
  tables: {
    profiles: Record<string, unknown>[];
    user_settings: Record<string, unknown>[];
    materias: Record<string, unknown>[];
    topicos: Record<string, unknown>[];
    assuntos: Record<string, unknown>[];
    historico: Record<string, unknown>[];
    import_runs: Record<string, unknown>[];
  };
};

export type BackupMeta = {
  id: string;
  day_key: string;
  trigger: string;
  row_counts: Record<string, number>;
  created_at: string;
};

export type BackupRunResult = {
  skipped: boolean;
  reason?: string;
  backup?: BackupMeta & { payload?: BackupPayload };
  webhook?: { ok: boolean; status?: number; error?: string };
};

/** YYYY-MM-DD in America/Sao_Paulo (no DST since 2019). */
export function saoPauloDayKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BACKUP_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function backupSecretConfigured(): boolean {
  return (process.env.BACKUP_SECRET?.trim() ?? "") !== "";
}

export function authorizeBackupSecret(request: Request): boolean {
  const expected = process.env.BACKUP_SECRET?.trim() ?? "";
  if (expected === "") return false;
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return false;
  return secretsEqual(match[1].trim(), expected);
}

function secretsEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export async function exportAllData(dayKey = saoPauloDayKey()): Promise<BackupPayload> {
  const [
    profiles,
    user_settings,
    materias,
    topicos,
    assuntos,
    historico,
    import_runs,
  ] = await Promise.all([
    sql<Record<string, unknown>>(
      `select id, owner_sub, stage, nome, identificacao, concurso, cargo,
              created_at::text, updated_at::text
       from profiles order by created_at`,
    ),
    sql<Record<string, unknown>>(
      `select owner_sub, stage, active_profile_id from user_settings
       order by owner_sub, stage`,
    ),
    sql<Record<string, unknown>>(
      `select id, profile_id, nome, sort_order, created_at::text
       from materias order by sort_order, created_at`,
    ),
    sql<Record<string, unknown>>(
      `select id, materia_id, nome, sort_order, created_at::text
       from topicos order by sort_order, created_at`,
    ),
    sql<Record<string, unknown>>(
      `select id, topico_id, nome, sort_order, created_at::text
       from assuntos order by sort_order, created_at`,
    ),
    sql<Record<string, unknown>>(
      `select id, assunto_id, acertos, quantidade, percentual, created_at::text
       from historico order by created_at`,
    ),
    sql<Record<string, unknown>>(
      `select id, profile_id, import_key, stats, created_at::text
       from import_runs order by created_at`,
    ),
  ]);

  return {
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    timezone: BACKUP_TZ,
    dayKey,
    tables: {
      profiles,
      user_settings,
      materias,
      topicos,
      assuntos,
      historico,
      import_runs,
    },
  };
}

function rowCounts(payload: BackupPayload): Record<string, number> {
  return Object.fromEntries(
    Object.entries(payload.tables).map(([k, rows]) => [k, rows.length]),
  );
}

async function pruneOldBackups(): Promise<void> {
  await sql(
    `delete from app_backups
     where created_at < now() - ($1::text || ' days')::interval`,
    [String(BACKUP_RETENTION_DAYS)],
  );
}

async function postWebhook(payload: BackupPayload): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
}> {
  const url = process.env.BACKUP_WEBHOOK_URL?.trim() ?? "";
  if (url === "") return { ok: true };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      return { ok: false, status: res.status, error: `webhook HTTP ${res.status}` };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "webhook failed",
    };
  }
}

/**
 * Read-only export of all ScorePulse tables. Never truncates or deletes live data.
 * Skips when a backup for today (America/Sao_Paulo) already exists, unless force.
 */
export async function runBackup(
  trigger: BackupTrigger,
  opts: { force?: boolean; includePayload?: boolean } = {},
): Promise<BackupRunResult> {
  const dayKey = saoPauloDayKey();
  const force = opts.force === true;

  if (!force) {
    const existing = await sql<{ id: string }>(
      `select id from app_backups where day_key = $1 order by created_at desc limit 1`,
      [dayKey],
    );
    if (existing[0]) {
      return {
        skipped: true,
        reason: `já existe backup para ${dayKey}`,
        backup: {
          id: existing[0].id,
          day_key: dayKey,
          trigger,
          row_counts: {},
          created_at: "",
        },
      };
    }
  }

  const payload = await exportAllData(dayKey);
  const counts = rowCounts(payload);

  const rows = await sql<{
    id: string;
    day_key: string;
    trigger: string;
    row_counts: Record<string, number>;
    created_at: string;
  }>(
    `insert into app_backups (day_key, trigger, payload, row_counts)
     values ($1, $2, $3::jsonb, $4::jsonb)
     returning id, day_key, trigger, row_counts, created_at::text`,
    [dayKey, trigger, JSON.stringify(payload), JSON.stringify(counts)],
  );

  await pruneOldBackups();
  const webhook = await postWebhook(payload);

  const meta = rows[0];
  return {
    skipped: false,
    backup: {
      id: meta.id,
      day_key: meta.day_key,
      trigger: meta.trigger,
      row_counts: meta.row_counts,
      created_at: meta.created_at,
      ...(opts.includePayload ? { payload } : {}),
    },
    webhook,
  };
}

/** Fire-and-forget safe: only runs after 06:00 America/Sao_Paulo if none today. */
export async function maybeLazyDailyBackup(): Promise<BackupRunResult | null> {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: BACKUP_TZ,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  if (hour < 6) return null;
  return runBackup("lazy", { force: false });
}

export async function listBackups(limit = 60): Promise<BackupMeta[]> {
  return sql<BackupMeta>(
    `select id, day_key, trigger, row_counts, created_at::text
     from app_backups
     order by created_at desc
     limit $1`,
    [limit],
  );
}

export async function getBackup(
  id: string,
): Promise<(BackupMeta & { payload: BackupPayload }) | null> {
  const rows = await sql<BackupMeta & { payload: BackupPayload }>(
    `select id, day_key, trigger, row_counts, payload, created_at::text
     from app_backups where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Restore by upserting rows from a backup payload.
 * Never DELETE/TRUNCATE — only inserts missing or updates existing primary keys.
 */
export async function restoreFromPayload(
  payload: BackupPayload,
): Promise<Record<string, { upserted: number }>> {
  if (payload.version !== BACKUP_FORMAT_VERSION) {
    throw new Error(`Versão de backup não suportada: ${payload.version}`);
  }
  const t = payload.tables;
  const result: Record<string, { upserted: number }> = {};

  for (const row of t.profiles) {
    await sql(
      `insert into profiles (id, owner_sub, stage, nome, identificacao, concurso, cargo, created_at, updated_at)
       values ($1::uuid, $2, $3, $4, $5, $6, $7, coalesce($8::timestamptz, now()), coalesce($9::timestamptz, now()))
       on conflict (id) do update set
         owner_sub = excluded.owner_sub,
         stage = excluded.stage,
         nome = excluded.nome,
         identificacao = excluded.identificacao,
         concurso = excluded.concurso,
         cargo = excluded.cargo,
         updated_at = excluded.updated_at`,
      [
        row.id,
        row.owner_sub,
        row.stage,
        row.nome,
        row.identificacao ?? "",
        row.concurso ?? "",
        row.cargo ?? "",
        row.created_at ?? null,
        row.updated_at ?? null,
      ],
    );
  }
  result.profiles = { upserted: t.profiles.length };

  for (const row of t.user_settings) {
    await sql(
      `insert into user_settings (owner_sub, stage, active_profile_id)
       values ($1, $2, $3::uuid)
       on conflict (owner_sub, stage) do update set
         active_profile_id = excluded.active_profile_id`,
      [row.owner_sub, row.stage, row.active_profile_id ?? null],
    );
  }
  result.user_settings = { upserted: t.user_settings.length };

  for (const row of t.materias) {
    await sql(
      `insert into materias (id, profile_id, nome, sort_order, created_at)
       values ($1::uuid, $2::uuid, $3, $4, coalesce($5::timestamptz, now()))
       on conflict (id) do update set
         profile_id = excluded.profile_id,
         nome = excluded.nome,
         sort_order = excluded.sort_order`,
      [row.id, row.profile_id, row.nome, row.sort_order ?? 0, row.created_at ?? null],
    );
  }
  result.materias = { upserted: t.materias.length };

  for (const row of t.topicos) {
    await sql(
      `insert into topicos (id, materia_id, nome, sort_order, created_at)
       values ($1::uuid, $2::uuid, $3, $4, coalesce($5::timestamptz, now()))
       on conflict (id) do update set
         materia_id = excluded.materia_id,
         nome = excluded.nome,
         sort_order = excluded.sort_order`,
      [row.id, row.materia_id, row.nome, row.sort_order ?? 0, row.created_at ?? null],
    );
  }
  result.topicos = { upserted: t.topicos.length };

  for (const row of t.assuntos) {
    await sql(
      `insert into assuntos (id, topico_id, nome, sort_order, created_at)
       values ($1::uuid, $2::uuid, $3, $4, coalesce($5::timestamptz, now()))
       on conflict (id) do update set
         topico_id = excluded.topico_id,
         nome = excluded.nome,
         sort_order = excluded.sort_order`,
      [row.id, row.topico_id, row.nome, row.sort_order ?? 0, row.created_at ?? null],
    );
  }
  result.assuntos = { upserted: t.assuntos.length };

  for (const row of t.historico) {
    await sql(
      `insert into historico (id, assunto_id, acertos, quantidade, percentual, created_at)
       values ($1::uuid, $2::uuid, $3, $4, $5, coalesce($6::timestamptz, now()))
       on conflict (id) do update set
         assunto_id = excluded.assunto_id,
         acertos = excluded.acertos,
         quantidade = excluded.quantidade,
         percentual = excluded.percentual`,
      [
        row.id,
        row.assunto_id,
        row.acertos,
        row.quantidade,
        row.percentual,
        row.created_at ?? null,
      ],
    );
  }
  result.historico = { upserted: t.historico.length };

  for (const row of t.import_runs) {
    await sql(
      `insert into import_runs (id, profile_id, import_key, stats, created_at)
       values ($1::uuid, $2::uuid, $3, coalesce($4::jsonb, '{}'::jsonb), coalesce($5::timestamptz, now()))
       on conflict (id) do update set
         profile_id = excluded.profile_id,
         import_key = excluded.import_key,
         stats = excluded.stats`,
      [
        row.id,
        row.profile_id,
        row.import_key,
        JSON.stringify(row.stats ?? {}),
        row.created_at ?? null,
      ],
    );
  }
  result.import_runs = { upserted: t.import_runs.length };

  return result;
}
