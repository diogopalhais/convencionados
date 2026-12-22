import { useEffect, useLayoutEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigationType } from "react-router";
import { BRAND, NOT_OFFICIAL } from "../brand";
import { loaded, loadSnapshot, useAsync } from "../data";
import { formatDate } from "../format";
import { useTheme } from "../theme";
import { AutoIcon, MoonIcon, SunIcon } from "./icons";
import { MapStage } from "./MapStage";
import { type Scene, StageContext } from "./stage";

export function Layout() {
  const snap = useAsync(() => loadSnapshot(), [], loaded.snapshot);
  const { pref, cycle } = useTheme();
  const prefLabel =
    pref === "system" ? "a seguir o sistema" : pref === "light" ? "claro" : "escuro";
  // pesquisa e ficha partilham um painel e um mapa, que não sai do ecrã entre as duas
  const { pathname } = useLocation();
  const local = pathname.startsWith("/p/");
  const finder = pathname === "/" || local;
  const [scene, setScene] = useState<Scene | null>(null);
  useEffect(() => {
    if (!finder) setScene(null);
  }, [finder]);
  // página nova começa no topo; ao voltar atrás, o navegador repõe a posição
  const navigation = useNavigationType();
  // biome-ignore lint/correctness/useExhaustiveDependencies: só quando muda a página
  useLayoutEffect(() => {
    if (navigation !== "POP") window.scrollTo(0, 0);
  }, [pathname]);
  const idle = finder && !local && !scene;
  return (
    <div className={`app${finder ? " finder" : ""}${idle ? " idle" : ""}`}>
      <a className="skip-link" href="#conteudo">
        Saltar para o conteúdo
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" state={{ origin: null }} className="brand">
            <svg className="brand-mark" viewBox="0 0 256 256" aria-hidden="true">
              <path d="M246.66 80A128 128 0 0 0 0 128V232A24 24 0 0 0 24 256H128A128 128 0 0 0 246.66 176H170.33A64 64 0 1 1 170.33 80Z" />
              <circle cx="224" cy="128" r="32" />
            </svg>
            <span className="brand-name">{BRAND}</span>
          </NavLink>
          <nav className="nav" aria-label="Principal">
            {!finder && (
              <NavLink to="/" state={{ origin: null }} end>
                Pesquisar
              </NavLink>
            )}
            <NavLink to="/qualidade">Dados</NavLink>
          </nav>
          <button
            type="button"
            className="icon-btn"
            onClick={cycle}
            aria-label={`Aparência: ${prefLabel}. Mudar`}
            title={`Aparência: ${prefLabel}`}
          >
            {/* o ícone mostra o que vem a seguir */}
            {pref === "dark" ? <SunIcon /> : pref === "light" ? <AutoIcon /> : <MoonIcon />}
          </button>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <StageContext value={setScene}>
          <Outlet />
        </StageContext>
      </main>
      {finder && !idle && <MapStage scene={scene} />}
      <footer className="footer">
        <div className="footer-inner">
          <div>
            <b>{BRAND}</b>
            <p>
              Lista de prestadores com convenção ativa com o SNS, obtida todos os meses do Sistema
              de Dados Mestre (SPMS/ACSS). Confirme sempre a disponibilidade junto do prestador
              antes de se deslocar.
            </p>
            <p className="footer-notice">{NOT_OFFICIAL}</p>
            <p>
              <NavLink to="/privacidade">Privacidade, fontes e contacto</NavLink>
            </p>
          </div>
          <div>
            <b>Dados</b>
            {snap.data ? (
              <p>
                Lista de {formatDate(snap.data.version)}
                <br />
                <NavLink to="/qualidade">Relatório de qualidade</NavLink>
              </p>
            ) : snap.error ? (
              <p>Dados indisponíveis de momento.</p>
            ) : (
              <p>a carregar…</p>
            )}
          </div>
          <div>
            <b>Fontes</b>
            <p>
              <a
                href="https://www.acss.min-saude.pt/2025/03/25/rede-de-prestadores-convencionados/"
                target="_blank"
                rel="noopener noreferrer"
              >
                ACSS, Rede de Prestadores Convencionados
              </a>
              <br />
              <a href="https://transparencia.sns.gov.pt/" target="_blank" rel="noopener noreferrer">
                Portal da Transparência do SNS
              </a>
              <br />
              <a
                href="https://www.sns24.gov.pt/pt/servico/exames-e-resultados/"
                target="_blank"
                rel="noopener noreferrer"
              >
                SNS 24, marcação de exames
              </a>
              <br />
              <a
                href="https://www.ers.pt/pt/reclamacoes-em-numeros/"
                target="_blank"
                rel="noopener noreferrer"
              >
                ERS, Reclamações em números
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
