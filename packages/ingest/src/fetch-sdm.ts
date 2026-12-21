/**
 * Obtém o HTML do relatório SDM "Lista nacional de entidades que realizam exames".
 * 1. GET à página da ACSS para descobrir o src do iframe (tokens).
 * 2. GET ao relatório para obter __VIEWSTATE e cookie de sessão.
 * 3. POST com __EVENTTARGET=bt_load_relatorio para carregar os dados.
 */
import { USER_AGENT as UA } from "./user-agent.js";

const ACSS_PAGE = "https://www.acss.min-saude.pt/2025/03/25/rede-de-prestadores-convencionados/";

/** Envolve o fetch para que um erro de rede diga qual pedido falhou e porquê (o undici esconde a causa em `cause`). */
function labelled(fetchImpl: typeof fetch, label: string): typeof fetch {
  return (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    try {
      return await fetchImpl(input, init);
    } catch (e) {
      const cause = e instanceof Error && e.cause instanceof Error ? e.cause : null;
      const code = cause && "code" in cause ? ` ${String(cause.code)}` : "";
      const host = new URL(String(input instanceof Request ? input.url : input)).host;
      throw new Error(
        `${label} (${host}) falhou: ${e instanceof Error ? e.message : e}${cause ? ` ←${code} ${cause.message}` : ""}`,
        { cause: e },
      );
    }
  }) as typeof fetch;
}

function hidden(html: string, id: string): string {
  const m = new RegExp(`id="${id}"\\s+value="([^"]*)"`).exec(html);
  return m?.[1] ?? "";
}

export async function discoverReportUrl(fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await labelled(fetchImpl, "GET página ACSS")(ACSS_PAGE, {
    headers: { "User-Agent": UA },
  });
  if (!res.ok) throw new Error(`ACSS page HTTP ${res.status}`);
  const html = await res.text();
  const m = /src="(https:\/\/sdm\.min-saude\.pt\/sdm_report\.aspx[^"]+)"/.exec(html);
  if (!m?.[1]) throw new Error("iframe do SDM não encontrado na página da ACSS");
  return m[1].replace(/&amp;/g, "&");
}

export async function fetchSdmReport(
  fetchImpl: typeof fetch = fetch,
): Promise<{ html: string; url: string }> {
  const url = await discoverReportUrl(fetchImpl);
  const first = await labelled(fetchImpl, "GET relatório SDM")(url, {
    headers: { "User-Agent": UA },
  });
  if (!first.ok) throw new Error(`SDM GET HTTP ${first.status}`);
  const cookie = (first.headers.get("set-cookie") ?? "")
    .split(/,(?=\s*\w+=)/)
    .map((c) => c.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
  const shell = await first.text();

  const body = new URLSearchParams({
    __EVENTTARGET: "bt_load_relatorio",
    __EVENTARGUMENT: "",
    __VIEWSTATE: hidden(shell, "__VIEWSTATE"),
    __VIEWSTATEGENERATOR: hidden(shell, "__VIEWSTATEGENERATOR"),
    __EVENTVALIDATION: hidden(shell, "__EVENTVALIDATION"),
    hf_sdm_report_pode_mostrar_label_report: "1",
  });
  const second = await labelled(fetchImpl, "POST relatório SDM")(url, {
    method: "POST",
    headers: {
      "User-Agent": UA,
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: url,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body,
  });
  if (!second.ok) throw new Error(`SDM POST HTTP ${second.status}`);
  const html = await second.text();
  if (html.length < 1_000_000)
    throw new Error(`Resposta do SDM demasiado pequena (${html.length} bytes)`);
  return { html, url };
}
