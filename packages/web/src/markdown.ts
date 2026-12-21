import type { Location, Snapshot } from "@sns-conv/schema";
import { formatDate, formatInt } from "./format";

const SITE = "https://convencionados.xyz";
/** o texto vem da fonte oficial: sem quebras de linha nem caracteres que o Markdown interprete */
const clean = (s: string) =>
  s
    .replace(/\s+/g, " ")
    .trim()
    .replace(/([\\`*_[\]<>|])/g, "\\$1");

const address = (l: Location) =>
  [l.address.street, [l.address.postalCode, l.address.locality].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");

/** Ficha do prestador em Markdown, servida em /p/{id}.md. */
export function providerMarkdown(l: Location, version: string): string {
  const out = [`# ${clean(l.name)}`, "", `- Morada: ${clean(address(l))}`];
  if (l.address.municipalityName) out.push(`- Concelho: ${clean(l.address.municipalityName)}`);
  if (l.phones.length) out.push(`- Telefone: ${l.phones.join(", ")}`);
  const mail = l.emailSns24 ?? l.email;
  if (mail) out.push(`- Email: ${clean(mail)}`);
  out.push("", "## Exames com convenção");
  for (const c of l.conventions) {
    out.push("", `### ${clean(c.area.name)}`, "");
    if (c.scope) out.push(`Âmbito: ${clean(c.scope)}`, "");
    if (c.valencias.length === 0) out.push("A fonte não lista os exames desta convenção.");
    for (const v of c.valencias) out.push(`- ${clean(v.text)}`);
  }
  if (l.signals.length) {
    out.push("", "## Mais sobre este local", "");
    for (const s of l.signals) out.push(`- ${clean(s.label)}: ${clean(s.detail)}`);
  }
  out.push(
    "",
    `Lista de ${formatDate(version)}. Confirme sempre junto do prestador. Projeto independente, não oficial.`,
    `Página: ${SITE}/p/${l.id}`,
    "",
  );
  return out.join("\n");
}

/** Página inicial em Markdown, servida em /index.md. */
export function homeMarkdown(s: Snapshot, counts: { name: string; count: number }[]): string {
  return [
    "# Convencionados",
    "",
    "Onde fazer o seu P1: prestadores com convenção ativa com o SNS. Projeto independente, não oficial.",
    "",
    `${formatInt(s.counts.locations)} locais. Lista de ${formatDate(s.version)}, atualizada todos os meses.`,
    "",
    "## Áreas de exame",
    "",
    ...counts.map((c) => `- ${clean(c.name)}: ${formatInt(c.count)} locais`),
    "",
    `Dados e endereços: ${SITE}/llms.txt`,
    "",
  ].join("\n");
}

/** Converte o HTML simples das páginas de texto (títulos, parágrafos, listas, ligações). */
export function htmlToMarkdown(html: string): string {
  return `${html
    .replace(/<!--.*?-->/gs, "")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gs, "[$2]($1)")
    .replace(/<b>(.*?)<\/b>/gs, "**$1**")
    .replace(/<h1[^>]*>/g, "\n\n# ")
    .replace(/<h2[^>]*>/g, "\n\n## ")
    .replace(/<li[^>]*>/g, "\n- ")
    .replace(/<(p|ul)[^>]*>/g, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}
