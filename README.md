<p><a href="https://convencionados.xyz"><img alt="Convencionados. Encontre onde fazer os exames do SNS." src="packages/web/public/og.png"></a></p>

# Convencionados

<a href="https://github.com/diogopalhais/convencionados/actions/workflows/ci.yml"><img alt="Estado do CI" src="https://shieldcn.dev/github/ci/diogopalhais/convencionados.svg?workflow=ci.yml&branch=main&variant=secondary&mode=dark"></a> <a href="https://github.com/diogopalhais/convencionados/actions/workflows/deploy.yml"><img alt="Estado da publicação" src="https://shieldcn.dev/github/ci/diogopalhais/convencionados.svg?workflow=deploy.yml&branch=main&label=deploy&variant=secondary&mode=dark"></a> <a href="LICENSE"><img alt="Licença" src="https://shieldcn.dev/github/license/diogopalhais/convencionados.svg?variant=secondary&mode=dark"></a> <a href="https://github.com/diogopalhais/convencionados/commits/main"><img alt="Último commit" src="https://shieldcn.dev/github/last-commit/diogopalhais/convencionados.svg?variant=secondary&mode=dark"></a>

Aplicação web para saber onde fazer os exames de uma requisição do SNS (P1). Pesquise o exame ou o
código, veja os prestadores com convenção mais perto de si e ligue para marcar.

**Usar: [convencionados.xyz](https://convencionados.xyz)**. É grátis, não tem conta e, depois da primeira visita, a pesquisa funciona sem rede.

Projeto independente. Não é um serviço oficial do SNS, da ACSS, da SPMS ou do Ministério da Saúde.
Confirme sempre junto do prestador.

<img alt="Resultados de ecografia perto de Coimbra: a lista à esquerda, com o local mais perto em destaque, e o mapa à direita." src="docs/resultados.png">

## Correr localmente

Precisa de [Node.js](https://nodejs.org) 24 e [pnpm](https://pnpm.io) 10.

```bash
git clone https://github.com/diogopalhais/convencionados.git
cd convencionados
pnpm install
pnpm run web
```

Abra <http://localhost:5199>. Os dados já vêm no repositório.

## Usar os dados

A lista completa é um ficheiro JSON, e cada página tem uma versão em Markdown:

```bash
curl https://convencionados.xyz/data/latest.json
curl https://convencionados.xyz/p/34.md
```

Os endereços estão descritos em [llms.txt](https://convencionados.xyz/llms.txt). As fontes são a
ACSS/SPMS, o Portal da Transparência do SNS e a ERS.

## Desenvolver

```bash
pnpm test    # extrator, sinais, pesquisa e Worker
pnpm lint    # Biome
pnpm build   # tipos e site completo em packages/web/dist
```

- `packages/ingest`: obtém os dados oficiais, normaliza-os e verifica a qualidade
- `packages/schema`: tipos e validação dos dados, partilhados
- `packages/web`: a aplicação (React, MapLibre, MiniSearch) e o Worker da Cloudflare
- `data`: os dados publicados e os relatórios de qualidade

O repositório usa `sns-conv` como nome interno dos pacotes.

## Mais

- [Dados](docs/dados.md): fontes, atualização, sinais e privacidade
- [Interface](docs/interface.md): princípios de design e acessibilidade
- [Publicação](docs/publicacao.md): Cloudflare, cabeçalhos e deploy automático
- [Qualidade dos dados](https://convencionados.xyz/qualidade): cobertura e anomalias da lista atual
- Erros e sugestões: [issues](https://github.com/diogopalhais/convencionados/issues)

## Licença

O código tem a [licença MIT](LICENSE): pode reutilizá-lo e alterá-lo, desde que mantenha o aviso de
autoria. A licença não abrange:

- os dados em `data/` e em `packages/ingest/fixtures/`, que pertencem às entidades oficiais que os publicam
- o tipo de letra Atkinson Hyperlegible, com a [sua própria licença](packages/web/public/fonts/LICENSE-AtkinsonHyperlegible.txt)
