"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import {
  extractAssuntosFromOcrDetailed,
  parseAssuntoLines,
  type OcrTitleLine,
} from "@/lib/colar-lista";
import {
  formatAbs,
  formatDominio,
  minQuestoesPorPdf,
  minVolumeEstimado,
} from "@/lib/calc";
import type { AssuntoNode, MateriaNode, Profile, TreePayload } from "@/lib/types";
import { Score } from "./Score";
import { ConfirmButton, promptName } from "./PromptName";

async function ocrImageToVerifiedLines(
  file: File | Blob,
): Promise<OcrTitleLine[]> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("por+eng");
  try {
    const { data } = await worker.recognize(file);
    // Usa lines[] (não data.text) para alinhar confiança por linha.
    const rawText = data.lines.map((l) => l.text).join("\n");
    const confidences = data.lines.map((l) => l.confidence);
    return extractAssuntosFromOcrDetailed(rawText, confidences);
  } finally {
    await worker.terminate();
  }
}

/** OCR de vários prints na ordem dada; concatena as linhas (lista única). */
async function ocrPrintsToVerifiedLines(
  files: Array<File | Blob>,
): Promise<OcrTitleLine[]> {
  const merged: OcrTitleLine[] = [];
  for (const file of files) {
    const lines = await ocrImageToVerifiedLines(file);
    merged.push(...lines);
  }
  return merged;
}

function clipboardImageBlobs(data: DataTransfer | null): Blob[] {
  if (!data?.items) return [];
  const out: Blob[] = [];
  for (const item of data.items) {
    if (item.type.startsWith("image/")) {
      const blob = item.getAsFile();
      if (blob) out.push(blob);
    }
  }
  return out;
}

const ASSUNTOS_PAGE = 10;

/** Rótulos de aba mais legíveis; o nome na base continua o da matéria. */
function materiaTabLabel(nome: string): string {
  if (nome === "F Administração") return "Fundamentos da Administração";
  if (nome === "D Administrativo") return "Direito Administrativo";
  return nome;
}

/** Prefixo visual `N- `; o nome persistido fica sem número (matéria, tópico, assunto). */
function orderLabel(ordem: number, nome: string): string {
  return `${ordem}- ${nome}`;
}

function materiaLabel(ordem: number, nome: string): string {
  return orderLabel(ordem, materiaTabLabel(nome));
}

function topicoLabel(ordem: number, nome: string): string {
  return orderLabel(ordem, nome);
}

function assuntoLabel(ordem: number, nome: string): string {
  return orderLabel(ordem, nome);
}

/** Uma linha não vazia (após trim) = um tópico; ordem da lista. */
function parseTopicLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function ColarListaTopicos({
  materiaId,
  run,
  onDone,
}: {
  materiaId: string;
  run: RunFn;
  onDone?: () => void;
}) {
  const [text, setText] = useState("");
  const preview = parseTopicLines(text);

  return (
    <div className="colar-lista-panel">
      <label htmlFor={`colar-lista-${materiaId}`}>
        Cole a lista (um tópico por linha)
        <textarea
          id={`colar-lista-${materiaId}`}
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            "Organização Político - Administrativa - Introdução\nOrganização Político - Administrativa - A Federação Brasileira"
          }
        />
      </label>
      <p className="muted dense">
        {preview.length === 0
          ? "Nenhuma linha válida ainda."
          : `${preview.length} tópico${preview.length === 1 ? "" : "s"} serão criados na ordem.`}
      </p>
      <div className="row-actions">
        <button
          type="button"
          className="btn primary"
          disabled={preview.length === 0}
          onClick={() =>
            run(async () => {
              const nomes = parseTopicLines(text);
              if (nomes.length === 0) return;
              await api.addTopicosBulk(materiaId, nomes);
              setText("");
              onDone?.();
            })
          }
        >
          Criar tópicos
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            setText("");
            onDone?.();
          }}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

function ColarListaAssuntos({
  topicoId,
  run,
  onDone,
  initialPosition = "below",
}: {
  topicoId: string;
  run: RunFn;
  onDone?: () => void;
  initialPosition?: "above" | "below";
}) {
  const [text, setText] = useState("");
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrHint, setOcrHint] = useState<string | null>(null);
  const [ocrReview, setOcrReview] = useState<OcrTitleLine[] | null>(null);
  const [prints, setPrints] = useState<Blob[]>([]);
  const preview = parseAssuntoLines(text);
  const printInputId = `colar-lista-print-${topicoId}`;
  const reviewHasLow = ocrReview?.some((l) => l.lowConfidence) ?? false;
  const reviewChanged = ocrReview?.some((l) => l.changed) ?? false;

  function clearOcrState() {
    setOcrHint(null);
    setOcrError(null);
    setOcrReview(null);
  }

  function applyOcrResult(lines: OcrTitleLine[], printCount: number) {
    if (lines.length === 0) {
      setOcrReview(null);
      setText("");
      setOcrError(
        printCount > 1
          ? "Não encontrei títulos nos prints. Ajuste as imagens ou cole o texto manualmente."
          : "Não encontrei títulos no print. Ajuste a imagem ou cole o texto manualmente.",
      );
      setOcrHint(null);
      return;
    }
    setOcrReview(lines);
    setText(lines.map((l) => l.verified).join("\n"));
    const nLow = lines.filter((l) => l.lowConfidence).length;
    const nFix = lines.filter((l) => l.changed).length;
    const parts: string[] = [];
    if (printCount > 1) {
      parts.push(
        `${printCount} prints lidos na ordem · lista única com ${lines.length} linha${lines.length === 1 ? "" : "s"}.`,
      );
    }
    parts.push("Revise antes de criar — nada é gravado até você confirmar.");
    if (nFix > 0) {
      parts.push(
        `${nFix} linha${nFix === 1 ? "" : "s"} normalizada${nFix === 1 ? "" : "s"} (NR / acentos).`,
      );
    }
    if (nLow > 0) {
      parts.push(
        `${nLow} com baixa confiança (destacada${nLow === 1 ? "" : "s"}).`,
      );
    }
    setOcrHint(parts.join(" "));
    setOcrError(null);
  }

  async function runOcrOnPrints(nextPrints: Blob[]) {
    setOcrError(null);
    setOcrHint(null);
    setOcrBusy(true);
    try {
      if (nextPrints.length === 0) {
        clearOcrState();
        return;
      }
      const lines = await ocrPrintsToVerifiedLines(nextPrints);
      applyOcrResult(lines, nextPrints.length);
    } catch (err) {
      console.error(err);
      setOcrReview(null);
      setOcrError(
        "Falha ao ler o print (OCR). Tente outra imagem ou cole a lista em texto.",
      );
    } finally {
      setOcrBusy(false);
    }
  }

  /** Acrescenta prints (anexo ou colagem) e faz OCR de todos na ordem. */
  async function addPrints(files: Array<File | Blob | null | undefined>) {
    const incoming = files.filter((f): f is File | Blob => Boolean(f));
    if (incoming.length === 0) return;
    const next = [...prints, ...incoming];
    setPrints(next);
    await runOcrOnPrints(next);
  }

  async function removePrintAt(index: number) {
    const next = prints.filter((_, i) => i !== index);
    setPrints(next);
    await runOcrOnPrints(next);
  }

  function submitColar(position: "above" | "below") {
    run(async () => {
      const nomes = parseAssuntoLines(text);
      if (nomes.length === 0) return;
      await api.addAssuntosBulk(topicoId, nomes, position);
      setText("");
      clearOcrState();
      setPrints([]);
      onDone?.();
    });
  }

  return (
    <div
      className="colar-lista-panel"
      onPaste={(e) => {
        const images = clipboardImageBlobs(e.clipboardData);
        if (images.length === 0) return;
        e.preventDefault();
        void addPrints(images);
      }}
    >
      <label htmlFor={`colar-lista-assunto-${topicoId}`}>
        Cole a lista (um assunto por linha)
        <textarea
          id={`colar-lista-assunto-${topicoId}`}
          rows={8}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
          placeholder={"NR 05 – Comissão – CIPA\nNR 10\nNR 12"}
          disabled={ocrBusy}
        />
      </label>

      <div className="colar-lista-print">
        <span className="colar-lista-print-label">Do print</span>
        <p className="muted dense">
          Anexe ou cole (Ctrl+V) um ou vários prints da lista do LMS. Vários
          prints viram uma lista só, na ordem em que foram adicionados.
          Normaliza códigos NR (ex. NRO5→NR 05), acentos confiáveis e remove
          Prof. / chrome. Sempre revise antes de criar.
        </p>
        <div className="row-actions">
          <label htmlFor={printInputId} className="btn ghost file-btn">
            {ocrBusy ? "Lendo print…" : "Anexar prints"}
            <input
              id={printInputId}
              type="file"
              accept="image/*"
              multiple
              hidden
              disabled={ocrBusy}
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                e.target.value = "";
                void addPrints(files);
              }}
            />
          </label>
          {prints.length > 0 ? (
            <button
              type="button"
              className="btn ghost"
              disabled={ocrBusy}
              onClick={() => void runOcrOnPrints(prints)}
            >
              Re-OCR
            </button>
          ) : null}
        </div>
        {prints.length > 0 ? (
          <ul className="colar-prints-list" aria-label="Prints anexados">
            {prints.map((blob, i) => {
              const name =
                blob instanceof File && blob.name
                  ? blob.name
                  : `Print ${i + 1}`;
              return (
                <li key={`${i}-${blob.size}-${name}`} className="colar-print-item">
                  <span className="colar-print-name">
                    {i + 1}. {name}
                  </span>
                  <button
                    type="button"
                    className="btn ghost btn-renomear"
                    disabled={ocrBusy}
                    onClick={() => void removePrintAt(i)}
                  >
                    Remover
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {ocrHint ? <p className="muted dense">{ocrHint}</p> : null}
        {ocrError ? <p className="form-error dense">{ocrError}</p> : null}

        {ocrReview && ocrReview.length > 0 ? (
          <div className="ocr-review" aria-live="polite">
            <div className="ocr-review-banner">
              Revise antes de criar
              {prints.length > 1
                ? ` · ${prints.length} prints na ordem`
                : null}
              {reviewChanged ? " · títulos verificados" : null}
              {reviewHasLow ? " · confira linhas em destaque" : null}
            </div>
            <div className="ocr-review-grid" role="table" aria-label="Revisão OCR">
              <div className="ocr-review-head" role="row">
                <span role="columnheader">OCR bruto</span>
                <span role="columnheader">Verificado (editável acima)</span>
              </div>
              {ocrReview.map((line, i) => (
                <div
                  key={`${i}-${line.raw}`}
                  className={
                    line.lowConfidence
                      ? "ocr-review-row ocr-review-row-low"
                      : "ocr-review-row"
                  }
                  role="row"
                >
                  <span className="ocr-review-raw" role="cell">
                    {line.raw}
                    {line.confidence != null ? (
                      <span className="ocr-review-conf">
                        {" "}
                        ({Math.round(line.confidence)}%)
                      </span>
                    ) : null}
                  </span>
                  <span className="ocr-review-verified" role="cell">
                    {line.verified}
                    {line.changed ? (
                      <span className="ocr-review-badge">corrigido</span>
                    ) : null}
                    {line.lowConfidence ? (
                      <span className="ocr-review-badge ocr-review-badge-low">
                        baixa confiança
                      </span>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
            <p className="muted dense">
              Edite a lista acima se precisar; só cria ao clicar em{" "}
              <strong>Colar acima</strong> ou <strong>Colar abaixo</strong>.
            </p>
          </div>
        ) : null}
      </div>

      <p className="muted dense">
        {ocrBusy
          ? prints.length > 1
            ? `OCR em andamento (${prints.length} prints)…`
            : "OCR em andamento…"
          : preview.length === 0
            ? "Nenhuma linha válida ainda."
            : `${preview.length} assunto${preview.length === 1 ? "" : "s"} na ordem (números N- na colagem são removidos).`}
      </p>
      <div className="row-actions">
        <button
          type="button"
          className={
            initialPosition === "above" ? "btn primary" : "btn"
          }
          disabled={preview.length === 0 || ocrBusy}
          onClick={() => submitColar("above")}
        >
          Colar acima
        </button>
        <button
          type="button"
          className={
            initialPosition === "below" ? "btn primary" : "btn"
          }
          disabled={preview.length === 0 || ocrBusy}
          onClick={() => submitColar("below")}
        >
          Colar abaixo
        </button>
        <button
          type="button"
          className="btn ghost"
          disabled={ocrBusy}
          onClick={() => {
            setText("");
            clearOcrState();
            setPrints([]);
            onDone?.();
          }}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

type NavTab =
  | { kind: "resumo" }
  | { kind: "materia"; materiaId: string }
  | { kind: "estrategia" }
  | { kind: "estrutura" }
  | { kind: "perfis" };

type UndoSlot = {
  label: string;
  undo: () => Promise<void>;
};

type RunFn = (
  action: () => Promise<void>,
  undo?: UndoSlot,
) => Promise<void>;

const MOBILE_HEADER_KEY = "gvs-mobile-header-expanded";

function navSectionCue(nav: NavTab, materias: MateriaNode[]): string {
  if (nav.kind === "resumo") return "Resumo";
  if (nav.kind === "estrategia") return "Estratégia";
  if (nav.kind === "estrutura") return "Estrutura";
  if (nav.kind === "perfis") return "Perfis";
  const idx = materias.findIndex((m) => m.id === nav.materiaId);
  if (idx < 0) return "Matéria";
  return materiaLabel(idx + 1, materias[idx].nome);
}

export function GvsApp() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [tree, setTree] = useState<TreePayload | null>(null);
  const [viewer, setViewer] = useState<{ name: string; simulated: boolean } | null>(null);
  const [nav, setNav] = useState<NavTab>({ kind: "resumo" });
  const [undoSlot, setUndoSlot] = useState<UndoSlot | null>(null);
  /** Mobile-only chrome; desktop CSS ignores this. Default collapsed. */
  const [headerExpanded, setHeaderExpanded] = useState(false);

  const refresh = useCallback(async () => {
    setError(null);
    const p = await api.profiles();
    setProfiles(p.profiles);
    setActiveId(p.activeProfileId);
    setViewer(p.viewer);

    // One-shot: if CREMERJ exists and PDF data not yet imported, import into that profile only.
    const cremerj = p.profiles.find((x) =>
      `${x.nome} ${x.concurso} ${x.identificacao}`.toLowerCase().includes("cremerj"),
    );
    if (cremerj) {
      try {
        const status = await api.importCremerjStatus();
        if (status.profile && !status.imported) {
          await api.importCremerj({ profileId: cremerj.id });
        }
      } catch {
        // Import is best-effort on load; manual button remains on Perfis.
      }
    }

    if (p.activeProfileId) {
      const t = await api.tree(p.activeProfileId);
      setTree(t);
    } else {
      setTree(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refresh();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Falha ao carregar");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(MOBILE_HEADER_KEY);
      if (stored === "1") setHeaderExpanded(true);
      else if (stored === "0") setHeaderExpanded(false);
    } catch {
      // localStorage may be unavailable; default stays collapsed.
    }
  }, []);

  // If the active matéria tab disappears (ex.: excluída), volta ao Resumo.
  useEffect(() => {
    if (nav.kind !== "materia" || !tree) return;
    if (!tree.materias.some((m) => m.id === nav.materiaId)) {
      setNav({ kind: "resumo" });
    }
  }, [nav, tree]);

  function toggleMobileHeader() {
    setHeaderExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MOBILE_HEADER_KEY, next ? "1" : "0");
      } catch {
        // ignore quota / private mode
      }
      return next;
    });
  }

  async function run(action: () => Promise<void>, undo?: UndoSlot) {
    setError(null);
    try {
      await action();
      await refresh();
      setUndoSlot(undo ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro");
    }
  }

  async function undoLast() {
    if (!undoSlot) return;
    const slot = undoSlot;
    setUndoSlot(null);
    setError(null);
    try {
      await slot.undo();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao desfazer");
    }
  }

  if (loading) {
    return (
      <div className="shell">
        <p className="muted">Carregando ScorePulse…</p>
      </div>
    );
  }

  const active = profiles.find((p) => p.id === activeId) ?? null;
  const materias = tree?.materias ?? [];
  const materiaAtiva =
    nav.kind === "materia" ? (materias.find((m) => m.id === nav.materiaId) ?? null) : null;
  const sectionCue = navSectionCue(nav, materias);
  const topbarClass = headerExpanded
    ? "topbar topbar--expanded"
    : "topbar topbar--collapsed";

  return (
    <div className="shell">
      <header className={topbarClass}>
        <div className="brand-block">
          <div className="brand">
            GVS <span className="brand-pulse">ScorePulse</span>
          </div>
          <div className="brand-sub">concurso · U20 · revisão</div>
        </div>
        <div className="topbar-compact">
          <span className="topbar-cue" title={sectionCue}>
            {sectionCue}
          </span>
          <button
            type="button"
            className="topbar-toggle"
            aria-expanded={headerExpanded}
            aria-controls="gvs-top-nav"
            onClick={toggleMobileHeader}
          >
            <span className="topbar-toggle-label">
              {headerExpanded ? "Recolher" : "Expandir"}
            </span>
            <span className="topbar-chevron" aria-hidden="true">
              {headerExpanded ? "▴" : "▾"}
            </span>
          </button>
        </div>
        <nav id="gvs-top-nav" className="tabs" aria-label="Navegação">
          <button
            type="button"
            className={nav.kind === "resumo" ? "tab on" : "tab"}
            onClick={() => setNav({ kind: "resumo" })}
          >
            Resumo
          </button>
          {materias.map((m, i) => (
            <button
              key={m.id}
              type="button"
              className={
                nav.kind === "materia" && nav.materiaId === m.id ? "tab on" : "tab"
              }
              title={materiaLabel(i + 1, m.nome)}
              onClick={() => setNav({ kind: "materia", materiaId: m.id })}
            >
              {materiaLabel(i + 1, m.nome)}
            </button>
          ))}
          <button
            type="button"
            className={nav.kind === "estrategia" ? "tab on" : "tab"}
            onClick={() => setNav({ kind: "estrategia" })}
          >
            Estratégia
          </button>
          <button
            type="button"
            className={nav.kind === "estrutura" ? "tab on" : "tab"}
            onClick={() => setNav({ kind: "estrutura" })}
          >
            Estrutura
          </button>
          <button
            type="button"
            className={nav.kind === "perfis" ? "tab on" : "tab"}
            onClick={() => setNav({ kind: "perfis" })}
          >
            Perfis
          </button>
        </nav>
        <div className="top-meta">
          <button
            type="button"
            className="btn"
            disabled={!undoSlot}
            title={undoSlot ? `Desfazer: ${undoSlot.label}` : "Nada para desfazer"}
            onClick={() => void undoLast()}
          >
            Desfazer
          </button>
          {active ? (
            <select
              className="profile-select"
              value={active.id}
              aria-label="Perfil ativo"
              onChange={(e) =>
                run(async () => {
                  await api.activateProfile(e.target.value);
                  setNav({ kind: "resumo" });
                })
              }
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                  {p.concurso ? ` · ${p.concurso}` : ""}
                </option>
              ))}
            </select>
          ) : (
            <span className="muted">Sem perfil</span>
          )}
          {viewer?.simulated ? (
            <span className="badge-sim" title="Identidade local simulada">
              Dev
            </span>
          ) : null}
        </div>
      </header>

      {error ? <div className="banner-error">{error}</div> : null}

      <main className="main">
        {nav.kind === "perfis" ? (
          <PerfisView profiles={profiles} activeId={activeId} run={run} />
        ) : nav.kind === "estrategia" ? (
          <EstrategiaView />
        ) : !active || !tree ? (
          <EmptyProfiles
            onCreate={() =>
              run(async () => {
                const nome = await promptName("Nome do perfil (ex.: gabriel)");
                if (!nome) return;
                const concurso = window.prompt("Concurso / órgão (ex.: CREMERJ)") ?? "";
                const cargo = window.prompt("Cargo") ?? "";
                await api.createProfile({
                  nome,
                  concurso: concurso.trim(),
                  cargo: cargo.trim(),
                  seedMaterias: true,
                });
                setNav({ kind: "resumo" });
              })
            }
          />
        ) : nav.kind === "estrutura" ? (
          <EstruturaView tree={tree} run={run} />
        ) : nav.kind === "materia" && materiaAtiva ? (
          <MateriaTabView
            materia={materiaAtiva}
            ordem={materias.findIndex((m) => m.id === materiaAtiva.id) + 1}
            run={run}
          />
        ) : (
          <VisaoGeral
            tree={tree}
            onOpenMateria={(id) => setNav({ kind: "materia", materiaId: id })}
            run={run}
          />
        )}
      </main>
    </div>
  );
}

function EmptyProfiles({ onCreate }: { onCreate: () => void }) {
  return (
    <section className="panel empty-panel">
      <h1>Comece por um perfil</h1>
      <p className="muted">
        Cada perfil isola um concurso. As 7 matérias sugeridas entram no cadastro; tópicos e
        assuntos você adiciona com nome.
      </p>
      <button type="button" className="btn primary" onClick={onCreate}>
        Criar perfil
      </button>
    </section>
  );
}

/** Faixas da tabela Estratégia; low end do Volume Total = `minVolumeEstimado`. */
const ESTRATEGIA_ROWS = [
  {
    tamanho: "Pequeno (Ex: Tópico 4)",
    qtdAssuntos: "1 a 6 assuntos",
    questoesPorPdf: "30 a 40 questões",
    volumeTotal: `${minVolumeEstimado(1)} a 240 questões`,
    logica:
      "Como há poucos PDFs, cada um carrega um peso alto do tópico. Você precisa de volume maior por aula para fixar.",
  },
  {
    tamanho: "Médio (Padrão)",
    qtdAssuntos: "7 a 12 assuntos",
    questoesPorPdf: "20 a 25 questões",
    volumeTotal: `${minVolumeEstimado(7)} a 300 questões`,
    logica:
      "Equilíbrio ideal. Suficiente para identificar o padrão de cobrança da banca sem travar o avanço no edital.",
  },
  {
    tamanho: "Grande (Ex: Tópico 2)",
    qtdAssuntos: "13 a 30 assuntos",
    questoesPorPdf: "15 a 20 questões",
    volumeTotal: `${minVolumeEstimado(13)} a 600 questões`,
    logica:
      "Os assuntos são muito fatiados (ex: Avaliação de Cargos I e II). Fazer 15 questões bem corrigidas por PDF já esgota as pegadinhas.",
  },
  {
    tamanho: "Gigante / Raro",
    qtdAssuntos: "Mais de 30 (até 60+)",
    questoesPorPdf: "10 a 15 questões",
    volumeTotal: `${minVolumeEstimado(31)} a 900 questões`,
    logica:
      "Foco total em engenharia reversa. O volume total já será massivo pela própria quantidade de aulas; priorize questões da sua banca.",
  },
] as const;

function meetsMinVolume(total: number, qtdAssuntos: number): boolean {
  const min = minVolumeEstimado(qtdAssuntos);
  return min !== null && total >= min;
}

function meetsPerPdf(total: number, qtdAssuntos: number): boolean {
  const porPdf = minQuestoesPorPdf(qtdAssuntos);
  return porPdf !== null && total >= porPdf;
}

function TopicMinVolume({ qtdAssuntos }: { qtdAssuntos: number }) {
  const min = minVolumeEstimado(qtdAssuntos);
  const porPdf = minQuestoesPorPdf(qtdAssuntos);
  if (min === null || porPdf === null) return null;
  return (
    <span className="topic-min-stack">
      <span className="topic-min-volume">meta: {min}</span>
      <span className="topic-min-pdf">{porPdf}/pdf</span>
    </span>
  );
}

function EstrategiaView() {
  return (
    <section className="estrategia">
      <div className="page-head">
        <div>
          <h1>Estratégia de volume por tópico</h1>
          <p className="muted">
            Quantas questões fazer por PDF/aula conforme o tamanho do tópico no edital.
          </p>
        </div>
      </div>

      <div className="panel estrategia-panel">
        <div className="estrategia-table-wrap" role="region" aria-label="Tabela estratégica" tabIndex={0}>
          <table className="estrategia-table">
            <thead>
              <tr>
                <th scope="col">Tamanho do Tópico</th>
                <th scope="col">Qtd. de Assuntos (PDFs/Aulas)</th>
                <th scope="col" className="estrategia-col-questoes">
                  Questões por PDF (Pós-teoria)
                </th>
                <th scope="col">Volume Total Estimado no Tópico</th>
                <th scope="col">Lógica Estratégica</th>
              </tr>
            </thead>
            <tbody>
              {ESTRATEGIA_ROWS.map((row) => (
                <tr key={row.tamanho}>
                  <td data-label="Tamanho do Tópico">
                    <strong className="estrategia-tamanho">{row.tamanho}</strong>
                  </td>
                  <td data-label="Qtd. de Assuntos (PDFs/Aulas)">{row.qtdAssuntos}</td>
                  <td
                    data-label="Questões por PDF (Pós-teoria)"
                    className="estrategia-col-questoes"
                  >
                    <strong className="estrategia-questoes">{row.questoesPorPdf}</strong>
                  </td>
                  <td data-label="Volume Total Estimado no Tópico">{row.volumeTotal}</td>
                  <td data-label="Lógica Estratégica">{row.logica}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function VisaoGeral({
  tree,
  onOpenMateria,
  run,
}: {
  tree: TreePayload;
  onOpenMateria: (id: string) => void;
  run: RunFn;
}) {
  return (
    <section className="visao">
      <div className="page-head">
        <div>
          <h1>Resumo</h1>
          <p className="muted">
            {tree.profile.concurso || "Sem concurso"} · {tree.profile.cargo || "Sem cargo"}
          </p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() =>
            run(async () => {
              const nome = await promptName("Nome da nova matéria");
              if (!nome) return;
              await api.addMateria(tree.profile.id, nome);
            })
          }
        >
          + Matéria
        </button>
      </div>
      <div className="materia-grid">
        {tree.materias.map((m, mi) => {
          const dominioLabel = formatDominio(m.dominio);
          return (
          <article key={m.id} className="materia-block">
            <header className="materia-head">
              <button type="button" className="linkish" onClick={() => onOpenMateria(m.id)}>
                {materiaLabel(mi + 1, m.nome)}
              </button>
              <div className="media-label">
                <span>MÉDIA</span>
                <Score value={m.media} size="lg" />
                {dominioLabel ? (
                  <span className="dominio-line">{dominioLabel}</span>
                ) : null}
                <span className="totais-line">Totais: {formatAbs(m.total)}</span>
              </div>
            </header>
            {m.topicos.length === 0 ? (
              <p className="muted dense">
                Sem tópicos.{" "}
                <button
                  type="button"
                  className="linkish"
                  onClick={() =>
                    run(async () => {
                      const nome = await promptName("Nome do tópico");
                      if (!nome) return;
                      await api.addTopico(m.id, nome);
                    })
                  }
                >
                  Adicionar tópico
                </button>
              </p>
            ) : (
              <ul className="topic-list">
                {m.topicos.map((t, ti) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      className="topic-row"
                      onClick={() => onOpenMateria(m.id)}
                    >
                      <span className="topic-row-name">{topicoLabel(ti + 1, t.nome)}</span>
                      <span className="topic-row-nums">
                        <Score value={t.media} />
                        <span className="topic-totais-stack">
                          <span
                            className={
                              meetsMinVolume(t.total, t.assuntos.length)
                                ? "topic-totais met-min"
                                : "topic-totais"
                            }
                          >
                            {formatAbs(t.total)}
                          </span>
                          <TopicMinVolume qtdAssuntos={t.assuntos.length} />
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </article>
          );
        })}
      </div>
    </section>
  );
}

function MateriaTabView({
  materia,
  ordem,
  run,
}: {
  materia: MateriaNode;
  ordem: number;
  run: RunFn;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(ASSUNTOS_PAGE);
  const [colarAberto, setColarAberto] = useState(false);
  const [colarAssunto, setColarAssunto] = useState<{
    topicoId: string;
    position: "above" | "below";
  } | null>(null);
  const [excluirAssuntoTopicoId, setExcluirAssuntoTopicoId] = useState<
    string | null
  >(null);
  const [selectedAssuntoIds, setSelectedAssuntoIds] = useState<string[]>([]);

  // Ao trocar de matéria, fecha expansão e painéis de colar / exclusão.
  useEffect(() => {
    setExpandedId(null);
    setVisibleCount(ASSUNTOS_PAGE);
    setColarAberto(false);
    setColarAssunto(null);
    setExcluirAssuntoTopicoId(null);
    setSelectedAssuntoIds([]);
  }, [materia.id]);

  function clearExcluirMode() {
    setExcluirAssuntoTopicoId(null);
    setSelectedAssuntoIds([]);
  }

  function expand(topicoId: string, opts?: { openColar?: "above" | "below" }) {
    setExpandedId(topicoId);
    setVisibleCount(ASSUNTOS_PAGE);
    setColarAssunto(
      opts?.openColar ? { topicoId, position: opts.openColar } : null,
    );
  }

  function collapse() {
    setExpandedId(null);
    setVisibleCount(ASSUNTOS_PAGE);
    setColarAssunto(null);
    clearExcluirMode();
  }

  /** Abre o painel Colar acima/abaixo no card do tópico (expande se estiver fechado). */
  function openColarAssuntos(
    topicoId: string,
    position: "above" | "below",
  ) {
    setExpandedId(topicoId);
    setVisibleCount(ASSUNTOS_PAGE);
    clearExcluirMode();
    setColarAssunto((cur) =>
      cur?.topicoId === topicoId && cur.position === position
        ? null
        : { topicoId, position },
    );
  }

  function startExcluirAssuntos(topicoId: string, assuntoCount: number) {
    setExpandedId(topicoId);
    // Mostra todos os assuntos no modo multi-seleção (checkboxes visíveis).
    setVisibleCount(Math.max(ASSUNTOS_PAGE, assuntoCount));
    setColarAssunto(null);
    setExcluirAssuntoTopicoId(topicoId);
    setSelectedAssuntoIds([]);
  }

  function toggleAssuntoSelected(id: string) {
    setSelectedAssuntoIds((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );
  }

  const dominioLabel = formatDominio(materia.dominio);

  return (
    <section className="detail materia-tab">
      <div className="page-head">
        <div>
          <h1>{materiaLabel(ordem, materia.nome)}</h1>
          <p className="muted materia-media-line">
            MÉDIA <Score value={materia.media} />
            {dominioLabel ? (
              <span className="dominio-inline">{dominioLabel}</span>
            ) : null}
          </p>
        </div>
        <div className="row-actions">
          <button
            type="button"
            className="btn ghost"
            onClick={() =>
              run(async () => {
                const nome = await promptName(`Renomear matéria (${materia.nome})`);
                if (!nome) return;
                await api.renameMateria(materia.id, nome);
              })
            }
          >
            Renomear
          </button>
          <ConfirmButton
            label="Excluir"
            confirm={`Excluir matéria “${materia.nome}” e todo o conteúdo?`}
            className="btn danger"
            onConfirm={() => run(async () => api.deleteMateria(materia.id).then(() => undefined))}
          />
          <button
            type="button"
            className="btn"
            onClick={() =>
              run(async () => {
                const nome = await promptName("Nome do tópico");
                if (!nome) return;
                await api.addTopico(materia.id, nome);
              })
            }
          >
            + Tópico
          </button>
          <button
            type="button"
            className="btn"
            aria-expanded={colarAberto}
            onClick={() => setColarAberto((v) => !v)}
          >
            Colar lista
          </button>
        </div>
      </div>

      {colarAberto ? (
        <ColarListaTopicos
          materiaId={materia.id}
          run={run}
          onDone={() => setColarAberto(false)}
        />
      ) : null}

      {materia.topicos.length === 0 ? (
        <p className="muted">
          Nenhum tópico ainda. Adicione um a um ou use <strong>Colar lista</strong>.
        </p>
      ) : (
        <ul className="topico-expand-list">
          {materia.topicos.map((t, ti) => {
            const open = expandedId === t.id;
            const shown = open ? t.assuntos.slice(0, visibleCount) : [];
            const hasMore = open && visibleCount < t.assuntos.length;
            const colarOpen = colarAssunto?.topicoId === t.id;
            const excluirOpen = excluirAssuntoTopicoId === t.id;
            const allIds = t.assuntos.map((a) => a.id);
            const allSelected =
              allIds.length > 0 &&
              allIds.every((id) => selectedAssuntoIds.includes(id));

            return (
              <li key={t.id} className={open ? "topico-card open" : "topico-card"}>
                <div className="topico-card-head">
                  <div className="topico-card-title">
                    <span className="topico-name">{topicoLabel(ti + 1, t.nome)}</span>
                    <span className="topico-meta">
                      MÉDIA DO TÓPICO <Score value={t.media} />
                      <span className="muted dense inline-count">
                        {t.assuntos.length} assunto{t.assuntos.length === 1 ? "" : "s"}
                      </span>
                    </span>
                    <span className="topico-totais-stack">
                      <span
                        className={
                          meetsMinVolume(t.total, t.assuntos.length)
                            ? "topico-totais-line met-min"
                            : "topico-totais-line"
                        }
                      >
                        Totais:{" "}
                        <span className="total-digits">{formatAbs(t.total)}</span>
                      </span>
                      <TopicMinVolume qtdAssuntos={t.assuntos.length} />
                    </span>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() =>
                        run(async () => {
                          const nome = await promptName(`Renomear tópico (${t.nome})`);
                          if (!nome) return;
                          await api.renameTopico(t.id, nome);
                        })
                      }
                    >
                      Renomear
                    </button>
                    <ConfirmButton
                      label="Excluir"
                      confirm={`Excluir tópico “${t.nome}”?`}
                      className="btn danger"
                      onConfirm={() =>
                        run(async () => api.deleteTopico(t.id).then(() => undefined))
                      }
                    />
                    <button
                      type="button"
                      className={excluirOpen ? "btn primary" : "btn"}
                      aria-pressed={excluirOpen}
                      title="Selecionar vários assuntos para excluir"
                      disabled={t.assuntos.length === 0}
                      onClick={() =>
                        excluirOpen
                          ? clearExcluirMode()
                          : startExcluirAssuntos(t.id, t.assuntos.length)
                      }
                    >
                      Excluir assuntos
                    </button>
                    <button
                      type="button"
                      className="btn"
                      aria-expanded={
                        colarOpen && colarAssunto?.position === "above"
                      }
                      title="Colar lista de assuntos acima dos atuais"
                      onClick={() => openColarAssuntos(t.id, "above")}
                    >
                      Colar acima
                    </button>
                    <button
                      type="button"
                      className="btn"
                      aria-expanded={
                        colarOpen && colarAssunto?.position === "below"
                      }
                      title="Colar lista de assuntos abaixo dos atuais"
                      onClick={() => openColarAssuntos(t.id, "below")}
                    >
                      Colar abaixo
                    </button>
                    {open ? (
                      <button type="button" className="btn" onClick={collapse}>
                        recolher
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn primary"
                        onClick={() => expand(t.id)}
                      >
                        expandir
                      </button>
                    )}
                  </div>
                </div>

                {open ? (
                  <div className="topico-expanded">
                    <div className="topico-expanded-toolbar">
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          run(async () => {
                            const nome = await promptName("Nome do assunto");
                            if (!nome) return;
                            await api.addAssunto(t.id, nome);
                          })
                        }
                      >
                        + Assunto
                      </button>
                      <button
                        type="button"
                        className="btn"
                        aria-expanded={
                          colarOpen && colarAssunto?.position === "above"
                        }
                        onClick={() => openColarAssuntos(t.id, "above")}
                      >
                        Colar acima
                      </button>
                      <button
                        type="button"
                        className="btn"
                        aria-expanded={
                          colarOpen && colarAssunto?.position === "below"
                        }
                        onClick={() => openColarAssuntos(t.id, "below")}
                      >
                        Colar abaixo
                      </button>
                      {t.assuntos.length > 0 ? (
                        <button
                          type="button"
                          className={excluirOpen ? "btn primary" : "btn"}
                          aria-pressed={excluirOpen}
                          onClick={() =>
                            excluirOpen
                              ? clearExcluirMode()
                              : startExcluirAssuntos(t.id, t.assuntos.length)
                          }
                        >
                          Excluir assuntos
                        </button>
                      ) : null}
                    </div>

                    {colarOpen && colarAssunto ? (
                      <ColarListaAssuntos
                        topicoId={t.id}
                        run={run}
                        initialPosition={colarAssunto.position}
                        onDone={() => setColarAssunto(null)}
                      />
                    ) : null}

                    {excluirOpen ? (
                      <div className="excluir-assuntos-bar" role="group">
                        <label className="excluir-select-all">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedAssuntoIds(allIds);
                              } else {
                                setSelectedAssuntoIds([]);
                              }
                            }}
                          />
                          Selecionar tudo
                        </label>
                        <span className="muted dense">
                          {selectedAssuntoIds.length} selecionado
                          {selectedAssuntoIds.length === 1 ? "" : "s"}
                        </span>
                        <ConfirmButton
                          label={
                            selectedAssuntoIds.length > 0
                              ? `Excluir ${selectedAssuntoIds.length}`
                              : "Excluir selecionados"
                          }
                          confirm={`Excluir ${selectedAssuntoIds.length} assunto${selectedAssuntoIds.length === 1 ? "" : "s"} deste tópico?`}
                          className="btn danger"
                          disabled={selectedAssuntoIds.length === 0}
                          onConfirm={() =>
                            run(async () => {
                              if (selectedAssuntoIds.length === 0) return;
                              await api.deleteAssuntosBulk(
                                t.id,
                                selectedAssuntoIds,
                              );
                              clearExcluirMode();
                            })
                          }
                        />
                        <button
                          type="button"
                          className="btn ghost"
                          onClick={clearExcluirMode}
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : null}

                    {t.assuntos.length === 0 ? (
                      <p className="muted dense">
                        Nenhum assunto ainda. Adicione um a um ou use{" "}
                        <strong>Colar acima</strong> /{" "}
                        <strong>Colar abaixo</strong>.
                      </p>
                    ) : (
                      <>
                        <div className="assunto-list">
                          {shown.map((a, i) => (
                            <AssuntoCard
                              key={a.id}
                              assunto={a}
                              ordem={i + 1}
                              qtdAssuntos={t.assuntos.length}
                              run={run}
                              selectMode={excluirOpen}
                              selected={selectedAssuntoIds.includes(a.id)}
                              onToggleSelect={() => toggleAssuntoSelected(a.id)}
                            />
                          ))}
                        </div>
                        <div className="topico-expand-actions">
                          {hasMore ? (
                            <button
                              type="button"
                              className="btn"
                              onClick={() =>
                                setVisibleCount((n) =>
                                  Math.min(n + ASSUNTOS_PAGE, t.assuntos.length),
                                )
                              }
                            >
                              mais topicos
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn"
                            onClick={() =>
                              run(async () => {
                                const nome = await promptName("Nome do assunto");
                                if (!nome) return;
                                await api.addAssunto(t.id, nome);
                              })
                            }
                          >
                            + Assunto
                          </button>
                          <button
                            type="button"
                            className="btn"
                            aria-expanded={
                              colarOpen && colarAssunto?.position === "above"
                            }
                            onClick={() => openColarAssuntos(t.id, "above")}
                          >
                            Colar acima
                          </button>
                          <button
                            type="button"
                            className="btn"
                            aria-expanded={
                              colarOpen && colarAssunto?.position === "below"
                            }
                            onClick={() => openColarAssuntos(t.id, "below")}
                          >
                            Colar abaixo
                          </button>
                          <button type="button" className="btn" onClick={collapse}>
                            recolher
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function AssuntoCard({
  assunto,
  ordem,
  qtdAssuntos,
  run,
  selectMode = false,
  selected = false,
  onToggleSelect,
}: {
  assunto: AssuntoNode;
  ordem: number;
  qtdAssuntos: number;
  run: RunFn;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}) {
  const display = assuntoLabel(ordem, assunto.nome);
  const porPdf = minQuestoesPorPdf(qtdAssuntos);
  const totalMetPdf = meetsPerPdf(assunto.total, qtdAssuntos);
  return (
    <article className={selected ? "assunto-row assunto-row-selected" : "assunto-row"}>
      <div className="assunto-main">
        <div className="assunto-title-line">
          {selectMode ? (
            <label className="assunto-select">
              <input
                type="checkbox"
                checked={selected}
                onChange={() => onToggleSelect?.()}
                aria-label={`Selecionar ${display}`}
              />
            </label>
          ) : null}
          <div className="assunto-title">{display}</div>
          {selectMode ? null : (
            <>
          <button
            type="button"
            className="btn ghost btn-renomear"
            onClick={() => {
              void (async () => {
                const previous = assunto.nome;
                const nome = await promptName(`Renomear assunto (${previous})`);
                if (!nome) return;
                await run(
                  async () => {
                    await api.renameAssunto(assunto.id, nome);
                  },
                  {
                    label: `renomear “${previous}”`,
                    undo: async () => {
                      await api.renameAssunto(assunto.id, previous);
                    },
                  },
                );
              })();
            }}
          >
            Renomear
          </button>
          <ConfirmButton
            label="Excluir"
            confirm={`Excluir assunto “${assunto.nome}”?`}
            className="btn ghost btn-renomear"
            onConfirm={() =>
              run(async () => api.deleteAssunto(assunto.id).then(() => undefined))
            }
          />
          <button
            type="button"
            className="btn ghost btn-renomear"
            onClick={() => {
              void (async () => {
                const nome = await promptName("Nome do assunto (abaixo)");
                if (!nome) return;
                await run(async () => {
                  await api.addAssuntoAfter(assunto.id, nome);
                });
              })();
            }}
          >
            +assunto abaixo
          </button>
            </>
          )}
        </div>
        <div className="assunto-side">
          {selectMode ? null : (
            <ConfirmButton
              label="×"
              title={`Excluir assunto “${assunto.nome}”`}
              confirm={`Excluir assunto “${assunto.nome}”?`}
              className="btn-x"
              onConfirm={() =>
                run(async () => api.deleteAssunto(assunto.id).then(() => undefined))
              }
            />
          )}
          <div className="u20">
            <span>ACUMULADO U20</span>
            <Score value={assunto.u20} size="lg" />
            <span className="assunto-total-stack">
              <span className="chip total-chip">
                Total{" "}
                <span className={totalMetPdf ? "total-digits met-min" : "total-digits"}>
                  {formatAbs(assunto.total)}
                </span>
              </span>
              {porPdf !== null ? (
                <span className="topic-min-pdf assunto-min-pdf">{porPdf}/pdf</span>
              ) : null}
            </span>
          </div>
        </div>
      </div>

      <form
        className="entry-form-inline"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fd = new FormData(form);
          const acertos = Number(fd.get("acertos"));
          const quantidade = Number(fd.get("quantidade"));
          run(
            async () => {
              const { entry } = await api.addHistorico(assunto.id, acertos, quantidade);
              form.reset();
              (form as HTMLFormElement & { __lastEntryId?: string }).__lastEntryId = entry.id;
            },
            {
              label: `registrar ${acertos}/${quantidade}`,
              undo: async () => {
                const id = (form as HTMLFormElement & { __lastEntryId?: string }).__lastEntryId;
                if (id) await api.deleteHistorico(id);
              },
            },
          );
        }}
      >
        <span className="entry-inline-label">Novo bloco</span>
        <label className="entry-inline-field">
          <span>Acertos:</span>
          <input name="acertos" type="number" min={0} required inputMode="numeric" />
        </label>
        <label className="entry-inline-field">
          <span>Total:</span>
          <input name="quantidade" type="number" min={1} required inputMode="numeric" />
        </label>
        <button type="submit" className="btn primary">
          Registrar
        </button>
      </form>

      <div className="recentes">
        {assunto.recentes.length === 0 ? (
          <span className="muted">Sem histórico</span>
        ) : (
          assunto.recentes.map((h) => (
            <span key={h.id} className="chip">
              <Score value={h.percentual} size="sm" />
              <span className="chip-meta">
                {h.acertos}/{h.quantidade}
              </span>
              <ConfirmButton
                label="×"
                title={`Excluir registro ${h.acertos}/${h.quantidade}`}
                confirm={`Excluir este registro (${h.acertos}/${h.quantidade} · ${h.percentual.toFixed(1).replace(".", ",")}%)?`}
                className="btn-x chip-x"
                onConfirm={() =>
                  run(
                    async () => {
                      await api.deleteHistorico(h.id);
                    },
                    {
                      label: `excluir registro ${h.acertos}/${h.quantidade}`,
                      undo: async () => {
                        await api.addHistorico(assunto.id, h.acertos, h.quantidade);
                      },
                    },
                  )
                }
              />
            </span>
          ))
        )}
      </div>
    </article>
  );
}

function EstruturaView({
  tree,
  run,
}: {
  tree: TreePayload;
  run: RunFn;
}) {
  const [colarMateriaId, setColarMateriaId] = useState<string | null>(null);
  const [colarAssunto, setColarAssunto] = useState<{
    topicoId: string;
    position: "above" | "below";
  } | null>(null);
  const [excluirAssuntoTopicoId, setExcluirAssuntoTopicoId] = useState<
    string | null
  >(null);
  const [selectedAssuntoIds, setSelectedAssuntoIds] = useState<string[]>([]);

  function clearExcluirMode() {
    setExcluirAssuntoTopicoId(null);
    setSelectedAssuntoIds([]);
  }

  function openColarAssuntos(
    topicoId: string,
    position: "above" | "below",
  ) {
    clearExcluirMode();
    setColarAssunto((cur) =>
      cur?.topicoId === topicoId && cur.position === position
        ? null
        : { topicoId, position },
    );
  }

  function startExcluirAssuntos(topicoId: string) {
    setColarAssunto(null);
    setExcluirAssuntoTopicoId(topicoId);
    setSelectedAssuntoIds([]);
  }

  function toggleAssuntoSelected(id: string) {
    setSelectedAssuntoIds((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );
  }

  return (
    <section className="estrutura">
      <div className="page-head">
        <div>
          <h1>Estrutura</h1>
          <p className="muted">Adicionar, renomear ou excluir matérias, tópicos e assuntos.</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() =>
            run(async () => {
              const nome = await promptName("Nome da matéria");
              if (!nome) return;
              await api.addMateria(tree.profile.id, nome);
            })
          }
        >
          + Matéria
        </button>
      </div>
      {tree.materias.map((m, mi) => (
        <article key={m.id} className="struct-block">
          <div className="struct-row">
            <strong>{materiaLabel(mi + 1, m.nome)}</strong>
            <div className="row-actions">
              <button
                type="button"
                className="btn ghost"
                onClick={() =>
                  run(async () => {
                    const nome = await promptName(`Renomear matéria (${m.nome})`);
                    if (!nome) return;
                    await api.renameMateria(m.id, nome);
                  })
                }
              >
                Renomear
              </button>
              <ConfirmButton
                label="Excluir"
                confirm={`Excluir matéria “${m.nome}” e todo o conteúdo?`}
                className="btn danger"
                onConfirm={() => run(async () => api.deleteMateria(m.id).then(() => undefined))}
              />
              <button
                type="button"
                className="btn"
                onClick={() =>
                  run(async () => {
                    const nome = await promptName("Nome do tópico");
                    if (!nome) return;
                    await api.addTopico(m.id, nome);
                  })
                }
              >
                + Tópico
              </button>
              <button
                type="button"
                className="btn"
                aria-expanded={colarMateriaId === m.id}
                onClick={() =>
                  setColarMateriaId((cur) => (cur === m.id ? null : m.id))
                }
              >
                Colar lista
              </button>
            </div>
          </div>
          {colarMateriaId === m.id ? (
            <ColarListaTopicos
              materiaId={m.id}
              run={run}
              onDone={() => setColarMateriaId(null)}
            />
          ) : null}
          {m.topicos.map((t, ti) => {
            const colarOpen = colarAssunto?.topicoId === t.id;
            const excluirOpen = excluirAssuntoTopicoId === t.id;
            const allIds = t.assuntos.map((a) => a.id);
            const allSelected =
              allIds.length > 0 &&
              allIds.every((id) => selectedAssuntoIds.includes(id));

            return (
            <div key={t.id} className="struct-topico">
              <div className="struct-row">
                <span>{topicoLabel(ti + 1, t.nome)}</span>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() =>
                      run(async () => {
                        const nome = await promptName(`Renomear tópico (${t.nome})`);
                        if (!nome) return;
                        await api.renameTopico(t.id, nome);
                      })
                    }
                  >
                    Renomear
                  </button>
                  <ConfirmButton
                    label="Excluir"
                    confirm={`Excluir tópico “${t.nome}”?`}
                    className="btn danger"
                    onConfirm={() => run(async () => api.deleteTopico(t.id).then(() => undefined))}
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      run(async () => {
                        const nome = await promptName("Nome do assunto");
                        if (!nome) return;
                        await api.addAssunto(t.id, nome);
                      })
                    }
                  >
                    + Assunto
                  </button>
                  <button
                    type="button"
                    className={excluirOpen ? "btn primary" : "btn"}
                    aria-pressed={excluirOpen}
                    disabled={t.assuntos.length === 0}
                    onClick={() =>
                      excluirOpen
                        ? clearExcluirMode()
                        : startExcluirAssuntos(t.id)
                    }
                  >
                    Excluir assuntos
                  </button>
                  <button
                    type="button"
                    className="btn"
                    aria-expanded={
                      colarOpen && colarAssunto?.position === "above"
                    }
                    onClick={() => openColarAssuntos(t.id, "above")}
                  >
                    Colar acima
                  </button>
                  <button
                    type="button"
                    className="btn"
                    aria-expanded={
                      colarOpen && colarAssunto?.position === "below"
                    }
                    onClick={() => openColarAssuntos(t.id, "below")}
                  >
                    Colar abaixo
                  </button>
                </div>
              </div>
              {colarOpen && colarAssunto ? (
                <ColarListaAssuntos
                  topicoId={t.id}
                  run={run}
                  initialPosition={colarAssunto.position}
                  onDone={() => setColarAssunto(null)}
                />
              ) : null}
              {excluirOpen ? (
                <div className="excluir-assuntos-bar" role="group">
                  <label className="excluir-select-all">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedAssuntoIds(allIds);
                        } else {
                          setSelectedAssuntoIds([]);
                        }
                      }}
                    />
                    Selecionar tudo
                  </label>
                  <span className="muted dense">
                    {selectedAssuntoIds.length} selecionado
                    {selectedAssuntoIds.length === 1 ? "" : "s"}
                  </span>
                  <ConfirmButton
                    label={
                      selectedAssuntoIds.length > 0
                        ? `Excluir ${selectedAssuntoIds.length}`
                        : "Excluir selecionados"
                    }
                    confirm={`Excluir ${selectedAssuntoIds.length} assunto${selectedAssuntoIds.length === 1 ? "" : "s"} deste tópico?`}
                    className="btn danger"
                    disabled={selectedAssuntoIds.length === 0}
                    onConfirm={() =>
                      run(async () => {
                        if (selectedAssuntoIds.length === 0) return;
                        await api.deleteAssuntosBulk(t.id, selectedAssuntoIds);
                        clearExcluirMode();
                      })
                    }
                  />
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={clearExcluirMode}
                  >
                    Cancelar
                  </button>
                </div>
              ) : null}
              <ul className="struct-assuntos">
                {t.assuntos.map((a, i) => (
                  <li
                    key={a.id}
                    className={
                      excluirOpen && selectedAssuntoIds.includes(a.id)
                        ? "struct-row nested struct-row-selected"
                        : "struct-row nested"
                    }
                  >
                    {excluirOpen ? (
                      <label className="assunto-select">
                        <input
                          type="checkbox"
                          checked={selectedAssuntoIds.includes(a.id)}
                          onChange={() => toggleAssuntoSelected(a.id)}
                          aria-label={`Selecionar ${assuntoLabel(i + 1, a.nome)}`}
                        />
                      </label>
                    ) : null}
                    <span>{assuntoLabel(i + 1, a.nome)}</span>
                    {excluirOpen ? null : (
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn ghost"
                        onClick={() =>
                          run(async () => {
                            const nome = await promptName(`Renomear assunto (${a.nome})`);
                            if (!nome) return;
                            await api.renameAssunto(a.id, nome);
                          })
                        }
                      >
                        Renomear
                      </button>
                      <ConfirmButton
                        label="Excluir"
                        confirm={`Excluir assunto “${a.nome}”?`}
                        className="btn danger"
                        onConfirm={() =>
                          run(async () => api.deleteAssunto(a.id).then(() => undefined))
                        }
                      />
                      <button
                        type="button"
                        className="btn ghost"
                        onClick={() => {
                          void (async () => {
                            const nome = await promptName("Nome do assunto (abaixo)");
                            if (!nome) return;
                            await run(async () => {
                              await api.addAssuntoAfter(a.id, nome);
                            });
                          })();
                        }}
                      >
                        +assunto abaixo
                      </button>
                    </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            );
          })}
        </article>
      ))}
    </section>
  );
}

function PerfisView({
  profiles,
  activeId,
  run,
}: {
  profiles: Profile[];
  activeId: string | null;
  run: RunFn;
}) {
  const [form, setForm] = useState({
    nome: "",
    identificacao: "",
    concurso: "",
    cargo: "",
  });
  const [importInfo, setImportInfo] = useState<string | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  const cremerj = profiles.find((p) =>
    `${p.nome} ${p.concurso} ${p.identificacao}`.toLowerCase().includes("cremerj"),
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await api.importCremerjStatus();
        if (cancelled) return;
        if (!s.profile) {
          setImportInfo(null);
          return;
        }
        setImportInfo(
          s.imported
            ? `PDF CREMERJ já importado${s.importedAt ? ` (${new Date(s.importedAt).toLocaleString("pt-BR")})` : ""}.`
            : "Há dados da planilha PDF prontos para importar neste perfil.",
        );
      } catch {
        if (!cancelled) setImportInfo(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profiles]);

  return (
    <section className="perfis">
      <div className="page-head">
        <div>
          <h1>Perfis</h1>
          <p className="muted">
            Dados sincronizados na conta (nuvem). Troque de perfil ao mudar de concurso.
          </p>
        </div>
      </div>
      <div className="perfis-grid">
        <div className="panel">
          <h2>Seus perfis</h2>
          {profiles.length === 0 ? (
            <p className="muted">Nenhum perfil ainda.</p>
          ) : (
            <ul className="profile-list">
              {profiles.map((p) => (
                <li key={p.id} className={p.id === activeId ? "active" : ""}>
                  <div>
                    <strong>{p.nome}</strong>
                    <div className="muted dense">
                      {[p.identificacao, p.concurso, p.cargo].filter(Boolean).join(" · ") ||
                        "Sem metadados"}
                    </div>
                  </div>
                  <div className="row-actions">
                    {p.id !== activeId ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => run(async () => api.activateProfile(p.id).then(() => undefined))}
                      >
                        Ativar
                      </button>
                    ) : (
                      <span className="badge-on">Ativo</span>
                    )}
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() =>
                        run(async () => {
                          const nome = await promptName(`Nome (${p.nome})`);
                          if (!nome) return;
                          const identificacao =
                            window.prompt("Identificação", p.identificacao) ?? p.identificacao;
                          const concurso =
                            window.prompt("Concurso / órgão", p.concurso) ?? p.concurso;
                          const cargo = window.prompt("Cargo", p.cargo) ?? p.cargo;
                          await api.updateProfile(p.id, {
                            nome,
                            identificacao,
                            concurso,
                            cargo,
                          });
                        })
                      }
                    >
                      Editar
                    </button>
                    <ConfirmButton
                      label="Excluir"
                      confirm={`Excluir perfil “${p.nome}”?`}
                      className="btn danger"
                      onConfirm={() =>
                        run(async () => api.deleteProfile(p.id).then(() => undefined))
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {cremerj ? (
            <div className="import-box">
              <h3>Importar planilha PDF (CREMERJ)</h3>
              <p className="muted dense">
                Preenche tópicos, assuntos e scores do PDF no perfil{" "}
                <strong>{cremerj.nome}</strong>
                {cremerj.concurso ? ` · ${cremerj.concurso}` : ""}. Idempotente — não apaga outros
                perfis nem sobrescreve histórico já existente.
              </p>
              {importInfo ? <p className="muted dense">{importInfo}</p> : null}
              <button
                type="button"
                className="btn primary"
                disabled={importBusy}
                onClick={() =>
                  run(async () => {
                    setImportBusy(true);
                    try {
                      const r = await api.importCremerj({ profileId: cremerj.id });
                      if (r.alreadyImported) {
                        setImportInfo("PDF CREMERJ já estava importado (nada alterado).");
                        return;
                      }
                      setImportInfo(
                        `Importado: +${r.created.topicos} tópicos, +${r.created.assuntos} assuntos, +${r.created.historico} entradas de histórico.`,
                      );
                    } finally {
                      setImportBusy(false);
                    }
                  })
                }
              >
                {importBusy ? "Importando…" : "Importar dados do PDF"}
              </button>
            </div>
          ) : null}
        </div>
        <form
          className="panel form-panel"
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.nome.trim()) return;
            run(async () => {
              await api.createProfile({ ...form, seedMaterias: true });
              setForm({ nome: "", identificacao: "", concurso: "", cargo: "" });
            });
          }}
        >
          <h2>Novo perfil</h2>
          <label>
            Nome
            <input
              value={form.nome}
              onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
              required
              placeholder="ex.: gabriel"
            />
          </label>
          <label>
            Identificação
            <input
              value={form.identificacao}
              onChange={(e) => setForm((f) => ({ ...f, identificacao: e.target.value }))}
              placeholder="opcional"
            />
          </label>
          <label>
            Concurso / órgão
            <input
              value={form.concurso}
              onChange={(e) => setForm((f) => ({ ...f, concurso: e.target.value }))}
              placeholder="ex.: CREMERJ"
            />
          </label>
          <label>
            Cargo
            <input
              value={form.cargo}
              onChange={(e) => setForm((f) => ({ ...f, cargo: e.target.value }))}
              placeholder="ex.: Analista"
            />
          </label>
          <p className="muted dense">Inclui as 7 matérias sugeridas; tópicos começam vazios.</p>
          <button type="submit" className="btn primary">
            Criar perfil
          </button>
        </form>
      </div>
    </section>
  );
}
