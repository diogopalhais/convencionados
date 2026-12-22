// Aplica o tema antes da primeira pintura. A lógica completa está em src/theme.tsx (mesma chave).
(() => {
  let pref = null;
  try {
    pref = localStorage.getItem("sns-conv-theme");
  } catch {
    /* armazenamento indisponível */
  }
  const dark =
    pref === "dark" || (pref !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  if (pref) document.documentElement.dataset.themePref = pref;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#0a2a33" : "#c5e2e8");

  // HTML de outra página (service worker) ou da página inicial quando já há pesquisa: esconder até a app arrancar
  const page = document.querySelector('meta[name="x-prerendered"]')?.getAttribute("content");
  const searching = location.pathname === "/" && /[?&](q|area|cp)=/.test(location.search);
  if (page && (page !== location.pathname || searching))
    document.documentElement.dataset.stale = "";
})();
