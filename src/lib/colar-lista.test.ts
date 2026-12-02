import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractAssuntosFromOcr,
  extractAssuntosFromOcrDetailed,
  normalizeNrCode,
  parseAssuntoLines,
  restoreConfidentAccents,
  verifyOcrTitle,
} from "./colar-lista.ts";

describe("parseAssuntoLines", () => {
  it("split + trim + skip empty", () => {
    assert.deepEqual(
      parseAssuntoLines("  Alfa  \n\nBeta\n  \nGama\r\n"),
      ["Alfa", "Beta", "Gama"],
    );
  });

  it("strips leading N- / N – / N.", () => {
    assert.deepEqual(
      parseAssuntoLines("1- Norma A\n2 – Norma B\n3. Norma C\n10- Norma D"),
      ["Norma A", "Norma B", "Norma C", "Norma D"],
    );
  });

  it("keeps names that look like numbers elsewhere", () => {
    assert.deepEqual(parseAssuntoLines("NR-10\n1- NR-12"), ["NR-10", "NR-12"]);
  });

  it("empty text → []", () => {
    assert.deepEqual(parseAssuntoLines(""), []);
    assert.deepEqual(parseAssuntoLines("  \n\t\n"), []);
  });

  it("text path does not force NR/accent rewrite", () => {
    assert.deepEqual(parseAssuntoLines("NRO5 - Comissao\nNR-10"), [
      "NRO5 - Comissao",
      "NR-10",
    ]);
  });
});

describe("normalizeNrCode", () => {
  it("fixes NRO5 / NROS / NR OS / NR-05 / NR05 → NR 05", () => {
    assert.equal(normalizeNrCode("NRO5 - X"), "NR 05 - X");
    assert.equal(normalizeNrCode("NROS - X"), "NR 05 - X");
    assert.equal(normalizeNrCode("NR OS - X"), "NR 05 - X");
    assert.equal(normalizeNrCode("NR-05 - X"), "NR 05 - X");
    assert.equal(normalizeNrCode("NR05 - X"), "NR 05 - X");
    assert.equal(normalizeNrCode("NR 05 - X"), "NR 05 - X");
  });

  it("normalizes clear NR-10 / NR-35", () => {
    assert.equal(
      normalizeNrCode("NR-10 - Seguranca"),
      "NR 10 - Seguranca",
    );
    assert.equal(normalizeNrCode("NR-35 - Altura"), "NR 35 - Altura");
  });
});

describe("restoreConfidentAccents", () => {
  it("fixes Comissao / Comissio → Comissão", () => {
    assert.equal(restoreConfidentAccents("Comissao Interna"), "Comissão Interna");
    assert.equal(restoreConfidentAccents("Comissio"), "Comissão");
  });

  it("fixes Seguranca / Instalacoes / Servicos / Maquinas", () => {
    assert.equal(
      restoreConfidentAccents(
        "Seguranca em Instalacoes e Servicos em Eletricidade",
      ),
      "Segurança em Instalações e Serviços em Eletricidade",
    );
    assert.equal(
      restoreConfidentAccents("Seguranca no Trabalho em Maquinas e Equipamentos"),
      "Segurança no Trabalho em Máquinas e Equipamentos",
    );
  });
});

describe("verifyOcrTitle", () => {
  it("NR + accents for CIPA print case", () => {
    const a = verifyOcrTitle("NRO5 - Comissao - CIPA");
    assert.equal(a.verified, "NR 05 - Comissão - CIPA");
    assert.equal(a.changed, true);

    const b = verifyOcrTitle("NROS – Comissio – CIPA II");
    assert.equal(b.verified, "NR 05 – Comissão – CIPA II");

    const c = verifyOcrTitle("NR OS - Comissao - CIPA III");
    assert.equal(c.verified, "NR 05 - Comissão - CIPA III");
  });

  it("marks low confidence", () => {
    const low = verifyOcrTitle("NR 05 - Comissão", 40);
    assert.equal(low.lowConfidence, true);
    const ok = verifyOcrTitle("NR 05 - Comissão", 90);
    assert.equal(ok.lowConfidence, false);
  });

  it("strips trailing Prof. from title", () => {
    const r = verifyOcrTitle("NR-10 - Seguranca Prof. Raylton Carvalho");
    assert.equal(r.verified, "NR 10 - Segurança");
  });
});

describe("extractAssuntosFromOcr", () => {
  it("keeps NR / numbered titles and strips professor + chrome", () => {
    const raw = `
Meus cursos
Buscar
1
NR-10 - Segurança em Instalações e Serviços em Eletricidade
Prof. Raylton Carvalho
2
NR-12 - Segurança no Trabalho em Máquinas e Equipamentos
Prof. Raylton Carvalho
3
NR-35 - Trabalho em Altura
Professor Raylton Carvalho
85%
Continuar
`;
    assert.deepEqual(extractAssuntosFromOcr(raw), [
      "NR 10 - Segurança em Instalações e Serviços em Eletricidade",
      "NR 12 - Segurança no Trabalho em Máquinas e Equipamentos",
      "NR 35 - Trabalho em Altura",
    ]);
  });

  it("strips visual N- after OCR when titles already numbered", () => {
    const raw = `
1- NR-10
Prof. Raylton Carvalho
2- NR-12
Profa. Maria Silva
`;
    assert.deepEqual(extractAssuntosFromOcr(raw), ["NR 10", "NR 12"]);
  });

  it("drops bare indexes and durations", () => {
    assert.deepEqual(
      extractAssuntosFromOcr("01\nNR-10\n12:34\nProf. X\nNR-12"),
      ["NR 10", "NR 12"],
    );
  });

  it("strips OCR misread list bullets before titles", () => {
    assert.deepEqual(
      extractAssuntosFromOcr(
        "O NR-10 - Seguranca\nProf. Raylton Carvalho\no NR-12 - Maquinas\n® NR-35 - Altura\n",
      ),
      [
        "NR 10 - Segurança",
        "NR 12 - Máquinas",
        "NR 35 - Altura",
      ],
    );
  });

  it("strips glued circle OCR junk and fixes CIPA Ill→III", () => {
    assert.deepEqual(
      extractAssuntosFromOcr(
        "oO NR 05 - Comissao - CIPA II\nNR 05 - Comissao - CIPA Ill\n",
      ),
      [
        "NR 05 - Comissão - CIPA II",
        "NR 05 - Comissão - CIPA III",
      ],
    );
  });

  it("verifies NRO5/NROS/NR OS Comissão → NR 05 Comissão (CIPA)", () => {
    const raw = `
Meus cursos
1
NRO5 - Comissao - CIPA
Prof. X
2
NROS - Comissio - CIPA II
Prof. X
3
NR OS - Comissao - CIPA III
Prof. X
`;
    assert.deepEqual(extractAssuntosFromOcr(raw), [
      "NR 05 - Comissão - CIPA",
      "NR 05 - Comissão - CIPA II",
      "NR 05 - Comissão - CIPA III",
    ]);
  });

  it("detailed export carries confidence + changed flags", () => {
    const lines = extractAssuntosFromOcrDetailed(
      "NRO5 - Comissao\nProf. X\nNR-35 - Altura\n",
      [55, 99, 88, 90],
    );
    assert.equal(lines.length, 2);
    assert.equal(lines[0]?.verified, "NR 05 - Comissão");
    assert.equal(lines[0]?.changed, true);
    assert.equal(lines[0]?.lowConfidence, true);
    assert.equal(lines[1]?.verified, "NR 35 - Altura");
    assert.equal(lines[1]?.lowConfidence, false);
  });
});
