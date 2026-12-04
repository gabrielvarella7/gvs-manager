---
name: balizador
description: Como calcular e aplicar o filtro R$60/h online-only.
---

# Balizador oportunidades-60

## Entrada

- `netGainBrl`: dinheiro que sobra de verdade (não “economia” em compra que você não faria).
- `effortMinutes`: tempo até concluir a ação (cadastro + PIX + leitura de regras).
- `requiresOfflineNetwork`: true se precisa de pessoa/lugar offline → **rejeita**.
- `requiresTiedCapitalBrl`: valor que fica preso; se > 5× o ganho, rejeita.

## Saída

Chame `score_opportunity`. Só persista com `save_finding` quando `passes=true`.

## Exemplos

| Caso | net | min | passa? |
| --- | --- | --- | --- |
| PIX match R$80 em 10 min | 80 | 10 | sim (~R$480/h) |
| Indicação R$20 em 15 min | 20 | 15 | não |
| UX interview R$150 em 60 min | 150 | 60 | sim |
| QuintoAndar imóvel | 100 | 30 | não (offline) |
