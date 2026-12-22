import type { Coords, Location, McdtCode, Signal } from "@sns-conv/schema";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { NOT_OFFICIAL } from "../brand";
import { DotMap } from "../components/DotMap";
import { ChevronIcon, CloseIcon, CrosshairIcon, PinIcon, SearchIcon } from "../components/icons";
import { useStage } from "../components/stage";
import { loaded, loadMcdt, loadSnapshot, useAsync } from "../data";
import { formatDate, formatEuro, formatInt, formatKm, formatPhone } from "../format";
import {
  geocodePostalCode,
  getPosition,
  isPostalCode,
  POSTAL_CODE_HELP,
  PostalIndex,
} from "../geo";
import { findMcdtCode, type Hit, Index, stripAccents } from "../search";
import { early, readSummary } from "../static-page";
import { useDocumentTitle } from "../theme";

const DEBOUNCE_MS = 320;
const RECENTS_KEY = "sns-conv-recents";
const MAX_SUGGEST = 6;
const PAGE = 40;
const EXAMPLES = ["ecografia tiróide", "TAC", "análises clínicas", "holter", "748.0"];
const NO_LOCATIONS: Location[] = [];
type Sort = "relevance" | "distance" | "name";

/** Localização de cada entrada do histórico, só em memória: ao voltar da ficha, a lista é a mesma. */
const places = new Map<string, Pick<FinderState, "origin" | "originLabel">>();

/** O que passa para a ficha e volta de lá. A localização nunca vai no endereço. */
export interface FinderState {
  origin?: Coords | null;
  originLabel?: string | null;
  /** pesquisa de onde a pessoa veio, com o "?" */
  from?: string;
}

/** Na lista só entra o que distingue um local: um aviso, ou então um ponto a favor. */
function cardNote(signals: Signal[]): Signal | undefined {
  return (
    signals.find((s) => s.tone === "warning") ??
    signals.find((s) => s.code === "few-complaints" || s.code === "praised")
  );
}

/** Falha a carregar a lista: mensagem em linguagem simples e um botão para tentar de novo. */
export function LoadError({ detail }: { detail: string }) {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return (
    <div className="error-box" role="alert">
      <b>Não foi possível carregar a lista de prestadores</b>
      <p>
        {offline
          ? "Parece que está sem ligação à internet. Quando voltar a ter rede, tente de novo."
          : "Pode ser uma falha temporária. Tente de novo dentro de instantes."}
      </p>
      <button type="button" className="btn primary" onClick={() => window.location.reload()}>
        Tentar de novo
      </button>
      <p className="hint">Detalhe técnico: {detail}</p>
    </div>
  );
}

export function Home() {
  const snap = useAsync(() => loadSnapshot(), [], loaded.snapshot);
  const mcdt = useAsync(() => loadMcdt(), []);
  const loadError = snap.error ?? mcdt.error ?? null;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const setScene = useStage();
  const location = useLocation();
  const back = (location.state as FinderState | null) ?? places.get(location.key);

  // estado da pesquisa vive no URL (partilhável); o input tem um rascunho com debounce
  const q = params.get("q") ?? "";
  const areaCodes = useMemo(
    () => new Set((params.get("area") ?? "").split(",").filter(Boolean)),
    [params],
  );
  const sortParam = (params.get("sort") as Sort | null) ?? null;
  const radiusKm = Number(params.get("raio") ?? 0) || 0;

  const [draft, setDraft] = useState(q || early.q);
  const postal = useMemo(
    () => (snap.data ? new PostalIndex(snap.data.locations) : undefined),
    [snap.data],
  );
  const [pending, setPending] = useState(false);
  const [origin, setOrigin] = useState<Coords | null>(back?.origin ?? null);
  const [originLabel, setOriginLabel] = useState<string | null>(back?.originLabel ?? null);
  const [cp, setCp] = useState(early.cp);
  useEffect(() => {
    places.set(location.key, { origin, originLabel });
  }, [location.key, origin, originLabel]);
  // o logótipo leva à página inicial: sai também a localização, que não está no endereço
  useEffect(() => {
    if (location.search || (location.state as FinderState | null)?.origin !== null) return;
    setOrigin(null);
    setOriginLabel(null);
    setCp("");
  }, [location]);
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  /** erro do campo do código postal (o outro caso é o GPS, que não é culpa do campo) */
  const [cpInvalid, setCpInvalid] = useState(false);
  const showGeoError = (msg: string | null, field = false) => {
    setGeoError(msg);
    setCpInvalid(msg !== null && field);
  };
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeOption, setActiveOption] = useState(-1);
  const [areasOpen, setAreasOpen] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  /** área sob o ponteiro ou o foco: acende os pontos dela no mapa da página inicial */
  const [previewArea, setPreviewArea] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [recents, setRecents] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENTS_KEY) ?? "[]") as string[];
    } catch {
      return [];
    }
  });

  const update = useCallback(
    (patch: Record<string, string | null>) => {
      // do endereço atual e não de `params`: o GPS responde tarde e apagava o que se escreveu entretanto
      const next = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      setParams(next, { replace: true });
    },
    [setParams],
  );

  // debounce: o URL (e a lista) só mudam quando o utilizador para de escrever
  useEffect(() => {
    if (draft === q) {
      setPending(false);
      return;
    }
    setPending(true);
    const t = window.setTimeout(() => {
      update({ q: draft.trim() || null });
      setPending(false);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [draft, q, update]);

  // sincroniza o rascunho quando o q muda por fora (exemplos, navegação)
  const syncedQ = useRef(q);
  useEffect(() => {
    if (syncedQ.current === q) return; // no arranque, o rascunho pode já ter texto (early.q)
    syncedQ.current = q;
    setDraft(q);
  }, [q]);

  // paginação reinicia quando a pesquisa muda (sem efeito: o estado guarda a chave da pesquisa)
  const searchKey = `${q}|${[...areaCodes].join(",")}|${origin?.lat ?? ""}|${radiusKm}|${sortParam ?? ""}`;
  const [pageState, setPageState] = useState({ key: searchKey, visible: PAGE });
  const visible = pageState.key === searchKey ? pageState.visible : PAGE;
  const showMore = () => setPageState({ key: searchKey, visible: visible + PAGE });

  useEffect(() => {
    const p = params.get("cp");
    // espera pelo índice local para não bater na API externa a cada carregamento
    if (p && !origin && postal) {
      setCp(p);
      geocodePostalCode(p, postal)
        .then((r) => {
          setOrigin(r.coords);
          setOriginLabel(r.label);
        })
        .catch(() => {
          /* código postal inválido no URL: ignorar */
        });
    }
  }, [params, origin, postal]);

  const index = useMemo(() => (snap.data ? new Index(snap.data) : null), [snap.data]);
  const code: McdtCode | null = useMemo(
    () => (mcdt.data ? findMcdtCode(q, mcdt.data) : null),
    [q, mcdt.data],
  );

  // só há resultados depois de uma intenção explícita: texto, área ou localização
  const active = q.trim().length >= 2 || areaCodes.size > 0 || origin !== null;
  const sort: Sort = sortParam ?? (origin ? "distance" : "relevance");

  const hits: Hit[] = useMemo(() => {
    if (!index || !active) return [];
    let list: Hit[];
    if (code) {
      const byCode = index.search({
        query: "",
        areaCodes: new Set([code.areaCode]),
        origin,
        convCode: code.convCode,
        limit: 3000,
      });
      list =
        byCode.length > 0
          ? byCode
          : index.search({ query: "", areaCodes: new Set([code.areaCode]), origin, limit: 3000 });
    } else {
      list = index.search({ query: q, areaCodes, origin, limit: 3000 });
    }
    if (origin && radiusKm > 0)
      list = list.filter((h) => h.distanceKm != null && h.distanceKm <= radiusKm);
    if (sort === "name")
      list = [...list].sort((a, b) => a.loc.name.localeCompare(b.loc.name, "pt"));
    else if (sort === "distance")
      list = [...list].sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
    else if (origin)
      list = [...list].sort(
        (a, b) => b.score - a.score || (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9),
      );
    return list;
  }, [index, active, code, q, areaCodes, origin, radiusKm, sort]);

  // antes de chegar a lista, as áreas vêm do resumo embutido no HTML
  const [summary] = useState(readSummary);
  const areaCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!snap.data) {
      for (const a of summary?.areas ?? []) m.set(a.area.code, a.count);
      return m;
    }
    for (const l of snap.data.locations)
      for (const a of new Set(l.conventions.map((c) => c.area.code))) m.set(a, (m.get(a) ?? 0) + 1);
    return m;
  }, [snap.data, summary]);
  const sortedAreas = useMemo(
    () =>
      (snap.data?.areas ?? summary?.areas.map((a) => a.area) ?? [])
        .slice()
        .sort((a, b) => (areaCounts.get(b.code) ?? 0) - (areaCounts.get(a.code) ?? 0)),
    [snap.data, summary, areaCounts],
  );

  const areaLabel =
    areaCodes.size === 0
      ? "Todas as áreas"
      : areaCodes.size === 1
        ? (sortedAreas.find((a) => areaCodes.has(a.code))?.name ?? "1 área")
        : `${areaCodes.size} áreas`;

  const toggleArea = (c: string) => {
    setPreviewArea(null);
    const s = new Set(areaCodes);
    if (s.has(c)) s.delete(c);
    else s.add(c);
    update({ area: [...s].join(",") || null });
  };
  const locateByGps = async () => {
    setGeoBusy(true);
    showGeoError(null);
    try {
      const pos = await getPosition();
      setOrigin(pos);
      setOriginLabel("a minha localização");
      update({ cp: null });
    } catch (e) {
      showGeoError(e instanceof Error ? e.message : "Não foi possível obter a localização");
    } finally {
      setGeoBusy(false);
    }
  };
  const locateByPostalCode = async () => {
    if (!cp.trim()) return;
    setGeoBusy(true);
    showGeoError(null);
    try {
      const r = await geocodePostalCode(cp, postal);
      setOrigin(r.coords);
      setOriginLabel(r.label);
      update({ cp: cp.trim() });
    } catch (e) {
      showGeoError(
        e instanceof Error ? e.message : "Não foi possível localizar o código postal",
        true,
      );
    } finally {
      setGeoBusy(false);
    }
  };
  const clearOrigin = () => {
    setOrigin(null);
    setOriginLabel(null);
    update({ cp: null, raio: null, sort: null });
  };
  /** Botão "Pesquisar": aplica o texto já (sem esperar o debounce) e resolve o código postal se houver. */
  const submit = async () => {
    if (geoBusy) return;
    setSuggestOpen(false);
    update({ q: draft.trim() || null });
    if (!origin && cp.trim()) await locateByPostalCode();
  };
  const clearAll = () => {
    setDraft("");
    update({ q: null, area: null, sort: null, raio: null });
    inputRef.current?.focus();
  };

  const providerQuery = (() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    const str = p.toString();
    return str ? `?${str}` : "";
  })();
  const search = params.toString();
  const state = useMemo<FinderState>(
    () => ({ origin, originLabel, from: search ? `?${search}` : "" }),
    [origin, originLabel, search],
  );
  const onSelect = useCallback(
    (id: number) => navigate(`/p/${id}${providerQuery}`, { state }),
    [navigate, providerQuery, state],
  );
  const onHover = useCallback((id: number | null) => setHover(id), []);
  const mapLocations = useMemo(() => hits.map((h) => h.loc), [hits]);
  const showMap = active && !loadError;
  useLayoutEffect(() => {
    setScene(() =>
      showMap
        ? { locations: mapLocations, origin, focus: null, highlightId: null, onSelect, onHover }
        : null,
    );
  }, [setScene, showMap, mapLocations, origin, onSelect, onHover]);
  useEffect(() => {
    setScene((s) => (s ? { ...s, highlightId: hover } : s));
  }, [setScene, hover]);
  const total = snap.data?.counts.locations ?? summary?.total ?? 0;
  const version = snap.data?.version ?? summary?.version;
  const preview = previewArea ? sortedAreas.find((a) => a.code === previewArea) : undefined;
  useDocumentTitle(
    active ? (q.trim() ? `${q.trim()}, resultados` : "Resultados") : "Onde fazer os exames do SNS",
  );

  // recentes: guardar pesquisas com resultados
  useEffect(() => {
    const term = q.trim();
    if (!term || hits.length === 0) return;
    setRecents((r) => {
      const next = [term, ...r.filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 5);
      try {
        localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      } catch {
        /* sem armazenamento */
      }
      return next;
    });
  }, [q, hits.length]);

  // sugestões enquanto escreve: áreas, exames da tabela MCDT e famílias de exame
  const suggestions = useMemo(() => {
    const term = stripAccents(draft.trim()).toLowerCase();
    if (!suggestOpen || term.length < 2 || !snap.data) return [];
    const out: { text: string; kind: string }[] = [];
    const seen = new Set<string>();
    const push = (text: string, kind: string) => {
      const k = text.toLowerCase();
      if (k === draft.trim().toLowerCase() || seen.has(k) || out.length >= MAX_SUGGEST) return;
      seen.add(k);
      out.push({ text, kind });
    };
    for (const a of snap.data.areas)
      if (stripAccents(a.name).toLowerCase().includes(term)) push(a.name, "área");
    for (const c of mcdt.data?.codes ?? []) {
      const d = stripAccents(c.description).toLowerCase();
      if (d.startsWith(term)) push(c.description, "exame");
    }
    for (const c of mcdt.data?.codes ?? []) {
      const d = stripAccents(c.description).toLowerCase();
      if (!d.startsWith(term) && d.includes(term)) push(c.description, "exame");
    }
    return out;
  }, [suggestOpen, draft, snap.data, mcdt.data]);
  const chooseSuggestion = (text: string) => {
    setSuggestOpen(false);
    setActiveOption(-1);
    setDraft(text);
    update({ q: text });
  };
  const onQueryKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = suggestions.length;
    if (e.key === "Escape") {
      // fecha primeiro a camada de cima; só depois limpa
      e.preventDefault();
      if (n > 0) setSuggestOpen(false);
      else clearAll();
    } else if (n > 0 && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveOption((i) => (i < 0 && step < 0 ? n - 1 : (i + step + n) % n));
    } else if (e.key === "Enter" && suggestions[activeOption]) {
      e.preventDefault();
      chooseSuggestion(suggestions[activeOption].text);
    }
  };

  return (
    <>
      <div className="pane">
        <section className={`hero${active ? " compact" : ""}`} aria-label="Pesquisa">
          <h1 className="display">Encontre onde fazer os exames do SNS</h1>

          <div className="search-area">
            <form
              className="searchbar"
              action="/"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <div className="field query">
                <SearchIcon />
                <div className="field-body">
                  <label htmlFor="q">Exame, código do P1 ou prestador</label>
                  <input
                    ref={inputRef}
                    id="q"
                    name="q"
                    type="search"
                    placeholder="ecografia tiróide"
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      setSuggestOpen(true);
                      setActiveOption(-1);
                    }}
                    onKeyDown={onQueryKeyDown}
                    onBlur={() => setSuggestOpen(false)}
                    autoComplete="off"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={suggestions.length > 0}
                    aria-controls="sugestoes"
                    aria-activedescendant={
                      suggestions[activeOption] ? `sugestao-${activeOption}` : undefined
                    }
                  />
                </div>
                {pending && <span className="searching" aria-hidden="true" />}
                {draft && !pending && (
                  <button
                    type="button"
                    className="clear"
                    onClick={clearAll}
                    aria-label="Limpar exame"
                  >
                    <CloseIcon />
                  </button>
                )}
              </div>

              <div className="field location">
                <PinIcon />
                {origin ? (
                  <>
                    <div className="field-body">
                      <span className="field-label">Perto de</span>
                      <span className="loc-value" title={originLabel ?? undefined}>
                        {originLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="clear"
                      onClick={clearOrigin}
                      aria-label="Remover localização"
                    >
                      <CloseIcon />
                    </button>
                  </>
                ) : (
                  <div className="field-body">
                    <label htmlFor="cp">Código postal</label>
                    <input
                      id="cp"
                      name="cp"
                      inputMode="numeric"
                      placeholder="1000-001"
                      value={cp}
                      onChange={(e) => {
                        setCp(e.target.value);
                        if (
                          geoError &&
                          (!cpInvalid || isPostalCode(e.target.value) || !e.target.value)
                        )
                          showGeoError(null);
                      }}
                      onBlur={() => {
                        if (cp.trim() && !isPostalCode(cp)) showGeoError(POSTAL_CODE_HELP, true);
                      }}
                      autoComplete="postal-code"
                      aria-invalid={cpInvalid || undefined}
                      aria-describedby={geoError ? "erro-local" : undefined}
                    />
                  </div>
                )}
                <button
                  type="button"
                  className={`locate${geoBusy ? " busy" : ""}`}
                  onClick={locateByGps}
                  disabled={geoBusy}
                  aria-label="Usar a minha localização"
                  title="Usar a minha localização"
                >
                  <CrosshairIcon />
                </button>
              </div>

              <button type="submit" className="btn primary" disabled={geoBusy}>
                <SearchIcon />
                <span>Pesquisar</span>
              </button>
            </form>
            {geoError && (
              <p className="geo-error" id="erro-local" role="alert">
                {geoError}
              </p>
            )}
            <div
              className="suggest"
              id="sugestoes"
              role="listbox"
              aria-label="Sugestões"
              hidden={suggestions.length === 0}
            >
              {suggestions.map((sg, i) => (
                <button
                  type="button"
                  key={`${sg.kind}:${sg.text}`}
                  id={`sugestao-${i}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === activeOption}
                  // mantém o foco no campo, para o clique chegar antes do blur
                  onPointerDown={(e) => e.preventDefault()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => chooseSuggestion(sg.text)}
                >
                  {sg.text}
                  <span className="kind">{sg.kind}</span>
                </button>
              ))}
            </div>
          </div>

          {!active && recents.length > 0 && (
            <div className="recents">
              <span>Recentes:</span>
              {recents.map((r) => (
                <button type="button" key={r} onClick={() => update({ q: r })}>
                  {r}
                </button>
              ))}
            </div>
          )}
          {!active && (
            <div className="examples">
              <span>Por exemplo:</span>
              {EXAMPLES.map((ex) => (
                <button type="button" key={ex} onClick={() => update({ q: ex })}>
                  {ex}
                </button>
              ))}
            </div>
          )}
          {!active && (
            <p className="hero-note">
              Escreva o exame como está na requisição (P1). Mostramos os locais com convenção, os
              mais próximos primeiro. {NOT_OFFICIAL}
            </p>
          )}
        </section>

        {!loadError && !active && (
          <>
            <section className="intro" aria-labelledby="areas-titulo">
              <h2 className="title-2" id="areas-titulo">
                Por área
              </h2>
              <div className="areas-grid">
                {sortedAreas.map((a) => (
                  <button
                    type="button"
                    key={a.code}
                    className="area-row"
                    onClick={() => toggleArea(a.code)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setPreviewArea(a.code)}
                    onPointerLeave={() => setPreviewArea(null)}
                    onFocus={() => setPreviewArea(a.code)}
                    onBlur={() => setPreviewArea(null)}
                  >
                    <b>{a.name}</b>
                    <span>{formatInt(areaCounts.get(a.code) ?? 0)}</span>
                  </button>
                ))}
                {sortedAreas.length === 0 &&
                  Array.from({ length: 14 }, (_, i) => i).map((i) => (
                    <div key={i} className="area-row" aria-hidden="true">
                      <span className="skeleton" />
                    </div>
                  ))}
              </div>
            </section>
          </>
        )}

        {loadError && (
          <section className="results" aria-label="Erro">
            <LoadError detail={loadError} />
          </section>
        )}

        {!loadError && active && (
          <section className="results" aria-label="Resultados">
            {code && (
              <div className="code-hit">
                <span className="mono">{code.convCode}</span>
                <b>{code.description}</b>
                <span className="hint">
                  área {code.areaCode}
                  {code.group ? `, ${code.group}` : ""}
                </span>
                {code.price != null && (
                  <span className="price">preço conv. {formatEuro(code.price)}</span>
                )}
              </div>
            )}

            <h2 className="count" aria-live="polite" aria-atomic="true">
              {!index
                ? "A carregar…"
                : `${formatInt(hits.length)} ${hits.length === 1 ? "local" : "locais"}`}
              {index && radiusKm > 0 && ` até ${radiusKm} km`}
              {index && q.trim().length >= 2 && <small> para “{q}”</small>}
            </h2>
            <div className="toolbar">
              <button
                type="button"
                className={`btn small area-toggle${areaCodes.size > 0 ? " on" : ""}`}
                aria-expanded={areasOpen}
                aria-controls="filtro-areas"
                onClick={() => setAreasOpen((o) => !o)}
              >
                {areaLabel} <ChevronIcon />
              </button>
              <label className="control">
                <span className="sr-only">Ordenar</span>
                <select
                  id="sort"
                  value={sort}
                  onChange={(e) =>
                    update({
                      sort:
                        e.target.value === (origin ? "distance" : "relevance")
                          ? null
                          : e.target.value,
                    })
                  }
                >
                  <option value="relevance">Por relevância</option>
                  <option value="distance" disabled={!origin}>
                    Por distância
                  </option>
                  <option value="name">Por nome</option>
                </select>
              </label>
              {origin && (
                <label className="control">
                  <span className="sr-only">Raio</span>
                  <select
                    id="raio"
                    value={radiusKm}
                    onChange={(e) =>
                      update({ raio: e.target.value === "0" ? null : e.target.value })
                    }
                  >
                    <option value={0}>Qualquer distância</option>
                    <option value={5}>Até 5&nbsp;km</option>
                    <option value={10}>Até 10&nbsp;km</option>
                    <option value={25}>Até 25&nbsp;km</option>
                    <option value={50}>Até 50&nbsp;km</option>
                  </select>
                </label>
              )}
            </div>
            <div id="filtro-areas" className="area-filter" hidden={!areasOpen}>
              <fieldset className="chips">
                <legend className="sr-only">Filtrar por área</legend>
                {sortedAreas.map((a) => (
                  <button
                    type="button"
                    key={a.code}
                    className={`chip${areaCodes.has(a.code) ? " on" : ""}`}
                    onClick={() => toggleArea(a.code)}
                    aria-pressed={areaCodes.has(a.code)}
                  >
                    {a.name}
                    <span className="n">{formatInt(areaCounts.get(a.code) ?? 0)}</span>
                  </button>
                ))}
              </fieldset>
            </div>

            <div className="list">
              {!index && [1, 2, 3, 4].map((i) => <div key={i} className="skeleton" />)}
              {index && hits.length === 0 && (
                <div className="empty">
                  <b>Sem prestadores para esta pesquisa</b>
                  <span>
                    Experimente um termo mais geral (por exemplo “ecografia” em vez do órgão),
                    remova filtros de área
                    {radiusKm > 0 ? " ou alargue o raio" : ""}.
                  </span>
                  <button type="button" className="btn small" onClick={clearAll}>
                    Limpar pesquisa
                  </button>
                </div>
              )}
              {hits.slice(0, visible).map((h, i) => {
                const { address, phones, signals, conventions } = h.loc;
                const nearest = i === 0 && sort === "distance" && h.distanceKm != null;
                const note = cardNote(signals);
                const byCode =
                  code !== null &&
                  conventions.some((c) =>
                    c.valencias.some((v) => v.convCodes.includes(code.convCode)),
                  );
                const does = h.matchedValencias.length
                  ? h.matchedValencias.join("; ")
                  : byCode
                    ? code.description
                    : null;
                // encontrado por um termo próximo, sem o exame escrito na lista nem no nome do local
                const name = stripAccents(h.loc.name).toLowerCase();
                const unsure =
                  !does &&
                  q.trim().length >= 2 &&
                  !stripAccents(q)
                    .toLowerCase()
                    .split(/\s+/)
                    .some((w) => w.length > 2 && name.includes(w));
                return (
                  <article
                    key={h.loc.id}
                    className={`card${nearest ? " nearest" : ""}${hover === h.loc.id ? " hover" : ""}`}
                    onMouseEnter={() => setHover(h.loc.id)}
                    onMouseLeave={() => setHover(null)}
                  >
                    <span className="rank" aria-hidden="true">
                      {i + 1}
                    </span>
                    {nearest && (
                      <p className="kicker">O mais perto{unsure && ", confirme se faz o exame"}</p>
                    )}
                    {h.distanceKm != null ? (
                      <p className="dist">{formatKm(h.distanceKm)}</p>
                    ) : (
                      origin && <p className="dist none">sem localização</p>
                    )}
                    <div className="card-body">
                      <h3>
                        <Link to={`/p/${h.loc.id}${providerQuery}`} state={state}>
                          {h.loc.name}
                        </Link>
                      </h3>
                      <p className="addr">
                        {address.street}
                        {address.postalCode && (
                          <>
                            , <span className="nowrap">{address.postalCode}</span>
                          </>
                        )}{" "}
                        {address.locality ?? ""}
                        {address.municipalityName && address.municipalityName !== address.locality
                          ? `, ${address.municipalityName}`
                          : ""}
                        {h.loc.coordsSource === "approx" && " (localização aproximada)"}
                      </p>
                      {does ? (
                        <p className="does">Faz: {does}</p>
                      ) : (
                        <p className="does">
                          {[
                            ...new Map(conventions.map((c) => [c.area.code, c.area.name])).values(),
                          ].join(", ")}
                        </p>
                      )}
                      {note && <p className={`fact ${note.tone}`}>{note.label}</p>}
                    </div>
                    {phones[0] && (
                      <a className="tel" href={`tel:+351${phones[0]}`}>
                        {formatPhone(phones[0])}
                        {nearest && <span>Ligar</span>}
                      </a>
                    )}
                  </article>
                );
              })}
              {hits.length > visible && (
                <div className="more">
                  <button type="button" className="btn" onClick={showMore}>
                    Mostrar mais {Math.min(PAGE, hits.length - visible)} de{" "}
                    {formatInt(hits.length - visible)}
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {!loadError && !active && (
        <figure className="coverage">
          <DotMap locations={snap.data?.locations ?? NO_LOCATIONS} area={previewArea} />
          <figcaption>
            <b>
              {version
                ? `${formatInt(previewArea ? (areaCounts.get(previewArea) ?? 0) : total)} locais`
                : "A carregar…"}
            </b>{" "}
            {preview ? preview.name : version && `na lista de ${formatDate(version)}`}
          </figcaption>
        </figure>
      )}
    </>
  );
}
