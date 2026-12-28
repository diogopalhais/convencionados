// Logótipo em blocos: três linhas de resultados e, a creme, o local encontrado.
// Desenhado com a skill dp-logo (estilo "Japanese flat"): node flat.mjs build brand/source/logo.mjs
export default ({ c, dot, part, tile }) => {
  // cruz recortada no círculo
  const x = 5, y = 3, k = 0.5, t = 0.15;
  const cross = part([
    [x - t, y - k], [x - t, y - t], [x - k, y - t], [x - k, y + t], [x - t, y + t], [x - t, y + k],
    [x + t, y + k], [x + t, y + t], [x + k, y + t], [x + k, y - t], [x + t, y - t], [x + t, y - k],
  ]);
  return {
    name: "Convencionados",
    idea: "Uma lista de resultados, com o local certo encontrado",
    tagline: "Onde fazer o seu P1, perto de si",
    font: "AtkinsonHyperlegibleNext-650.ttf",
    out: "..",
    size: 6,
    layers: [
      [dot(1, 1, 2), c.green],
      [tile(2, 0, 4, 2, [0, 1, 1]), c.green],
      [tile(0, 2, 4, 2, [1, 0, 0, 1]), c.green],
      [dot(x, y, 2) + cross, c.cream],
      [dot(1, 5, 2), c.green],
      [tile(2, 4, 4, 2, [0, 1, 1]), c.green],
    ],
  };
};
