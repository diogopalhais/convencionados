import { describe, expect, it } from "vitest";
import worker from "../worker/index";

/** Imita os assets da Cloudflare, incluindo o 307 vazio de /index.html que deixou as páginas em branco. */
const files: Record<string, string> = {
  "/": "<h1>Início</h1>",
  "/index.md": "# Início",
  "/p/34": "<h1>Prestador</h1>",
  "/p/34.md": "# Prestador",
  "/theme.js": "js",
};
const ASSETS = {
  async fetch(r: Request) {
    const { pathname } = new URL(r.url);
    if (pathname === "/index.html")
      return new Response(null, { status: 307, headers: { Location: "/" } });
    const body = files[pathname];
    return new Response(body ?? "<h1>Página não encontrada</h1>", { status: body ? 200 : 404 });
  },
};
const get = (path: string, headers: Record<string, string> = {}, host = "convencionados.xyz") =>
  worker.fetch(new Request(`https://${host}${path}`, { headers, redirect: "manual" }), { ASSETS });

describe("worker", () => {
  it("serve cada página com o conteúdo dela", async () => {
    const res = await get("/p/34");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Prestador");
    expect(res.headers.get("Link")).toContain('rel="describedby"');
    expect(res.headers.get("Vary")).toBe("Accept");
  });
  it("responde 404 a prestadores que não existem", async () => {
    expect((await get("/p/999999")).status).toBe(404);
    expect((await get("/p/999999", { accept: "text/markdown" })).status).toBe(404);
  });
  it("serve Markdown a quem o pede, e HTML aos navegadores", async () => {
    const md = await get("/p/34", { accept: "text/markdown" });
    expect(md.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(await md.text()).toBe("# Prestador");
    expect(await (await get("/", { accept: "text/markdown" })).text()).toBe("# Início");
    const html = await get("/p/34", { accept: "text/html,application/xhtml+xml,*/*;q=0.8" });
    expect(await html.text()).toContain("<h1>");
    const low = await get("/p/34", { accept: "text/html, text/markdown;q=0.5" });
    expect(await low.text()).toContain("<h1>");
  });
  it("o endereço .md aponta para a página canónica", async () => {
    const res = await get("/p/34.md");
    expect(res.headers.get("Link")).toBe('<https://convencionados.xyz/p/34>; rel="canonical"');
  });
  it("não mexe nos outros ficheiros", async () => {
    const res = await get("/theme.js");
    expect(res.headers.get("Link")).toBeNull();
    expect(res.headers.get("Vary")).toBeNull();
  });
  it("redireciona www, http e a barra final", async () => {
    const www = await get("/p/34", {}, "www.convencionados.xyz");
    expect([www.status, www.headers.get("Location")]).toEqual([
      301,
      "https://convencionados.xyz/p/34",
    ]);
    expect((await get("/", { "cf-visitor": '{"scheme":"http"}' })).status).toBe(301);
    expect((await get("/p/34/")).headers.get("Location")).toBe("https://convencionados.xyz/p/34");
  });
});
