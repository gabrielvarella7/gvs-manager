import { json, requireViewer } from "@/lib/auth";
import { AuthzError, addTopico, addTopicosBulk } from "@/lib/data";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const body = (await request.json()) as {
      materiaId?: string;
      nome?: string;
      nomes?: string[];
    };
    if (!body.materiaId) {
      return json({ error: "materiaId obrigatório" }, { status: 400 });
    }
    const owner = { sub: viewer.sub, stage: viewer.stage };

    if (Array.isArray(body.nomes)) {
      const topicos = await addTopicosBulk(owner, body.materiaId, body.nomes);
      return json({ topicos }, { status: 201 });
    }

    if (!body.nome?.trim()) {
      return json({ error: "materiaId e nome (ou nomes) obrigatórios" }, { status: 400 });
    }
    const topico = await addTopico(owner, body.materiaId, body.nome);
    return json({ topico }, { status: 201 });
  } catch (e) {
    if (e instanceof AuthzError) {
      return json({ error: e.message }, { status: e.status === 404 ? 404 : 400 });
    }
    throw e;
  }
}
