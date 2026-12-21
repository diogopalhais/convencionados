import "./styles.css";
import { StrictMode } from "react";
import { flushSync } from "react-dom";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { loadReport, loadSnapshot } from "./data";
import { early, isPrerendered } from "./static-page";
import { ThemeProvider } from "./theme";

const root = document.getElementById("root") as HTMLElement;

const app = (
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>
);

/** Adota o HTML estático sem o redesenhar. Se algo diferir, o React desenha a página de novo. */
function adopt() {
  // com pesquisa no endereço ou tema escolhido, o HTML não é igual ao da app
  if (window.location.search || document.documentElement.dataset.themePref) return mount();
  hydrateRoot(root, app, { onRecoverableError: () => {} });
}

function mount() {
  // o que a pessoa já escreveu no HTML estático passa para a app
  const typed = root.querySelector<HTMLInputElement>("#q");
  const cp = root.querySelector<HTMLInputElement>("#cp");
  early.q = typed?.value ?? "";
  early.cp = cp?.value ?? "";
  // HTML de outra página: sai já, para não aparecer enquanto o React desenha esta
  if ("stale" in document.documentElement.dataset) {
    root.replaceChildren();
    delete document.documentElement.dataset.stale;
  }
  const focused = [typed, cp].find((el) => el && el === document.activeElement)?.id;
  // já desenhado quando esta linha acaba, para o foco voltar ao campo certo
  flushSync(() => createRoot(root).render(app));
  if (focused) document.getElementById(focused)?.focus();
}

// fichas e relatório: o HTML já traz tudo, por isso a app só entra quando tem os dados e pode
// substituí-lo sem piscar. Se os dados falharem, fica o HTML, que é legível e tem ligações reais.
const path = window.location.pathname;
if (isPrerendered() && path.startsWith("/p/")) loadSnapshot().then(adopt, () => {});
else if (isPrerendered() && path === "/qualidade")
  Promise.all([loadSnapshot(), loadReport()]).then(adopt, () => {});
else mount();
