import {
  type Coords,
  complaintPeriod,
  isPseudonymNif,
  type Location,
  type Signal,
} from "@sns-conv/schema";
import { useMemo, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import {
  CalendarIcon,
  CopyIcon,
  MailIcon,
  PhoneIcon,
  PinIcon,
  ShareIcon,
} from "../components/icons";
import { LazyMap } from "../components/LazyMap";
import { PageSkeleton } from "../components/PageSkeleton";
import { Toast, useToast } from "../components/Toast";
import { loaded, loadSnapshot, useAsync } from "../data";
import { formatInt as fmtInt } from "../format";
import { stripAccents } from "../search";
import { useDocumentTitle, useTheme } from "../theme";
import { LoadError } from "./Home";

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

const fmtPhone = (p: string) => p.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
const fmtMonth = (ym: string) => `${ym.slice(5, 7)}/${ym.slice(0, 4)}`;
const EXAMS_COLLAPSED = 8;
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
  const origin = (useLocation().state as { origin?: Coords } | null)?.origin ?? null;
  const { theme } = useTheme();
  const snap = useAsync(() => loadSnapshot(), [], loaded.snapshot);
  const { toast, flash, dismiss } = useToast();
  const [showAllExams, setShowAllExams] = useState<Record<string, boolean>>({});
  const loc = useMemo(() => snap.data?.locations.find((l) => l.id === Number(id)), [snap.data, id]);
  useDocumentTitle(loc?.name ?? "Prestador");
  const entities = useMemo(
    () => new Map(snap.data?.entities.map((e) => [e.nif, e]) ?? []),
    [snap.data],
  );

  if (snap.error)
    return (
      <div className="wrap page">
        <LoadError detail={snap.error} />
      </div>
    );
  if (!snap.data) return <PageSkeleton split />;
  if (!loc)
    return (
      <div className="wrap page">
        <div className="empty">
          <h1 className="title-2">Prestador não encontrado</h1>
          <span>Este identificador não existe no snapshot {snap.data.version}.</span>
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

  // ---- Destaques: 4 factos que decidem, no padrão dos tiles da App Store ----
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
            caption: `${c.complaints} reclamações · ${c.praise} elogios · ${complaintPeriod(c.period).short}`,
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
  const regional = sig("regional");
  const approx = sig("approx-location");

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
  const backTo = q ? `/?q=${encodeURIComponent(q)}` : "/";

  return (
    <div className="shell provider">
      <div className="pane page">
        <div className="crumbs">
          <Link to={backTo} className="back">
            ← {q ? `Resultados para “${q}”` : "Pesquisa"}
          </Link>
          <button type="button" className="btn small ghost" onClick={share}>
            <ShareIcon /> Partilhar
          </button>
        </div>

        <header className="prov-head">
          <div className="badges">
            {areas.map((a) => (
              <span key={a.code} className="badge accent">
                {a.name}
              </span>
            ))}
            {owner?.legalNature && (
              <span className="badge">{NATURE[owner.legalNature] ?? owner.legalNature}</span>
            )}
          </div>
          <h1 className="title-1">{loc.name}</h1>
          <p className="lede lede-sm">
            {loc.address.street}, <span className="nowrap">{loc.address.postalCode}</span>{" "}
            {loc.address.locality}
          </p>
        </header>

        <section className="panel contact-card" aria-labelledby="marcar">
          <h2 className="title-3" id="marcar">
            Marcação e contactos
          </h2>
          {loc.phones[0] && (
            <div className="contact-row">
              <PhoneIcon />
              <span className="contact-body">
                <span className="contact-label">Telefone</span>
                <span className="contact-value">{fmtPhone(loc.phones[0])}</span>
                {loc.phones.length > 1 && (
                  <span className="contact-sub">
                    também{" "}
                    {loc.phones.slice(1).map((ph, i) => (
                      <span key={ph}>
                        {i > 0 ? " · " : ""}
                        <a href={`tel:+351${ph}`}>{fmtPhone(ph)}</a>
                      </span>
                    ))}
                  </span>
                )}
              </span>
              <span className="contact-actions">
                <a className="btn small primary" href={`tel:+351${loc.phones[0]}`}>
                  Ligar
                </a>
                <button
                  type="button"
                  className="copy-inline"
                  onClick={() => copy(loc.phones[0]!, "Número copiado")}
                >
                  <CopyIcon /> Copiar
                </button>
              </span>
            </div>
          )}
          <div className="contact-row">
            <PinIcon />
            <span className="contact-body">
              <span className="contact-label">Morada</span>
              <span className="contact-value">
                {loc.address.street}
                <br />
                {loc.address.postalCode} {loc.address.locality}
              </span>
              {loc.address.parishName && (
                <span className="contact-sub">{loc.address.parishName}</span>
              )}
            </span>
            <span className="contact-actions">
              <a className="btn small" href={mapsUrl} target="_blank" rel="noopener noreferrer">
                Google Maps
              </a>
              <button
                type="button"
                className="copy-inline"
                onClick={() => copy(fullAddress, "Morada copiada")}
              >
                <CopyIcon /> Copiar
              </button>
            </span>
          </div>
          {(loc.emailSns24 ?? loc.email) && (
            <div className="contact-row">
              <MailIcon />
              <span className="contact-body">
                <span className="contact-label">
                  {loc.emailSns24 ? "Marcações por email" : "Email"}
                </span>
                <span className="contact-value email">
                  {breakEmail(loc.emailSns24 ?? loc.email ?? "")}
                </span>
                {loc.emailSns24 && loc.email && loc.emailSns24 !== loc.email && (
                  <span className="contact-sub">
                    geral: <a href={`mailto:${loc.email}`}>{loc.email}</a>
                  </span>
                )}
              </span>
              <span className="contact-actions">
                <a className="btn small" href={`mailto:${loc.emailSns24 ?? loc.email}`}>
                  Escrever
                </a>
                <button
                  type="button"
                  className="copy-inline"
                  onClick={() => copy(loc.emailSns24 ?? loc.email ?? "", "Email copiado")}
                >
                  <CopyIcon /> Copiar
                </button>
              </span>
            </div>
          )}
          <div className="contact-row">
            <CalendarIcon />
            <span className="contact-body">
              <span className="contact-label">Marcação online</span>
              <span className="contact-value">SNS&nbsp;24</span>
              <span className="contact-sub">com a requisição eletrónica</span>
            </span>
            <span className="contact-actions">
              <a
                className="btn small"
                href="https://www.sns24.gov.pt/pt/servico/exames-e-resultados/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Marcar
              </a>
            </span>
          </div>
          <div className="contact-foot">
            <span>
              {owner?.name ?? "Entidade"}
              {isPseudonymNif(loc.nif) ? (
                ""
              ) : (
                <>
                  {" · NIF "}
                  <span className="mono">{loc.nif}</span>
                </>
              )}
              {loc.uls ? ` · ${loc.uls}` : ""}
            </span>
            {ers && owner?.complaints && (
              <span>
                <a
                  href="https://www.ers.pt/pt/reclamacoes-em-numeros/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  ERS: reclamações em números
                </a>
                {" · "}
                <a
                  href="https://www.ers.pt/pt/utentes/formularios/reclamacoes-online/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Reclamar
                </a>
              </span>
            )}
          </div>
        </section>

        <section className="highlights" aria-label="Em resumo">
          {hl.map((h) => (
            <div key={h.key} className={`hl ${h.tone}`}>
              <span className="hl-label">{h.label}</span>
              <span className="hl-value">{h.value}</span>
              <span className="hl-caption">{h.caption}</span>
            </div>
          ))}
        </section>
        {(regional || approx) && (
          <div className="notices">
            {regional && (
              <p className="notice">
                <span className="tag warning">Só vale na região</span> {regional.detail}
              </p>
            )}
            {approx && (
              <p className="notice">
                <span className="tag warning">Localização aproximada</span> {approx.detail}
              </p>
            )}
          </div>
        )}

        <div className="stack">
          <section className="panel">
            <h2 className="title-3">Lista de exames com convenção</h2>
            {q.trim() && (
              <p className="hint" style={{ marginTop: -8, marginBottom: 12 }}>
                {matched.size > 0
                  ? `Inclui o que pesquisou: ${[...matched].slice(0, 3).join(" · ")}`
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
                          ? " · vale em todo o país"
                          : ` · só ${c.scope.toLowerCase()}`
                        : ""}
                      {tr && c.area.code !== "K"
                        ? c.activity
                          ? ` · exames pelo SNS até ${fmtMonth(c.activity.lastMonth)}`
                          : " · sem exames pelo SNS em 12 meses"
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
                          className="btn small ghost"
                          style={{ marginTop: 8 }}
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
                  {c.notes && (
                    <div className="hint" style={{ marginTop: 8 }}>
                      Nota da fonte: {c.notes}
                    </div>
                  )}
                </section>
              );
            })}
          </section>

          {loc.signals.length > 0 && (
            <section className="plain">
              <h2 className="title-3">Mais sobre este local</h2>
              <ul className="signal-list">
                {loc.signals.map((sg) => (
                  <li key={sg.code} className={sg.tone}>
                    <b>{sg.label}.</b> {sg.detail}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="plain">
            <h2 className="title-3">Antes de ir</h2>
            <p className="note">
              Leve a requisição (P1) e o cartão de utente. Ligue para confirmar disponibilidade e
              lista de espera. Também pode marcar no{" "}
              <a
                href="https://www.sns24.gov.pt/pt/servico/exames-e-resultados/"
                target="_blank"
                rel="noopener noreferrer"
              >
                SNS&nbsp;24
              </a>
              .
            </p>
          </section>
        </div>
      </div>

      {loc.coords && (
        <section className="stage" aria-label="Mapa do local">
          <LazyMap theme={theme} locations={[loc]} origin={origin} fitOnChange />
        </section>
      )}

      {/* no telemóvel, a ação principal fica sempre à mão */}
      <div className="call-bar">
        {loc.phones[0] ? (
          <a className="btn primary" href={`tel:+351${loc.phones[0]}`}>
            <PhoneIcon /> Ligar
          </a>
        ) : (
          (loc.emailSns24 ?? loc.email) && (
            <a className="btn primary" href={`mailto:${loc.emailSns24 ?? loc.email}`}>
              <MailIcon /> Escrever
            </a>
          )
        )}
        <a className="btn" href={mapsUrl} target="_blank" rel="noopener noreferrer">
          Google Maps
        </a>
      </div>
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
