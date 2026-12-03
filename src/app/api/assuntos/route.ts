import { json, requireViewer } from "@/lib/auth";
import {
  AuthzError,
  addAssunto,
  addAssuntoAfter,
  addAssuntoBefore,
  addAssuntosBulk,
  deleteAssuntosBulk,
} from "@/lib/data";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const body = (await request.json()) as {
      topicoId?: string;
      nome?: string;
      nomes?: string[];
      afterAssuntoId?: string;
      beforeAssuntoId?: string;
      position?: "above" | "below";
    };
    const owner = { sub: viewer.sub, stage: viewer.stage };

    if (Array.isArray(body.nomes)) {
      if (!body.topicoId) {
        return json({ error: "topicoId e nomes obrigatórios" }, { status: 400 });
      }
      const position = body.position === "above" ? "above" : "below";
      const assuntos = await addAssuntosBulk(
        owner,
        body.topicoId,
        body.nomes,
        position,
      );
      return json({ assuntos }, { status: 201 });
    }

    if (!body.nome?.trim()) {
      return json({ error: "nome obrigatório" }, { status: 400 });
    }

    if (body.beforeAssuntoId) {
      const assunto = await addAssuntoBefore(
        owner,
        body.beforeAssuntoId,
        body.nome,
      );
      return json({ assunto }, { status: 201 });
    }

    if (body.afterAssuntoId) {
      const assunto = await addAssuntoAfter(owner, body.afterAssuntoId, body.nome);
      return json({ assunto }, { status: 201 });
    }

    if (!body.topicoId) {
      return json({ error: "topicoId e nome (ou nomes) obrigatórios" }, { status: 400 });
    }
    const assunto = await addAssunto(owner, body.topicoId, body.nome);
    return json({ assunto }, { status: 201 });
  } catch (e) {
    if (e instanceof AuthzError) {
      return json({ error: e.message }, { status: e.status === 404 ? 404 : 400 });
    }
    throw e;
  }
}

export async function DELETE(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const body = (await request.json()) as {
      topicoId?: string;
      ids?: string[];
    };
    if (!body.topicoId || !Array.isArray(body.ids)) {
      return json({ error: "topicoId e ids obrigatórios" }, { status: 400 });
    }
    const deleted = await deleteAssuntosBulk(
      { sub: viewer.sub, stage: viewer.stage },
      body.topicoId,
      body.ids,
    );
    return json({ ok: true, deleted });
  } catch (e) {
    if (e instanceof AuthzError) {
      return json({ error: e.message }, { status: e.status === 404 ? 404 : 400 });
    }
    throw e;
  }
}
