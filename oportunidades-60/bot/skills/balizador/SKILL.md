---
name: balizador
description: Filtro R$60/h para earn e deals de marcas/lojas confiáveis.
---

# Balizador oportunidades-60

## kind=earn

- `netGainBrl` = dinheiro que sobra de verdade
- `effortMinutes` ≤ 60
- `requiresOfflineNetwork` = false
- capital preso ≤ 5× o ganho

Exemplos: PIX match R$80/10min → passa; survey R$5/h → falha.

## kind=deal

- `netGainBrl` = economia vs preço justo/recente
- `discountPct` ≥ 35 **ou** economia ≥ R$200
- `trustedBrandOrRetailer` = true (Amazon, Magalu, Apple, Samsung…)
- esforço ≤ 1h (achar + comprar online)

Exemplos:
- TV Samsung R$3000 → R$1500 na Magalu (50%, economia R$1500) → passa
- Fone sem marca -10% em loja desconhecida → falha
- Upgrade iPhone com crédito + desconto forte na Apple/Amazon → passa se economia líquida ≥ R$60 e ≤1h

## Fluxo

Sempre `score_opportunity` → só salve se `passes=true`.
