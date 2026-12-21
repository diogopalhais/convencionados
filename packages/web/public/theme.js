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
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#000000" : "#f5f5f7");
})();
