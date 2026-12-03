import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  insertAssuntoBelow,
  insertAssuntosAbove,
  labelsAfterInsertAbove,
  labelsAfterInsertBelow,
  labelsAfterRemoveAssuntos,
  removeAssuntosAt,
} from "./assunto-order.ts";

describe("insertAssuntoBelow / labelsAfterInsertBelow", () => {
  it("insere abaixo do 8º e renumera 9→10 na UI", () => {
    const nomes = [
      "A",
      "B",
      "C",
      "D",
      "E",
      "F",
      "G",
      "H", // índice 7 = assunto 8
      "I", // era 9
      "J",
    ];
    const labels = labelsAfterInsertBelow(
      nomes,
      7,
      "Novo assunto longo para teste",
    );
    assert.equal(labels[7], "8- H");
    assert.equal(labels[8], "9- Novo assunto longo para teste");
    assert.equal(labels[9], "10- I");
    assert.equal(labels[10], "11- J");
    assert.equal(labels.length, 11);
  });

  it("insere abaixo do primeiro", () => {
    const next = insertAssuntoBelow(["um", "dois"], 0, "meio");
    assert.deepEqual(next, ["um", "meio", "dois"]);
  });

  it("insere abaixo do último", () => {
    const next = insertAssuntoBelow(["um", "dois"], 1, "três");
    assert.deepEqual(next, ["um", "dois", "três"]);
  });
});

describe("insertAssuntosAbove / labelsAfterInsertAbove", () => {
  it("cola novos no início e renumera os existentes", () => {
    const labels = labelsAfterInsertAbove(["Velho A", "Velho B"], [
      "Novo 1",
      "Novo 2",
    ]);
    assert.deepEqual(labels, [
      "1- Novo 1",
      "2- Novo 2",
      "3- Velho A",
      "4- Velho B",
    ]);
  });

  it("lista vazia → só os novos", () => {
    assert.deepEqual(insertAssuntosAbove([], ["A", "B"]), ["A", "B"]);
  });
});

describe("removeAssuntosAt / labelsAfterRemoveAssuntos", () => {
  it("exclui vários e renumera o restante", () => {
    const labels = labelsAfterRemoveAssuntos(
      ["A", "B", "C", "D", "E"],
      [1, 3],
    );
    assert.deepEqual(labels, ["1- A", "2- C", "3- E"]);
  });

  it("ignora índices inválidos / duplicados", () => {
    assert.deepEqual(removeAssuntosAt(["A", "B", "C"], [0, 0, 9, -1]), [
      "B",
      "C",
    ]);
  });
});
