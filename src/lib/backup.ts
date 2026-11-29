import { timingSafeEqual } from "node:crypto";
import { sql } from "./db";

export const BACKUP_TZ = "America/Sao_Paulo";
export const BACKUP_RETENTION_DAYS = 30;
export const BACKUP_FORMAT_VERSION = 1;

export type BackupTrigger = "cron" | "manual" | "lazy";

export type BackupOwner = { sub: string; stage: string };

export type BackupPayload = {
  version: number;
  exportedAt: string;
  timezone: string;
  dayKey: string;
  ownerSub?: string;
  stage?: string;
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
  owner_sub: string | null;
  stage: string | null;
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

/** Export all tables, or only rows owned by `owner` when provided. */
export async function exportData(
  dayKey = saoPauloDayKey(),
  owner?: BackupOwner,
): Promise<BackupPayload> {
  const ownerFilter = owner
    ? { clause: "p.owner_sub = $1 and p.stage = $2", params: [owner.sub, owner.stage] as unknown[] }
    : { clause: "true", params: [] as unknown[] };

  const profiles = owner
    ? await sql<Record<string, unknown>>(
        `select id, owner_sub, stage, nome, identificacao, concurso, cargo,
                created_at::text, updated_at::text
         from profiles
         where owner_sub = $1 and stage = $2
         order by created_at`,
        [owner.sub, owner.stage],
      )
    : await sql<Record<string, unknown>>(
        `select id, owner_sub, stage, nome, identificacao, concurso, cargo,
                created_at::text, updated_at::text
         from profiles order by created_at`,
      );

  const user_settings = owner
    ? await sql<Record<string, unknown>>(
        `select owner_sub, stage, active_profile_id from user_settings
         where owner_sub = $1 and stage = $2
         order by owner_sub, stage`,
        [owner.sub, owner.stage],
      )
    : await sql<Record<string, unknown>>(
        `select owner_sub, stage, active_profile_id from user_settings
         order by owner_sub, stage`,
      );

  const materias = await sql<Record<string, unknown>>(
    `select m.id, m.profile_id, m.nome, m.sort_order, m.created_at::text
     from materias m
     join profiles p on p.id = m.profile_id
     where ${ownerFilter.clause}
     order by m.sort_order, m.created_at`,
    ownerFilter.params,
  );

  const topicos = await sql<Record<string, unknown>>(
    `select t.id, t.materia_id, t.nome, t.sort_order, t.created_at::text
     from topicos t
     join materias m on m.id = t.materia_id
     join profiles p on p.id = m.profile_id
     where ${ownerFilter.clause}
     order by t.sort_order, t.created_at`,
    ownerFilter.params,
  );

  const assuntos = await sql<Record<string, unknown>>(
    `select a.id, a.topico_id, a.nome, a.sort_order, a.created_at::text
     from assuntos a
     join topicos t on t.id = a.topico_id
     join materias m on m.id = t.materia_id
     join profiles p on p.id = m.profile_id
     where ${ownerFilter.clause}
     order by a.sort_order, a.created_at`,
    ownerFilter.params,
  );

  const historico = await sql<Record<string, unknown>>(
    `select h.id, h.assunto_id, h.acertos, h.quantidade, h.percentual, h.created_at::text
     from historico h
     join assuntos a on a.id = h.assunto_id
     join topicos t on t.id = a.topico_id
     join materias m on m.id = t.materia_id
     join profiles p on p.id = m.profile_id
     where ${ownerFilter.clause}
     order by h.created_at`,
    ownerFilter.params,
  );

  const import_runs = await sql<Record<string, unknown>>(
    `select r.id, r.profile_id, r.import_key, r.stats, r.created_at::text
     from import_runs r
     join profiles p on p.id = r.profile_id
     where ${ownerFilter.clause}
     order by r.created_at`,
    ownerFilter.params,
  );

  return {
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    timezone: BACKUP_TZ,
    dayKey,
    ...(owner ? { ownerSub: owner.sub, stage: owner.stage } : {}),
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

/** Strip a (possibly full) payload down to one owner's rows. */
export function scopePayloadToOwner(
  payload: BackupPayload,
  owner: BackupOwner,
): BackupPayload {
  const profiles = payload.tables.profiles.filter(
    (r) => r.owner_sub === owner.sub && r.stage === owner.stage,
  );
  const profileIds = new Set(profiles.map((r) => String(r.id)));
  const user_settings = payload.tables.user_settings.filter(
    (r) => r.owner_sub === owner.sub && r.stage === owner.stage,
  );
  const materias = payload.tables.materias.filter((r) =>
    profileIds.has(String(r.profile_id)),
  );
  const materiaIds = new Set(materias.map((r) => String(r.id)));
  const topicos = payload.tables.topicos.filter((r) =>
    materiaIds.has(String(r.materia_id)),
  );
  const topicoIds = new Set(topicos.map((r) => String(r.id)));
  const assuntos = payload.tables.assuntos.filter((r) =>
    topicoIds.has(String(r.topico_id)),
  );
  const assuntoIds = new Set(assuntos.map((r) => String(r.id)));
  const historico = payload.tables.historico.filter((r) =>
    assuntoIds.has(String(r.assunto_id)),
  );
  const import_runs = payload.tables.import_runs.filter((r) =>
    profileIds.has(String(r.profile_id)),
  );

  return {
    ...payload,
    ownerSub: owner.sub,
    stage: owner.stage,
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
 * Read-only export. Never truncates or deletes live data.
 * With `owner`: only that viewer's rows. Without: full DB (cron / BACKUP_SECRET).
 */
export async function runBackup(
  trigger: BackupTrigger,
  opts: {
    force?: boolean;
    includePayload?: boolean;
    owner?: BackupOwner;
  } = {},
): Promise<BackupRunResult> {
  const dayKey = saoPauloDayKey();
  const force = opts.force === true;
  const owner = opts.owner;

  if (!force) {
    const existing = owner
      ? await sql<{ id: string }>(
          `select id from app_backups
           where day_key = $1 and owner_sub = $2 and stage = $3
           order by created_at desc limit 1`,
          [dayKey, owner.sub, owner.stage],
        )
      : await sql<{ id: string }>(
          `select id from app_backups
           where day_key = $1 and owner_sub is null
           order by created_at desc limit 1`,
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
          owner_sub: owner?.sub ?? null,
          stage: owner?.stage ?? null,
          row_counts: {},
          created_at: "",
        },
      };
    }
  }

  const payload = await exportData(dayKey, owner);
  const counts = rowCounts(payload);

  const rows = await sql<{
    id: string;
    day_key: string;
    trigger: string;
    owner_sub: string | null;
    stage: string | null;
    row_counts: Record<string, number>;
    created_at: string;
  }>(
    `insert into app_backups (day_key, trigger, owner_sub, stage, payload, row_counts)
     values ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
     returning id, day_key, trigger, owner_sub, stage, row_counts, created_at::text`,
    [
      dayKey,
      trigger,
      owner?.sub ?? null,
      owner?.stage ?? null,
      JSON.stringify(payload),
      JSON.stringify(counts),
    ],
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
      owner_sub: meta.owner_sub,
      stage: meta.stage,
      row_counts: meta.row_counts,
      created_at: meta.created_at,
      ...(opts.includePayload ? { payload } : {}),
    },
    webhook,
  };
}

/** After 06:00 America/Sao_Paulo, owner-scoped backup if none today. */
export async function maybeLazyDailyBackup(
  owner: BackupOwner,
): Promise<BackupRunResult | null> {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: BACKUP_TZ,
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  if (hour < 6) return null;
  return runBackup("lazy", { force: false, owner });
}

/** List backups visible to an owner: own snapshots + full system (cron) snapshots. */
export async function listBackupsForOwner(
  owner: BackupOwner,
  limit = 60,
): Promise<BackupMeta[]> {
  return sql<BackupMeta>(
    `select id, day_key, trigger, owner_sub, stage, row_counts, created_at::text
     from app_backups
     where (owner_sub = $1 and stage = $2)
        or owner_sub is null
     order by created_at desc
     limit $3`,
    [owner.sub, owner.stage, limit],
  );
}

export async function getBackup(
  id: string,
): Promise<(BackupMeta & { payload: BackupPayload }) | null> {
  const rows = await sql<BackupMeta & { payload: BackupPayload }>(
    `select id, day_key, trigger, owner_sub, stage, row_counts, payload, created_at::text
     from app_backups where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/** Backup visible to owner if it is theirs or a full system backup. */
export function backupVisibleToOwner(
  backup: BackupMeta,
  owner: BackupOwner,
): boolean {
  if (backup.owner_sub == null) return true;
  return backup.owner_sub === owner.sub && backup.stage === owner.stage;
}

/**
 * Restore by upserting rows for one owner only.
 * Never DELETE/TRUNCATE. Forces owner_sub/stage on profiles & settings.
 * Child rows only upsert when their profile belongs to this owner.
 */
export async function restoreFromPayload(
  payload: BackupPayload,
  owner: BackupOwner,
): Promise<Record<string, { upserted: number }>> {
  if (payload.version !== BACKUP_FORMAT_VERSION) {
    throw new Error(`Versão de backup não suportada: ${payload.version}`);
  }

  const scoped = scopePayloadToOwner(payload, owner);
  const t = scoped.tables;
  const result: Record<string, { upserted: number }> = {};

  // Force ownership — never trust payload owner_sub for another user.
  for (const row of t.profiles) {
    await sql(
      `insert into profiles (id, owner_sub, stage, nome, identificacao, concurso, cargo, created_at, updated_at)
       values ($1::uuid, $2, $3, $4, $5, $6, $7, coalesce($8::timestamptz, now()), coalesce($9::timestamptz, now()))
       on conflict (id) do update set
         nome = excluded.nome,
         identificacao = excluded.identificacao,
         concurso = excluded.concurso,
         cargo = excluded.cargo,
         updated_at = excluded.updated_at
       where profiles.owner_sub = $2 and profiles.stage = $3`,
      [
        row.id,
        owner.sub,
        owner.stage,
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
      [owner.sub, owner.stage, row.active_profile_id ?? null],
    );
  }
  result.user_settings = { upserted: t.user_settings.length };

  const ownedProfiles = await sql<{ id: string }>(
    `select id from profiles where owner_sub = $1 and stage = $2`,
    [owner.sub, owner.stage],
  );
  const ownedProfileIds = new Set(ownedProfiles.map((p) => p.id));

  let materiasUpserted = 0;
  for (const row of t.materias) {
    if (!ownedProfileIds.has(String(row.profile_id))) continue;
    await sql(
      `insert into materias (id, profile_id, nome, sort_order, created_at)
       values ($1::uuid, $2::uuid, $3, $4, coalesce($5::timestamptz, now()))
       on conflict (id) do update set
         nome = excluded.nome,
         sort_order = excluded.sort_order
       where exists (
         select 1 from profiles p
         where p.id = materias.profile_id and p.owner_sub = $6 and p.stage = $7
       )`,
      [
        row.id,
        row.profile_id,
        row.nome,
        row.sort_order ?? 0,
        row.created_at ?? null,
        owner.sub,
        owner.stage,
      ],
    );
    materiasUpserted++;
  }
  result.materias = { upserted: materiasUpserted };

  let topicosUpserted = 0;
  for (const row of t.topicos) {
    await sql(
      `insert into topicos (id, materia_id, nome, sort_order, created_at)
       select $1::uuid, $2::uuid, $3, $4, coalesce($5::timestamptz, now())
       where exists (
         select 1 from materias m
         join profiles p on p.id = m.profile_id
         where m.id = $2::uuid and p.owner_sub = $6 and p.stage = $7
       )
       on conflict (id) do update set
         nome = excluded.nome,
         sort_order = excluded.sort_order
       where exists (
         select 1 from materias m
         join profiles p on p.id = m.profile_id
         where m.id = topicos.materia_id and p.owner_sub = $6 and p.stage = $7
       )`,
      [
        row.id,
        row.materia_id,
        row.nome,
        row.sort_order ?? 0,
        row.created_at ?? null,
        owner.sub,
        owner.stage,
      ],
    );
    topicosUpserted++;
  }
  result.topicos = { upserted: topicosUpserted };

  let assuntosUpserted = 0;
  for (const row of t.assuntos) {
    await sql(
      `insert into assuntos (id, topico_id, nome, sort_order, created_at)
       select $1::uuid, $2::uuid, $3, $4, coalesce($5::timestamptz, now())
       where exists (
         select 1 from topicos t
         join materias m on m.id = t.materia_id
         join profiles p on p.id = m.profile_id
         where t.id = $2::uuid and p.owner_sub = $6 and p.stage = $7
       )
       on conflict (id) do update set
         nome = excluded.nome,
         sort_order = excluded.sort_order
       where exists (
         select 1 from topicos t
         join materias m on m.id = t.materia_id
         join profiles p on p.id = m.profile_id
         where t.id = assuntos.topico_id and p.owner_sub = $6 and p.stage = $7
       )`,
      [
        row.id,
        row.topico_id,
        row.nome,
        row.sort_order ?? 0,
        row.created_at ?? null,
        owner.sub,
        owner.stage,
      ],
    );
    assuntosUpserted++;
  }
  result.assuntos = { upserted: assuntosUpserted };

  let historicoUpserted = 0;
  for (const row of t.historico) {
    await sql(
      `insert into historico (id, assunto_id, acertos, quantidade, percentual, created_at)
       select $1::uuid, $2::uuid, $3, $4, $5, coalesce($6::timestamptz, now())
       where exists (
         select 1 from assuntos a
         join topicos t on t.id = a.topico_id
         join materias m on m.id = t.materia_id
         join profiles p on p.id = m.profile_id
         where a.id = $2::uuid and p.owner_sub = $7 and p.stage = $8
       )
       on conflict (id) do update set
         acertos = excluded.acertos,
         quantidade = excluded.quantidade,
         percentual = excluded.percentual
       where exists (
         select 1 from assuntos a
         join topicos t on t.id = a.topico_id
         join materias m on m.id = t.materia_id
         join profiles p on p.id = m.profile_id
         where a.id = historico.assunto_id and p.owner_sub = $7 and p.stage = $8
       )`,
      [
        row.id,
        row.assunto_id,
        row.acertos,
        row.quantidade,
        row.percentual,
        row.created_at ?? null,
        owner.sub,
        owner.stage,
      ],
    );
    historicoUpserted++;
  }
  result.historico = { upserted: historicoUpserted };

  let importUpserted = 0;
  for (const row of t.import_runs) {
    if (!ownedProfileIds.has(String(row.profile_id))) continue;
    await sql(
      `insert into import_runs (id, profile_id, import_key, stats, created_at)
       values ($1::uuid, $2::uuid, $3, coalesce($4::jsonb, '{}'::jsonb), coalesce($5::timestamptz, now()))
       on conflict (id) do update set
         import_key = excluded.import_key,
         stats = excluded.stats
       where exists (
         select 1 from profiles p
         where p.id = import_runs.profile_id and p.owner_sub = $6 and p.stage = $7
       )`,
      [
        row.id,
        row.profile_id,
        row.import_key,
        JSON.stringify(row.stats ?? {}),
        row.created_at ?? null,
        owner.sub,
        owner.stage,
      ],
    );
    importUpserted++;
  }
  result.import_runs = { upserted: importUpserted };

  return result;
}
