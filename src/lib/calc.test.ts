import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  acumuladoU20,
  formatPct,
  janelaU20,
  razaoPonderada,
} from "./calc.ts";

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

  it("usa só os últimos 20 blocos", () => {
    const blocos = Array.from({ length: 21 }, (_, i) =>
      i === 0
        ? { acertos: 0, quantidade: 100 }
        : { acertos: 1, quantidade: 1 },
    );
    // Sem o primeiro (0/100), restam 20×(1/1) → 100%
    assert.equal(acumuladoU20(blocos), 100);
  });

  it("janelaU20 soma acertos/totais da fatia", () => {
    const w = janelaU20([
      { acertos: 1, quantidade: 3 },
      { acertos: 2, quantidade: 2 },
    ]);
    assert.deepEqual(w, { acertos: 3, quantidade: 5 });
    assert.equal(razaoPonderada([w]), 60);
  });

  it("lista vazia → null", () => {
    assert.equal(acumuladoU20([]), null);
    assert.equal(razaoPonderada([]), null);
  });
});
