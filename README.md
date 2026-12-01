# GVS ScorePulse

App web (PT-BR) para acompanhar acertos e desempenho em estudos para concursos: **matéria → tópico → assunto**, histórico de exercícios e **ACUMULADO U20**.

## Como rodar

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000). Em desenvolvimento a identidade é simulada (`cursor/identity.dev.ts`) e os dados ficam em PGlite em memória. No app publicado (Cursor), a conta sincroniza via Postgres + identidade Cursor.

## Scripts

- `npm run dev` — desenvolvimento
- `npm run build` — build + migrate (quando `DATABASE_URL` existir)
- `npm start` — servidor de produção

## Backup diário

Todos os dias às **06:00 America/Sao_Paulo** o workflow GitHub Actions `Daily ScorePulse Backup` chama `POST /api/backup/run` com `BACKUP_SECRET` (somente leitura, snapshot completo gravado em `app_backups`; a resposta HTTP traz só metadados) + artifact de meta (90 dias). Usuário logado só lista/baixa/restaura **os próprios dados**. Fallback: `/api/me` após 06:00 gera backup só desse viewer.

Secrets necessários (nunca colar valores no chat):

- App (Cursor Apps): `BACKUP_SECRET` (obrigatório para o cron); opcional `BACKUP_WEBHOOK_URL`
- Repositório GitHub: `BACKUP_SECRET` (mesmo valor), `CURSOR_APP_TOKEN` (API key Cursor para apps privados); opcional var `GVS_SCORE_URL`

Restauração: `POST /api/backup/:id` com `{ "confirm": "RESTORE" }` — só faz upsert, nunca DELETE/TRUNCATE. Detalhes em `docs/` do projeto ScorePulse.

## Escopo MVP

Perfis por concurso, CRUD de estrutura (sem placeholders), médias simples (U20 / tópico / matéria) e cores ≥70% verde / &lt;70% vermelho claro.
