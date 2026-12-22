import type { Location } from "@sns-conv/schema";
import { type CSSProperties, memo, useEffect, useMemo, useRef, useState } from "react";
import { NEIGHBOURS, PORTUGAL } from "../land";

/** Portugal continental; as unidades do desenho são quilómetros. */
const WEST = -9.56;
const NORTH = 42.18;
const KM_LAT = 111.2;
const KM_LON = KM_LAT * Math.cos((39.6 * Math.PI) / 180);
const WIDTH = 292;
const HEIGHT = 586;
/** distância entre pontos vizinhos da grelha hexagonal */
const STEP = 8;
const ROW = STEP * 0.866;

/** os pontos surgem espalhados, por ordem aparentemente aleatória, dentro deste intervalo */
const SPREAD_MS = 250;
/** valor fixo entre 0 e 1 para cada posição: a mesma ordem em todas as visitas */
const scatter = (x: number, y: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
/** só na entrada no site: voltar dos resultados não repete a animação */
let played = false;

interface Dot {
  key: string;
  x: number;
  y: number;
  r: number;
  /** atraso da entrada, em ms */
  delay: number;
  areas: Set<string>;
}

/** Junta os locais numa grelha: cada ponto cresce com o número de locais à sua volta. */
function toDots(locations: Location[]): Dot[] {
  const cells = new Map<string, { x: number; y: number; n: number; areas: Set<string> }>();
  for (const l of locations) {
    if (!l.coords) continue;
    const kx = (l.coords.lon - WEST) * KM_LON;
    const ky = (NORTH - l.coords.lat) * KM_LAT;
    if (kx < 0 || kx > WIDTH || ky < 0 || ky > HEIGHT) continue;
    const row = Math.round(ky / ROW);
    const shift = row % 2 ? STEP / 2 : 0;
    const col = Math.round((kx - shift) / STEP);
    const key = `${row}:${col}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = { x: col * STEP + shift, y: row * ROW, n: 0, areas: new Set() };
      cells.set(key, cell);
    }
    cell.n += 1;
    for (const c of l.conventions) cell.areas.add(c.area.code);
  }
  return [...cells].map(([key, c]) => ({
    key,
    x: c.x,
    y: c.y,
    r: Math.min(1.5 + Math.sqrt(c.n) * 0.55, STEP / 2 - 0.4),
    delay: Math.round(scatter(c.x, c.y) * SPREAD_MS),
    areas: c.areas,
  }));
}

interface Props {
  locations: Location[];
  /** área em destaque; sem ela, contam todos os locais */
  area: string | null;
}

/** Portugal desenhado pelos próprios locais da lista. Decorativo: os números estão em texto. */
export const DotMap = memo(function DotMap({ locations, area }: Props) {
  const dots = useMemo(() => toDots(locations), [locations]);
  const ref = useRef<SVGSVGElement>(null);
  const [entry, setEntry] = useState<"" | " waiting" | " enter">(() => (played ? "" : " waiting"));

  // começa quando o mapa está à vista: no telemóvel fica abaixo da lista de áreas
  useEffect(() => {
    const el = ref.current;
    if (!el || played) return;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        played = true;
        setEntry(" enter");
        seen.disconnect();
      },
      { threshold: 0.25 },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  return (
    <svg
      ref={ref}
      className={`dot-map${entry}`}
      viewBox={`-5 -5 ${WIDTH + 10} ${HEIGHT + 10}`}
      aria-hidden="true"
    >
      <path className="land-2" d={NEIGHBOURS} />
      <path className="land" d={PORTUGAL} />
      {dots.map((d) => (
        <circle
          key={d.key}
          cx={d.x}
          cy={d.y}
          r={d.r}
          style={entry ? ({ "--delay": `${d.delay}ms` } as CSSProperties) : undefined}
          className={area && !d.areas.has(area) ? "off" : undefined}
        />
      ))}
    </svg>
  );
});
