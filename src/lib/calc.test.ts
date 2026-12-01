import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  acumuladoU20,
  formatPct,
  janelaU20,
  razaoPonderada,
} from "./calc.ts";

/** Blocos do exemplo Gabriel — Assunto X (7s), mais antigo → mais recente. */
const blocosX = [
  { acertos: 6, quantidade: 7 }, // antigo — fora da janela
  { acertos: 7, quantidade: 7 },
  { acertos: 4, quantidade: 7 },
  { acertos: 5, quantidade: 7 }, // novo
];

/** Assunto Y (8s), mais antigo → mais recente. */
const blocosY = [
  { acertos: 6, quantidade: 8 }, // antigo — fora da janela
  { acertos: 7, quantidade: 8 },
  { acertos: 4, quantidade: 8 },
  { acertos: 5, quantidade: 8 }, // novo
];

describe("razaoPonderada / acumuladoU20", () => {
  it("1/3 + 2/2 → 60% (não média 66,7%)", () => {
    const blocos = [
      { acertos: 1, quantidade: 3 },
      { acertos: 2, quantidade: 2 },
    ];
    const u20 = acumuladoU20(blocos);
    assert.ok(u20 !== null);
    assert.equal(Number(u20!.toFixed(1)), 60.0);
    assert.equal(formatPct(u20), "60,0%");
    // Regressão: média dos % seria 66,65… ≈ 66,7
    const mediaDosPct = (33.333333333333336 + 100) / 2;
    assert.notEqual(Number(u20!.toFixed(1)), Number(mediaDosPct.toFixed(1)));
  });

  it("Assunto X (blocos de 7): janela 16/21, dropa o 4º", () => {
    // newest→oldest: 5/7 + 4/7 + 7/7 = 16/21 (≥20); 6/7 dropado
    const w = janelaU20(blocosX);
    assert.deepEqual(w, { acertos: 16, quantidade: 21 });
    const u20 = acumuladoU20(blocosX);
    assert.ok(u20 !== null);
    assert.equal(u20, (16 / 21) * 100);
    assert.equal(formatPct(u20), "76,2%");
  });

  it("Assunto Y (blocos de 8): janela 16/24, dropa o 4º", () => {
    // newest→oldest: 5/8 + 4/8 + 7/8 = 16/24; 6/8 dropado
    const w = janelaU20(blocosY);
    assert.deepEqual(w, { acertos: 16, quantidade: 24 });
    const u20 = acumuladoU20(blocosY);
    assert.ok(u20 !== null);
    assert.equal(u20, (16 / 24) * 100);
    assert.equal(formatPct(u20), "66,7%");
  });

  it("Tópico X+Y: pool das janelas → 32/45", () => {
    const wx = janelaU20(blocosX);
    const wy = janelaU20(blocosY);
    assert.deepEqual(
      { acertos: wx.acertos + wy.acertos, quantidade: wx.quantidade + wy.quantidade },
      { acertos: 32, quantidade: 45 },
    );
    const media = razaoPonderada([wx, wy]);
    assert.ok(media !== null);
    assert.equal(media, (32 / 45) * 100);
    assert.equal(formatPct(media), "71,1%");
  });

  it("não usa últimos 20 blocos: bloco antigo grande fora se ≥20 questões recentes", () => {
    // 3×7 = 21 ≥20 recentes perfeitos; bloco antigo 0/100 não entra
    const blocos = [
      { acertos: 0, quantidade: 100 },
      { acertos: 7, quantidade: 7 },
      { acertos: 7, quantidade: 7 },
      { acertos: 7, quantidade: 7 },
    ];
    assert.deepEqual(janelaU20(blocos), { acertos: 21, quantidade: 21 });
    assert.equal(acumuladoU20(blocos), 100);
  });

  it("janelaU20 soma acertos/totais da fatia (abaixo de 20)", () => {
    const w = janelaU20([
      { acertos: 1, quantidade: 3 },
      { acertos: 2, quantidade: 2 },
    ]);
    assert.deepEqual(w, { acertos: 3, quantidade: 5 });
    assert.equal(razaoPonderada([w]), 60);
  });

  it("lista vazia → null / janela 0", () => {
    assert.equal(acumuladoU20([]), null);
    assert.equal(razaoPonderada([]), null);
    assert.deepEqual(janelaU20([]), { acertos: 0, quantidade: 0 });
  });
});
