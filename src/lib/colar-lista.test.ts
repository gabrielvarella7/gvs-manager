import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractAssuntosFromOcr, parseAssuntoLines } from "./colar-lista.ts";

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
      "NR-10 - Segurança em Instalações e Serviços em Eletricidade",
      "NR-12 - Segurança no Trabalho em Máquinas e Equipamentos",
      "NR-35 - Trabalho em Altura",
    ]);
  });

  it("strips visual N- after OCR when titles already numbered", () => {
    const raw = `
1- NR-10
Prof. Raylton Carvalho
2- NR-12
Profa. Maria Silva
`;
    assert.deepEqual(extractAssuntosFromOcr(raw), ["NR-10", "NR-12"]);
  });

  it("drops bare indexes and durations", () => {
    assert.deepEqual(
      extractAssuntosFromOcr("01\nNR-10\n12:34\nProf. X\nNR-12"),
      ["NR-10", "NR-12"],
    );
  });

  it("strips OCR misread list bullets before titles", () => {
    assert.deepEqual(
      extractAssuntosFromOcr(
        "O NR-10 - Seguranca\nProf. Raylton Carvalho\no NR-12 - Maquinas\n® NR-35 - Altura\n",
      ),
      [
        "NR-10 - Seguranca",
        "NR-12 - Maquinas",
        "NR-35 - Altura",
      ],
    );
  });
});
