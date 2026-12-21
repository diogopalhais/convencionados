import type { Location, QualityReport, Snapshot } from "@sns-conv/schema";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router";
import { App } from "./App";
import { BRAND, SITE_URL } from "./brand";
import { loaded } from "./data";
import { homeMarkdown, htmlToMarkdown, providerMarkdown } from "./markdown";
import { SUMMARY_ID, type Summary } from "./static-page";

/** Usado só no build (scripts/prerender.mjs): cada página sai com o seu HTML, título e Markdown. */
export interface Page {
  /** caminho do ficheiro em dist, sem extensão */
  file: string;
  html: string;
  md: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** JSON dentro de <script>: um "</script>" nos dados não pode fechar a etiqueta */
const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

function set(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) throw new Error(`prerender: falta ${pattern} no index.html`);
  return html.replace(pattern, () => value);
}

function page(
  template: string,
  path: string,
  o: { title?: string; description?: string; extra?: string },
) {
  const body = renderToString(
    <StaticRouter location={path}>
      <App />
    </StaticRouter>,
  ).replace(/<circle cx="[^"]*" cy="[^"]*" r="[^"]*" style="--delay[^>]*><\/circle>/g, "");
  let html = set(template, /<div id="root"><\/div>/, `<div id="root">${body}</div>`);
  html = set(
    html,
    /<meta name="x-prerendered"[^>]*>/,
    `<meta name="x-prerendered" content="${path}" />`,
  );
  if (path !== "/") {
    const url = `${SITE_URL}${path}`;
    const title = esc(`${o.title} · ${BRAND}`);
    const description = esc(o.description ?? "");
    html = set(html, /<title>[^<]*<\/title>/, `<title>${title}</title>`);
    html = set(
      html,
      /<meta name="description"[^>]*>/,
      `<meta name="description" content="${description}" />`,
    );
    html = set(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />`);
    html = set(
      html,
      /<meta property="og:title"[^>]*>/,
      `<meta property="og:title" content="${title}" />`,
    );
    html = set(
      html,
      /<meta property="og:description"[^>]*>/,
      `<meta property="og:description" content="${description}" />`,
    );
    html = set(
      html,
      /<meta property="og:url"[^>]*>/,
      `<meta property="og:url" content="${url}" />`,
    );
    html = set(html, /<script type="application\/ld\+json">[\s\S]*?<\/script>/, "");
  }
  html = set(
    html,
    /<\/head>/,
    `${o.extra ?? ""}<link rel="alternate" type="text/markdown" href="${path === "/" ? "/index" : path}.md" /></head>`,
  );
  return { html, body };
}

function providerJsonLd(l: Location): string {
  return `<script type="application/ld+json">${json({
    "@context": "https://schema.org",
    "@type": "MedicalBusiness",
    name: l.name,
    url: `${SITE_URL}/p/${l.id}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: l.address.street,
      postalCode: l.address.postalCode ?? undefined,
      addressLocality: l.address.locality ?? undefined,
      addressCountry: "PT",
    },
    telephone: l.phones[0] ? `+351${l.phones[0]}` : undefined,
    // só coordenadas exatas: as aproximadas pelo código postal seriam enganadoras aqui
    geo:
      l.coords && l.coordsSource !== "approx"
        ? { "@type": "GeoCoordinates", latitude: l.coords.lat, longitude: l.coords.lon }
        : undefined,
  })}</script>`;
}

export function* pages(
  template: string,
  snapshot: Snapshot,
  report: QualityReport,
  reportMarkdown: string,
): Generator<Page> {
  loaded.snapshot = snapshot;
  loaded.report = report;

  const count = new Map<string, number>();
  for (const l of snapshot.locations)
    for (const a of new Set(l.conventions.map((c) => c.area.code)))
      count.set(a, (count.get(a) ?? 0) + 1);
  const areas = snapshot.areas
    .map((area) => ({ area, count: count.get(area.code) ?? 0 }))
    .sort((a, b) => b.count - a.count);
  const summary: Summary = { version: snapshot.version, total: snapshot.counts.locations, areas };
  yield {
    file: "index",
    html: page(template, "/", {
      extra: `<script type="application/json" id="${SUMMARY_ID}">${json(summary)}</script>`,
    }).html,
    md: homeMarkdown(
      snapshot,
      areas.map((a) => ({ name: a.area.name, count: a.count })),
    ),
  };

  const privacy = page(template, "/privacidade", {
    title: "Privacidade, fontes e contacto",
    description:
      "O que o Convencionados faz com os seus dados, de onde vêm as listas de prestadores e como nos contactar.",
  });
  const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(privacy.body)?.[1] ?? "";
  yield { file: "privacidade", html: privacy.html, md: htmlToMarkdown(main) };

  yield {
    file: "qualidade",
    html: page(template, "/qualidade", {
      title: "Qualidade dos dados",
      description:
        "Verificações, cobertura e anomalias da lista de prestadores convencionados com o SNS, atualizada todos os meses.",
    }).html,
    md: reportMarkdown,
  };

  for (const l of snapshot.locations) {
    const names = [...new Set(l.conventions.map((c) => c.area.name))].join(", ");
    const where = l.address.municipalityName ?? l.address.locality ?? "Portugal";
    yield {
      file: `p/${l.id}`,
      html: page(template, `/p/${l.id}`, {
        title: `${l.name}, ${where}`,
        description: `${names} com convenção SNS em ${where}. Morada, telefone e lista de exames de ${l.name}.`,
        extra: providerJsonLd(l),
      }).html,
      md: providerMarkdown(l, snapshot.version),
    };
  }
}
