// Depois do `vite build`: escreve em dist o HTML e o Markdown de cada página (~3000 prestadores).
// Um prestador que saiu da lista deixa de ter ficheiro, e o Worker responde 404.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

process.env.NODE_ENV = "production"; // React sem verificações de desenvolvimento
const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const json = (f) => JSON.parse(readFileSync(resolve(dist, "data", f), "utf8"));
const snapshot = json("latest.json");
const report = json("report-latest.json");
const reportMd = resolve(root, `../../data/report-${snapshot.version}.md`);

const vite = await createServer({
  root,
  configFile: false,
  plugins: [react()],
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true },
  cacheDir: resolve(root, "node_modules/.vite-prerender"),
});
let n = 0;
try {
  const { pages } = await vite.ssrLoadModule("/src/prerender.tsx");
  const template = readFileSync(resolve(dist, "index.html"), "utf8");
  mkdirSync(resolve(dist, "p"), { recursive: true });
  const md = existsSync(reportMd)
    ? readFileSync(reportMd, "utf8")
    : `# Qualidade dos dados\n\nhttps://convencionados.xyz/data/report-latest.json\n`;
  for (const p of pages(template, snapshot, report, md)) {
    if (!/<h1[\s>]/.test(p.html)) throw new Error(`prerender: ${p.file} saiu sem conteúdo`);
    writeFileSync(resolve(dist, `${p.file}.html`), p.html);
    writeFileSync(resolve(dist, `${p.file}.md`), p.md);
    n++;
  }
} finally {
  await vite.close();
}
// o exemplo do llms.txt aponta sempre para um prestador que existe
const llms = resolve(dist, "llms.txt");
writeFileSync(
  llms,
  readFileSync(llms, "utf8").replace(/\/p\/\d+/g, `/p/${snapshot.locations[0].id}`),
);
console.log(`prerender: ${n} páginas em HTML e Markdown`);
