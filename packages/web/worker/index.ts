/**
 * Worker à frente dos assets estáticos (run_worker_first):
 * 1. http:// e www → 301 para https://convencionados.xyz (só em produção; em `wrangler dev` não redireciona)
 * 2. barra final → 301 para o endereço sem barra
 * 3. `Accept: text/markdown` numa página → a versão .md da mesma página
 * 4. tudo o resto → os ficheiros de dist (com public/_headers). Cada página da app é um ficheiro
 *    escrito por scripts/prerender.mjs; o que não existe recebe o 404.html com estado 404.
 */
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const HOST = "convencionados.xyz";
const PAGES = [/^\/$/, /^\/p\/\d+$/, /^\/qualidade$/, /^\/privacidade$/];
const LINKS = [
  '</llms.txt>; rel="describedby"; type="text/plain"',
  '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
  '</sitemap.xml>; rel="sitemap"; type="application/xml"',
];

/** O cliente prefere Markdown a HTML? (os navegadores nunca pedem text/markdown) */
function wantsMarkdown(accept: string | null): boolean {
  const q = (type: string) => {
    const part = (accept ?? "").split(",").find((p) => p.trim().split(";")[0]?.trim() === type);
    return part ? Number(/;\s*q=([\d.]+)/.exec(part)?.[1] ?? 1) : 0;
  };
  return q("text/markdown") > 0 && q("text/markdown") >= q("text/html");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const prod = url.hostname === HOST || url.hostname.endsWith(`.${HOST}`);
    // esquema visto pela Cloudflare; ausente em `wrangler dev`, que emula o host de produção em http
    const scheme = /"scheme":"(\w+)"/.exec(request.headers.get("cf-visitor") ?? "")?.[1];

    if (prod && (scheme === "http" || url.hostname !== HOST)) {
      url.protocol = "https:";
      url.hostname = HOST;
      return Response.redirect(url.toString(), 301);
    }

    // barra final nas páginas da app → versão canónica sem barra
    if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
      const bare = url.pathname.replace(/\/+$/, "");
      if (PAGES.some((r) => r.test(bare))) {
        url.pathname = bare;
        return Response.redirect(url.toString(), 301);
      }
    }

    const isPage = PAGES.some((r) => r.test(url.pathname));
    const markdown = isPage && wantsMarkdown(request.headers.get("accept"));
    const mdPath = `${url.pathname === "/" ? "/index" : url.pathname}.md`;
    const asset = await env.ASSETS.fetch(
      markdown ? new Request(new URL(mdPath, url), request) : request,
    );
    const isMarkdown = markdown || url.pathname.endsWith(".md");
    if ((!isPage && !isMarkdown) || (asset.status !== 200 && asset.status !== 304)) return asset;

    const headers = new Headers(asset.headers);
    if (isMarkdown) {
      const page = (markdown ? url.pathname : url.pathname.slice(0, -3)).replace(/^\/index$/, "/");
      headers.set("Content-Type", "text/markdown; charset=utf-8");
      headers.append("Link", `<https://${HOST}${page}>; rel="canonical"`);
      if (markdown) headers.set("Content-Location", mdPath);
    } else {
      headers.set(
        "Link",
        [...LINKS, `<${mdPath}>; rel="alternate"; type="text/markdown"`].join(", "),
      );
    }
    if (isPage) headers.append("Vary", "Accept");
    return new Response(asset.body, { status: asset.status, headers });
  },
};
