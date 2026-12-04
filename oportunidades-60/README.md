# oportunidades-60

Agente Agent SDK que caça **earn** (dinheiro/bônus) e **deals** (promoções/upgrades de marcas e lojas confiáveis) online no Brasil, com balizador **≥ R$ 60 por ≤ 1 hora**.

## O que faz

- Varre fontes curadas (retail/marcas, agregadores, fintech, cashback, pesquisas)
- Lê páginas públicas
- Aplica score determinístico (`earn` vs `deal`)
- Guarda só o que passa o filtro
- Roda varredura diária (cron `0 12 * * *` UTC ≈ 09:00 America/Sao_Paulo)

## Tools

| Tool | Papel |
| --- | --- |
| `list_sources` | Fontes curadas |
| `fetch_page` | Texto de URL pública |
| `score_opportunity` | Filtro earn/deal R$60/h + online-only |
| `save_finding` | Persistência deduplicada em `host.kv` |
| `list_findings` | Lista hits salvos |

## Dev

```bash
npx --yes "@grok/agent-sdk@0.7.7" validate --dir .
npx tsc --noEmit
npx --yes "@grok/agent-sdk@0.7.7" tool call score_opportunity --dir . --input '{"title":"PIX match","netGainBrl":80,"effortMinutes":10,"requiresOfflineNetwork":false}'
npx --yes "@grok/agent-sdk@0.7.7" dev
```
