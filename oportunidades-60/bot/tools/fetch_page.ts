import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

const MAX_CHARS = 12_000;

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export default defineTool({
  description: prompt`
    Baixa o texto visível de uma URL pública (HTML → texto).
    Use para ler páginas de promoção, indicação ou pesquisa.
    Não use em sites de login ou apps fechados.
  `,
  effect: "read",
  inputSchema: z.object({
    url: z.string().url(),
  }),
  async execute({ url }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "user-agent":
            "oportunidades-60-agent/0.1 (+https://cursor.com; deal-scanner)",
          accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        },
        redirect: "follow",
      });
      const contentType = res.headers.get("content-type") ?? "";
      const raw = await res.text();
      const text = contentType.includes("html")
        ? stripHtml(raw)
        : raw.replace(/\s+/g, " ").trim();
      const truncated = text.length > MAX_CHARS;
      return {
        url,
        status: res.status,
        ok: res.ok,
        truncated,
        text: text.slice(0, MAX_CHARS),
      };
    } catch (err) {
      return {
        url,
        status: 0,
        ok: false,
        truncated: false,
        text: "",
        error: err instanceof Error ? err.message : String(err),
      };
    } finally {
      clearTimeout(timer);
    }
  },
});
