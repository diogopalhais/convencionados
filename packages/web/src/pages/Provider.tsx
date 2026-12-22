import { complaintPeriod, isPseudonymNif, type Location, type Signal } from "@sns-conv/schema";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { PageSkeleton } from "../components/PageSkeleton";
import { useStage } from "../components/stage";
import { Toast, useToast } from "../components/Toast";
import { loaded, loadSnapshot, useAsync } from "../data";
import { formatInt as fmtInt, formatPhone as fmtPhone, formatKm, joinNumbers } from "../format";
import { haversineKm } from "../geo";
import { stripAccents } from "../search";
import { useDocumentTitle } from "../theme";
import { type FinderState, LoadError } from "./Home";

const NATURE: Record<string, string> = {
  PCLAB: "Laboratório de análises",
  PRIV: "Entidade privada",
  "HOSP-PRIV": "Hospital privado",
  "HOSP-IPSS": "Hospital do setor social",
  MISERIC: "Misericórdia",
  IPSS: "IPSS",
  ASSOCIA: "Associação",
  MUTUAL: "Mutualidade",
  FUNDA: "Fundação",
  "PUB-NE": "Entidade pública",
};

const fmtMonth = (ym: string) => `${ym.slice(5, 7)}/${ym.slice(0, 4)}`;
const EXAMS_COLLAPSED = 8;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Permite quebra de linha só depois do @ em emails longos. */
const breakEmail = (e: string) => {
  const i = e.indexOf("@");
  if (i < 0) return e;
  return (
    <>
      {e.slice(0, i + 1)}
      <wbr />
      {e.slice(i + 1)}
    </>
  );
};

type Tone = "positive" | "warning" | "neutral";

/** Valências que correspondem à pesquisa que trouxe o utente até aqui. */
function matchedTexts(loc: Location, q: string): Set<string> {
  const terms = stripAccents(q)
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);
  const out = new Set<string>();
  if (terms.length === 0) return out;
  for (const c of loc.conventions)
    for (const v of c.valencias) {
      const t = stripAccents(v.text).toLowerCase();
      if (terms.some((term) => t.includes(term)) || v.convCodes.includes(q.trim())) out.add(v.text);
    }
  return out;
}

export function Provider() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  // a origem vem no estado da navegação, nunca no endereço: não vai em ligações partilhadas nem ao servidor
  const from = useLocation().state as FinderState | null;
  const origin = from?.origin ?? null;
  const navigate = useNavigate();
  const setScene = useStage();
  const snap = useAsync(() => loadSnapshot(), [], loaded.snapshot);
  const { toast, flash, dismiss } = useToast();
  const [showAllExams, setShowAllExams] = useState<Record<string, boolean>>({});
  const loc = useMemo(() => snap.data?.locations.find((l) => l.id === Number(id)), [snap.data, id]);
  useDocumentTitle(loc?.name ?? "Prestador");
  const onSelect = useCallback(
    (next: number) =>
      navigate(`/p/${next}${q ? `?q=${encodeURIComponent(q)}` : ""}`, {
        state: from,
        replace: from !== null,
      }),
    [navigate, q, from],
  );
  // quem vem dos resultados continua a vê-los no mapa, à volta deste local
  useLayoutEffect(() => {
    if (!loc) return;
    setScene((s) => ({
      locations: s?.locations.some((l) => l.id === loc.id) ? s.locations : [loc],
      origin,
      focus: loc,
      highlightId: null,
      onSelect,
    }));
  }, [setScene, loc, origin, onSelect]);
  const entities = useMemo(
    () => new Map(snap.data?.entities.map((e) => [e.nif, e]) ?? []),
    [snap.data],
  );

  if (snap.error)
    return (
      <div className="pane">
        <LoadError detail={snap.error} />
      </div>
    );
  if (!snap.data) return <PageSkeleton split />;
  if (!loc)
    return (
      <div className="pane">
        <div className="empty">
          <h1 className="title-2">Prestador não encontrado</h1>
          <span>Pode ter saído da lista. Pesquise de novo pelo nome ou pelo exame.</span>
          <Link to="/" className="btn small">
            Voltar à pesquisa
          </Link>
        </div>
      </div>
    );

  const owner = entities.get(loc.nif);
  const tr = snap.data.source.transparencia;
  const ers = snap.data.source.ersRec;
  const sig = (code: Signal["code"]) => loc.signals.find((s) => s.code === code);
  const matched = matchedTexts(loc, q);
  const fullAddress =
    `${loc.address.street}, ${loc.address.postalCode ?? ""} ${loc.address.locality ?? ""}`.trim();
  // abre o local no Google Maps (ficha do sítio, com avaliações), não o modo de direções
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${loc.name}, ${fullAddress}`,
  )}`;
  const areas = [...new Map(loc.conventions.map((c) => [c.area.code, c.area])).values()];
  const lastMonth = loc.conventions.reduce(
    (m, c) => (c.activity && c.activity.lastMonth > m ? c.activity.lastMonth : m),
    "",
  );

  // requisições pelo SNS da entidade (12 meses), cada par NIF × área contado uma vez
  const entityRequests = (() => {
    const seen = new Set<string>();
    let total = 0;
    for (const l of snap.data.locations)
      for (const c of l.conventions) {
        if (c.entityNif !== loc.nif || !c.activity || seen.has(c.area.code)) continue;
        seen.add(c.area.code);
        total += c.activity.requests;
      }
    return total;
  })();

  // ---- O que se sabe do local: cada facto aparece uma só vez ----
  interface Highlight {
    key: string;
    label: string;
    value: string;
    caption: string;
    tone: Tone;
  }
  const hl: Highlight[] = [];
  const stale = sig("stale");
  if (tr)
    hl.push(
      sig("active")
        ? {
            key: "sns",
            label: "Aceita o SNS",
            value: "Sim",
            caption: `exames pelo SNS em ${fmtMonth(lastMonth)}`,
            tone: "positive",
          }
        : stale
          ? {
              key: "sns",
              label: "Aceita o SNS",
              value: "Confirme",
              caption: lastMonth
                ? `sem exames pelo SNS desde ${fmtMonth(lastMonth)}`
                : "sem exames pelo SNS há mais de um ano",
              tone: "warning",
            }
          : {
              key: "sns",
              label: "Aceita o SNS",
              value: "Sem dados",
              caption: "atividade não publicada",
              tone: "neutral",
            },
    );
  if (ers) {
    const c = owner?.complaints;
    const many = sig("many-complaints");
    const few = sig("few-complaints");
    const praised = sig("praised");
    hl.push(
      c
        ? {
            key: "ers",
            label: "Reclamações",
            value: many ? "Muitas" : few ? "Poucas" : praised ? "Elogiado" : `${c.complaints}`,
            caption: `${c.complaints} reclamações e ${c.praise} elogios na ERS, ${complaintPeriod(c.period).short}`,
            tone: many ? "warning" : few || praised ? "positive" : "neutral",
          }
        : {
            key: "ers",
            label: "Reclamações",
            value: "Sem registo",
            caption: `não consta da tabela da ERS, ${complaintPeriod(ers.period).short}`,
            tone: "neutral",
          },
    );
  }
  if (tr)
    hl.push(
      entityRequests > 0
        ? {
            key: "demand",
            label: "Procura",
            value: sig("high-volume") ? "Muito procurado" : "Normal",
            caption: `${fmtInt(entityRequests)} exames pelo SNS em 12 meses`,
            tone: sig("high-volume") ? "positive" : "neutral",
          }
        : {
            key: "demand",
            label: "Procura",
            value: "Sem dados",
            caption: "atividade não publicada",
            tone: "neutral",
          },
    );
  {
    const starts = loc.conventions
      .map((c) => c.startDate)
      .filter((d): d is string => !!d)
      .sort();
    if (starts[0]) {
      const year = Number(starts[0].slice(0, 4));
      const years = Number(snap.data.version.slice(0, 4)) - year;
      hl.push({
        key: "since",
        label: "Parceiro do SNS",
        value: years >= 1 ? `${years} ${years === 1 ? "ano" : "anos"}` : "Novo",
        caption: `convenção desde ${year}`,
        tone: years >= 10 ? "positive" : "neutral",
      });
    }
  }
  // quando há um sinal sobre o mesmo assunto, usa-se a frase dele, que traz os números
  const COVERED: Record<string, Signal["code"][]> = {
    sns: ["active", "stale"],
    ers: ["many-complaints", "few-complaints", "praised", "no-complaints"],
    demand: ["high-volume"],
    since: ["longevity"],
  };
  const covered = new Set<string>(["sns24-email", ...Object.values(COVERED).flat()]);
  const facts = [
    ...loc.signals
      .filter((s) => !covered.has(s.code))
      .map((s) => ({ key: s.code as string, term: s.label, text: s.detail, tone: s.tone as Tone })),
    ...hl.map((h) => {
      const s = loc.signals.find((x) => COVERED[h.key]?.includes(x.code));
      if (s) return { key: h.key, term: s.label, text: s.detail, tone: s.tone as Tone };
      const plain = /^\d+$/.test(h.value) || h.key === "since";
      return {
        key: h.key,
        term: h.label,
        text: plain ? `${cap(h.caption)}.` : `${h.value}: ${h.caption}.`,
        tone: h.tone,
      };
    }),
  ].sort((a, b) => Number(b.tone === "warning") - Number(a.tone === "warning"));

  const share = async () => {
    const url = `${window.location.origin}/p/${loc.id}`; // sem a pesquisa de quem partilha
    try {
      if (navigator.share) await navigator.share({ title: loc.name, text: fullAddress, url });
      else {
        await navigator.clipboard.writeText(url);
        flash("Ligação copiada");
      }
    } catch {
      /* cancelado pelo utilizador */
    }
  };
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(done);
    } catch {
      flash("Não foi possível copiar");
    }
  };
  const backTo = `/${from?.from ?? (q ? `?q=${encodeURIComponent(q)}` : "")}`;
  const distance = origin && loc.coords ? haversineKm(origin, loc.coords) : null;
  const email = loc.emailSns24 ?? loc.email;

  return (
    <div className="pane provider">
      <div className="crumbs">
        <Link
          to={backTo}
          state={from}
          className="back"
          onClick={(e) => {
            // quem veio da lista volta ao mesmo ponto dela
            if (!from || e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            navigate(-1);
          }}
        >
          ← {backTo === "/" ? "Pesquisar" : "Resultados"}
        </Link>
        <button type="button" className="link-btn" onClick={share}>
          Partilhar
        </button>
      </div>

      <header className="prov-head">
        <h1 className="title-1">{loc.name}</h1>
        <p className="lede">
          {loc.address.street}
          <br />
          {loc.address.postalCode} {loc.address.locality}
          {distance != null && <>, a {formatKm(distance)}</>}
        </p>
        <p className="hint">
          {areas.map((a) => a.name).join(", ")}
          {owner?.legalNature && `. ${NATURE[owner.legalNature] ?? owner.legalNature}`}
        </p>
      </header>

      <section className="contact-card" aria-labelledby="marcar">
        <h2 className="sr-only" id="marcar">
          Marcação e contactos
        </h2>
        {loc.phones[0] && (
          <a className="call" href={`tel:+351${loc.phones[0]}`}>
            <strong>{fmtPhone(loc.phones[0])}</strong>
            <span>Ligar para marcar</span>
          </a>
        )}
        <div className="actions">
          {email && (
            <a className="btn" href={`mailto:${email}`}>
              Email
            </a>
          )}
          <a className="btn" href={mapsUrl} target="_blank" rel="noopener noreferrer">
            Direções
          </a>
          <a
            className="btn"
            href="https://www.sns24.gov.pt/pt/servico/exames-e-resultados/"
            target="_blank"
            rel="noopener noreferrer"
          >
            SNS&nbsp;24
          </a>
        </div>
        <dl className="data">
          {loc.phones.length > 1 && (
            <div>
              <dt>Outros telefones</dt>
              <dd>
                {loc.phones.slice(1).map((ph, i) => (
                  <span key={ph}>
                    {i > 0 && ", "}
                    <a href={`tel:+351${ph}`}>{fmtPhone(ph)}</a>
                  </span>
                ))}
              </dd>
            </div>
          )}
          {email && (
            <div>
              <dt>{loc.emailSns24 ? "Email para marcações" : "Email"}</dt>
              <dd>
                <a href={`mailto:${email}`}>{breakEmail(email)}</a>
              </dd>
            </div>
          )}
          {loc.emailSns24 && loc.email && loc.emailSns24 !== loc.email && (
            <div>
              <dt>Email geral</dt>
              <dd>
                <a href={`mailto:${loc.email}`}>{breakEmail(loc.email)}</a>
              </dd>
            </div>
          )}
        </dl>
        <div className="copy-row">
          <span>Copiar:</span>
          {loc.phones[0] && (
            <button
              type="button"
              className="link-btn"
              onClick={() => copy(loc.phones[0]!, "Número copiado")}
            >
              número
            </button>
          )}
          <button
            type="button"
            className="link-btn"
            onClick={() => copy(fullAddress, "Morada copiada")}
          >
            morada
          </button>
          {email && (
            <button type="button" className="link-btn" onClick={() => copy(email, "Email copiado")}>
              email
            </button>
          )}
        </div>
      </section>

      {facts.length > 0 && (
        <section className="slab">
          <h2 className="title-3">Sobre este local</h2>
          <dl className="facts">
            {facts.map((x) => (
              <div key={x.key} className={x.tone}>
                <dt>{x.term}</dt>
                <dd>{joinNumbers(x.text)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className="slab">
        <h2 className="title-3">Exames com convenção</h2>
        {q.trim() && (
          <p className="hint">
            {matched.size > 0
              ? `Inclui o que pesquisou: ${[...matched].slice(0, 3).join("; ")}`
              : `“${q}” não aparece com esse nome; confirme por telefone.`}
          </p>
        )}
        {loc.conventions.map((c) => {
          const expanded = showAllExams[c.contractCode] ?? false;
          const sorted = [...c.valencias].sort(
            (a, b) => Number(matched.has(b.text)) - Number(matched.has(a.text)),
          );
          const items = expanded ? sorted : sorted.slice(0, EXAMS_COLLAPSED);
          return (
            <section key={c.contractCode} className="conv">
              <div className="conv-head">
                <b>{c.area.name}</b>
                <span className="meta">
                  {c.startDate ? `desde ${c.startDate.slice(0, 4)}` : ""}
                  {c.scope
                    ? /nacional/i.test(c.scope)
                      ? ", vale em todo o país"
                      : `, só ${c.scope.toLowerCase()}`
                    : ""}
                  {tr && c.area.code !== "K"
                    ? c.activity
                      ? `, exames pelo SNS até ${fmtMonth(c.activity.lastMonth)}`
                      : ", sem exames pelo SNS em 12 meses"
                    : ""}
                </span>
              </div>
              {c.providerName && (
                <div className="hint">
                  prestado por {c.providerName}
                  {isPseudonymNif(c.entityNif) ? "" : ` (NIF ${c.entityNif})`}
                </div>
              )}
              {c.valencias.length > 0 ? (
                <>
                  <ul className="val-list">
                    {items.map((v) => (
                      <li key={v.text} className={matched.has(v.text) ? "hit" : ""}>
                        {v.text}
                        {v.convCodes.length > 0 && (
                          <span className="codes">{v.convCodes.join(" ")}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {c.valencias.length > EXAMS_COLLAPSED && (
                    <button
                      type="button"
                      className="btn small"
                      onClick={() =>
                        setShowAllExams((s) => ({ ...s, [c.contractCode]: !expanded }))
                      }
                    >
                      {expanded ? "Mostrar menos" : `Mostrar todos (${c.valencias.length})`}
                    </button>
                  )}
                </>
              ) : (
                <div className="hint">A fonte não lista os exames desta convenção.</div>
              )}
              {c.notes && <div className="hint">Nota da fonte: {c.notes}</div>}
            </section>
          );
        })}
      </section>

      <section className="slab">
        <h2 className="title-3">Antes de ir</h2>
        <p>
          Leve a requisição (P1) e o cartão de utente. Ligue para confirmar a vaga e pergunte se o
          exame precisa de preparação.
        </p>
      </section>

      <p className="hint origin-note">
        {owner?.name ?? "Entidade"}
        {!isPseudonymNif(loc.nif) && `, NIF ${loc.nif}`}
        {loc.uls ? `, ${loc.uls}` : ""}.
        {ers && owner?.complaints && (
          <>
            {" "}
            <a
              href="https://www.ers.pt/pt/reclamacoes-em-numeros/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Reclamações em números na ERS
            </a>
            .{" "}
            <a
              href="https://www.ers.pt/pt/utentes/formularios/reclamacoes-online/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Fazer uma reclamação
            </a>
            .
          </>
        )}
      </p>
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
