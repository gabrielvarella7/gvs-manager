---
cron: "0 12 * * *"
---

Rode uma varredura completa online no Brasil cobrindo:

1) **earn** — bônus/PIX/pesquisa ≥ R$60/h
2) **deal** — promoções/upgrades fortes em marcas e lojas confiáveis (Amazon, Magalu, Apple, Samsung, etc.), ex. TV pela metade do preço

Regras:
- Só internet; use list_sources (misture retail + promo_agg + fintech) → fetch_page → score_opportunity → save_finding.
- Para deal: trustedBrandOrRetailer=true, economia ≥ R$60, desconto ≥35% ou economia ≥ R$200.
- Ignore blogs de renda-extra, tarefas, moedas e lojas duvidosas.
- Resuma Earn e Deals; rejeições em 1 linha. Se nada passar, diga isso.
