"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createRoot, type Root } from "react-dom/client";

type PromptRequest = {
  label: string;
  resolve: (value: string | null) => void;
};

const pending: PromptRequest[] = [];
let bumpHost: (() => void) | null = null;
let hostRoot: Root | null = null;

function ensureHost() {
  if (typeof document === "undefined") return;
  if (hostRoot) return;
  const el = document.createElement("div");
  el.id = "gvs-prompt-host";
  document.body.appendChild(el);
  hostRoot = createRoot(el);
  hostRoot.render(<PromptNameHost />);
}

/** Nome via modal (não window.prompt — flaky no Safari/mobile). */
export function promptName(label: string): Promise<string | null> {
  ensureHost();
  return new Promise((resolve) => {
    pending.push({ label, resolve });
    bumpHost?.();
  });
}

function PromptNameHost() {
  const [, setTick] = useState(0);
  const current = pending[0] ?? null;

  useEffect(() => {
    bumpHost = () => setTick((n) => n + 1);
    return () => {
      bumpHost = null;
    };
  }, []);

  if (!current) return null;

  return (
    <NameModal
      key={`${current.label}-${pending.length}`}
      label={current.label}
      onCancel={() => {
        const req = pending.shift();
        req?.resolve(null);
        bumpHost?.();
      }}
      onSubmit={(nome) => {
        const req = pending.shift();
        req?.resolve(nome);
        bumpHost?.();
      }}
    />
  );
}

function NameModal({
  label,
  onCancel,
  onSubmit,
}: {
  label: string;
  onCancel: () => void;
  onSubmit: (nome: string) => void;
}) {
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [onCancel]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError("Informe um nome.");
      inputRef.current?.focus();
      return;
    }
    onSubmit(trimmed);
  }

  return (
    <div
      className="name-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="name-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} className="name-modal-title">
          {label}
        </h2>
        <form onSubmit={submit} className="name-modal-form">
          <label className="name-modal-label">
            Nome
            <input
              ref={inputRef}
              type="text"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError(null);
              }}
              autoComplete="off"
              enterKeyHint="done"
            />
          </label>
          {error ? <p className="name-modal-error">{error}</p> : null}
          <div className="name-modal-actions">
            <button type="button" className="btn ghost" onClick={onCancel}>
              Cancelar
            </button>
            <button type="submit" className="btn primary">
              Confirmar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ConfirmButton({
  label,
  confirm,
  onConfirm,
  className,
  title,
  disabled = false,
}: {
  label: string;
  confirm: string;
  onConfirm: () => void | Promise<void>;
  className?: string;
  title?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy || disabled}
        title={title ?? label}
        aria-label={title ?? label}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      {open ? (
        <ConfirmModal
          message={confirm}
          busy={busy}
          onCancel={() => {
            if (!busy) setOpen(false);
          }}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onConfirm();
              setOpen(false);
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
    </>
  );
}

function ConfirmModal({
  message,
  busy,
  onCancel,
  onConfirm,
}: {
  message: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}) {
  const titleId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div
      className="name-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className="name-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} className="name-modal-title">
          Confirmar
        </h2>
        <p className="name-modal-message">{message}</p>
        <div className="name-modal-actions">
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn danger"
            disabled={busy}
            onClick={() => void onConfirm()}
          >
            {busy ? "Aguarde…" : "Confirmar"}
          </button>
        </div>
      </div>
    </div>
  );
}
