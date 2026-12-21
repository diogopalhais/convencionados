import type { AreaRef } from "@sns-conv/schema";

/** Resumo embutido no HTML da página inicial, para mostrar as áreas antes de chegar a lista (~540 kB). */
export interface Summary {
  version: string;
  total: number;
  areas: { area: AreaRef; count: number }[];
}
export const SUMMARY_ID = "resumo";

/** Texto escrito nos campos estáticos antes de a app arrancar. */
export const early = { q: "", cp: "" };

/** O HTML servido é mesmo o desta página? (o service worker serve o da página inicial em todas) */
export function isPrerendered(): boolean {
  const page = document.querySelector<HTMLMetaElement>('meta[name="x-prerendered"]')?.content;
  return page === window.location.pathname;
}

export function readSummary(): Summary | null {
  if (typeof document === "undefined") return null;
  try {
    return JSON.parse(document.getElementById(SUMMARY_ID)?.textContent ?? "null") as Summary | null;
  } catch {
    return null;
  }
}
