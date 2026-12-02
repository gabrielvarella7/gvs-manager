import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  acumuladoU20,
  DOMINIO_MEDIA_MIN,
  DOMINIO_VOLUME_FRACAO,
  dominioMateria,
  formatDominio,
  formatPct,
  janelaU20,
  minVolumeEstimado,
  razaoPonderada,
  topicoDominado,
  topicoElegivelVolume,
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

describe("domínio matéria", () => {
  it("constantes padrão: 50% da meta e média ≥70", () => {
    assert.equal(DOMINIO_VOLUME_FRACAO, 0.5);
    assert.equal(DOMINIO_MEDIA_MIN, 70);
  });

  it("elegibilidade volume: ≥50% de meta:N (1–6 assuntos → meta 30 → limiar 15)", () => {
    assert.equal(minVolumeEstimado(3), 30);
    assert.equal(topicoElegivelVolume(14, 3), false);
    assert.equal(topicoElegivelVolume(15, 3), true);
    assert.equal(topicoElegivelVolume(30, 3), true);
  });

  it("sem assuntos → não elegível", () => {
    assert.equal(topicoElegivelVolume(100, 0), false);
  });

  it("dominado exige volume + média ≥70", () => {
    // meta 30, limiar 15; média 70 ok
    assert.equal(
      topicoDominado({ total: 15, media: 70, qtdAssuntos: 3 }),
      true,
    );
    assert.equal(
      topicoDominado({ total: 15, media: 69.9, qtdAssuntos: 3 }),
      false,
    );
    assert.equal(
      topicoDominado({ total: 14, media: 90, qtdAssuntos: 3 }),
      false,
    );
    assert.equal(
      topicoDominado({ total: 15, media: null, qtdAssuntos: 3 }),
      false,
    );
  });

  it("3 de 10 tópicos dominados → 30%", () => {
    const topicos = Array.from({ length: 10 }, (_, i) => ({
      total: i < 3 ? 20 : 5,
      media: i < 3 ? 80 : 60,
      qtdAssuntos: 3,
    }));
    const d = dominioMateria(topicos);
    assert.deepEqual(d, { percentual: 30, dominados: 3, totalTopicos: 10 });
    assert.equal(formatDominio(d), "Domínio 30% (3/10)");
  });

  it("média alta sem volume não conta; volume sem média ≥70 não conta", () => {
    const d = dominioMateria([
      { total: 5, media: 95, qtdAssuntos: 3 }, // inelegível volume
      { total: 20, media: 65, qtdAssuntos: 3 }, // média baixa
      { total: 20, media: 75, qtdAssuntos: 3 }, // ok → 1/3
    ]);
    assert.equal(d.dominados, 1);
    assert.equal(d.totalTopicos, 3);
    assert.equal(Number(d.percentual.toFixed(4)), Number((100 / 3).toFixed(4)));
    assert.equal(formatDominio(d), "Domínio 33,3% (1/3)");
  });

  it("sem tópicos → 0 e format null", () => {
    const d = dominioMateria([]);
    assert.deepEqual(d, { percentual: 0, dominados: 0, totalTopicos: 0 });
    assert.equal(formatDominio(d), null);
  });
});
