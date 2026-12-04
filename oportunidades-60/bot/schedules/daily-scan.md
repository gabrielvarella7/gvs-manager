---
cron: "0 12 * * *"
---

Rode uma varredura completa de oportunidades online no Brasil.

Regras:
- Só internet; balizador ≥ R$60 por ≤1h.
- Use list_sources → fetch_page → score_opportunity → save_finding (só se passar).
- Ignore blogs de renda-extra, tarefas e moedas.
- No final, resuma o que passou e o que foi rejeitado (1 linha cada rejeição).
- Se nada passar, diga explicitamente que não há hit hoje.
