import type { StyleSpecification } from "maplibre-gl";
import type { Theme } from "../theme";

const SOURCE = "https://tiles.openfreemap.org/styles/positron";

interface Palette {
  land: string;
  water: string;
  green: string;
  road: string;
  major: string;
  building: string;
  text: string;
}
const PALETTES: Record<Theme, Palette> = {
  light: {
    land: "#e9f2f4",
    water: "#a3d0da",
    green: "#d6e9e0",
    road: "#ffffff",
    major: "#ffffff",
    building: "#dbe8eb",
    text: "#36525b",
  },
  dark: {
    land: "#0d4655",
    water: "#06262f",
    green: "#0f5160",
    road: "#1b6676",
    major: "#2b7f90",
    building: "#104d5c",
    text: "#cfe9ee",
  },
};

let source: Promise<StyleSpecification> | null = null;
/** O estilo do OpenFreeMap com as cores do site. O pedido é um só, para os dois temas. */
export async function mapStyle(theme: Theme): Promise<StyleSpecification> {
  source ??= fetch(SOURCE).then((r) => {
    if (!r.ok) throw new Error(`mapa: ${r.status}`);
    return r.json() as Promise<StyleSpecification>;
  });
  source.catch(() => {
    source = null; // a próxima tentativa pede de novo
  });
  const p = PALETTES[theme];
  const style = structuredClone(await source);
  for (const layer of style.layers) {
    const name = `${layer.id} ${"source-layer" in layer ? layer["source-layer"] : ""}`;
    if (layer.type === "background") layer.paint = { "background-color": p.land };
    else if (layer.type === "fill")
      layer.paint = {
        "fill-color": /water/.test(name)
          ? p.water
          : /wood|park|grass|landcover|green/.test(name)
            ? p.green
            : /building/.test(name)
              ? p.building
              : p.land,
      };
    else if (layer.type === "line") {
      const width = layer.paint?.["line-width"];
      const boundary = /boundary/.test(name);
      layer.paint = {
        "line-color": /water/.test(name)
          ? p.water
          : boundary
            ? p.text
            : /motorway|major|trunk|primary/.test(name)
              ? p.major
              : p.road,
        ...(width === undefined ? {} : { "line-width": width }),
        ...(boundary ? { "line-opacity": 0.35 } : {}),
      };
    } else if (layer.type === "symbol") {
      layer.paint = { "text-color": p.text, "text-halo-color": p.land, "text-halo-width": 1.4 };
      if (/shield|poi/.test(name)) layer.layout = { ...layer.layout, visibility: "none" };
    }
  }
  return style;
}
