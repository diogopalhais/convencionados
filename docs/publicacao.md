# Publicação

Alojamento em **Cloudflare Workers com assets estáticos** (`packages/web/wrangler.jsonc`): o `dist`
tem um ficheiro HTML por página e um `404.html` (`not_found_handling: 404-page`), com `public/_headers` (CSP, HSTS, cache imutável em `/assets`, 1 h em `/data`). Domínios: `convencionados.xyz` e `www.convencionados.xyz` como
custom domains do Worker (a zona tem de estar na conta Cloudflare). O Worker faz o 301 de www para
o apex (o `_redirects` dos Workers só aceita caminhos relativos, não hosts).

- `worker/index.ts` corre à frente dos assets (`run_worker_first`): 301 de http:// e www para o
  apex, barra final removida nas páginas, e `404.html` com estado 404 para o que não existe.
- Ficheiros para máquinas: `/.well-known/security.txt`, `/.well-known/api-catalog` (linkset para os
  JSON), `/llms.txt`, `/humans.txt`; JSON-LD `WebSite` com `SearchAction` no `index.html`.
  Auditoria de referência: https://specification.website/checklist/.
- Manual: `pnpm --filter @sns-conv/web run deploy` (faz build e `wrangler deploy`; na primeira vez
  `pnpm exec wrangler login`). `deploy:dry` valida sem publicar.
- Automático: `.github/workflows/deploy.yml` publica a cada push para `main` (inclui os merges dos
  PRs de snapshot). Segredos do repositório: `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit +
  Workers Routes: Edit na zona) e `CLOUDFLARE_ACCOUNT_ID`. `ci.yml` corre lint, testes e build em
  cada PR.
- SEO: `index.html` tem canonical, Open Graph e `og.png`; `robots.txt` aponta para `sitemap.xml`,
  gerado em `scripts/sync-data.mjs` com uma entrada por local (ignorado no git).
- Email `contacto@convencionados.xyz`: precisa do Cloudflare Email Routing ativo na zona.
- Cada página é um ficheiro: depois do `vite build`, `scripts/prerender.mjs` escreve em `dist` o HTML e
  o Markdown da página inicial, de `/qualidade`, de `/privacidade` e de cada prestador (~6000
  ficheiros; o limite do plano gratuito é 20 000). Um prestador que sai da lista passa a responder 404.
  O Worker trata dos redirects, de `Accept: text/markdown` e dos cabeçalhos `Link`;
  `test/worker.test.ts` cobre estes casos.
- O registo de pedidos do Worker está desligado, porque os endereços podem trazer o exame
  pesquisado. A página `/privacidade` diz isso: não o ligar sem mudar o texto.
- O MapLibre só é descarregado quando o mapa fica à vista (`LazyMap.tsx`).
- A CSP permite só: `self`, `tiles.openfreemap.org` e `json.geoapi.pt` (a Atkinson Hyperlegible é servida de
  `public/fonts`, licença OFL incluída). Qualquer
  novo serviço externo tem de ser acrescentado em `_headers`. O registo do service worker é um
  script externo (`injectRegister: "script-defer"`) por causa de `script-src 'self'`.
