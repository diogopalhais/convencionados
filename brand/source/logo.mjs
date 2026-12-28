// Logótipo em blocos: três linhas de resultados e, a coral, o local encontrado.
// As cores são as do tema escuro do site (packages/web/src/styles.css): --ground, --accent e --found.
// Desenhado com a skill dp-logo (estilo "Japanese flat"): node flat.mjs build brand/source/logo.mjs
const ground = "#0a2a33";
const accent = "#7fd3e6";
const found = "#ff8a63";

export default ({ dot, part, tile }) => {
  // cruz recortada no círculo
  const x = 5,
    y = 3,
    k = 0.5,
    t = 0.15;
  const cross = part([
    [x - t, y - k],
    [x - t, y - t],
    [x - k, y - t],
    [x - k, y + t],
    [x - t, y + t],
    [x - t, y + k],
    [x + t, y + k],
    [x + t, y + t],
    [x + k, y + t],
    [x + k, y - t],
    [x + t, y - t],
    [x + t, y - k],
  ]);
  return {
    name: "Convencionados",
    idea: "Uma lista de resultados, com o local certo encontrado",
    tagline: "Onde fazer o seu P1, perto de si",
    font: "AtkinsonHyperlegibleNext-650.ttf",
    out: "..",
    size: 6,
    ground,
    text: { fg: "#0b2a33", bg: "#ffffff", dark: { fg: "#eef7f9", bg: ground } },
    themeColor: ground,
    layers: [
      [dot(1, 1, 2), accent],
      [tile(2, 0, 4, 2, [0, 1, 1]), accent],
      [tile(0, 2, 4, 2, [1, 0, 0, 1]), accent],
      [dot(x, y, 2) + cross, found],
      [dot(1, 5, 2), accent],
      [tile(2, 4, 4, 2, [0, 1, 1]), accent],
    ],
  };
};
