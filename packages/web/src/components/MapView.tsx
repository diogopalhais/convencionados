import type { Coords, Location } from "@sns-conv/schema";
import type { Feature, FeatureCollection, Point } from "geojson";
import maplibregl from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Theme } from "../theme";
import { mapStyle } from "./map-style";
import type { Scene } from "./stage";

const PT_CENTER: [number, number] = [-8.6, 39.6];
const RINGS_KM = [1, 2, 5, 10, 25, 50];
/** metros por píxel no zoom 0, à latitude do centro de Portugal */
const METRES_PER_PX = 60_300;

const COLOURS = {
  light: { pin: "#00667f", onPin: "#ffffff", main: "#c2441f", ink: "#0b2a33", paper: "#ffffff" },
  dark: { pin: "#7fd3e6", onPin: "#06242c", main: "#ff8a63", ink: "#eef7f9", paper: "#0a2a33" },
};

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

function toFeature(l: Location, rank: number): Feature<Point> {
  return {
    type: "Feature",
    id: l.id,
    geometry: { type: "Point", coordinates: [l.coords!.lon, l.coords!.lat] },
    properties: { id: l.id, rank: rank < 100 ? String(rank) : "" },
  };
}

/** Círculos de distância à volta da pessoa: mostram o que é perto sem ler números. */
function toRings(o: Coords): FeatureCollection {
  const features: Feature[] = [];
  for (const km of RINGS_KM) {
    const dLat = km / 111.32;
    const dLon = dLat / Math.cos((o.lat * Math.PI) / 180);
    const at = (deg: number): [number, number] => {
      const a = (deg * Math.PI) / 180;
      return [o.lon + dLon * Math.sin(a), o.lat + dLat * Math.cos(a)];
    };
    features.push(
      {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: Array.from({ length: 97 }, (_, i) => at((i * 360) / 96)),
        },
        properties: { km },
      },
      // nos quatro lados, para uma das etiquetas ficar à vista quando o círculo não cabe
      ...[0, 90, 180, 270].map(
        (deg): Feature => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: at(deg) },
          properties: { km, label: `${km} km` },
        }),
      ),
    );
  }
  return { type: "FeatureCollection", features };
}

interface Props {
  scene: Scene;
  theme: Theme;
}

/** Mapa MapLibre. Muda de estilo com o tema; o pai remonta o componente via `key`. */
export function MapView({ scene, theme }: Props) {
  const { locations, origin, focus, highlightId } = scene;
  const el = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(scene);
  latest.current = scene;

  useEffect(() => {
    let alive = true;
    let m: maplibregl.Map | undefined;
    const c = COLOURS[theme];
    mapStyle(theme).then(
      (style) => {
        if (!alive || !el.current) return;
        m = new maplibregl.Map({
          container: el.current,
          style,
          center: PT_CENTER,
          zoom: 5.8,
          attributionControl: { compact: true },
        });
        const view = m;
        view.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
        view.on("load", () => {
          // numa faixa pequena, o crédito começa fechado no botão "i"
          if (view.getContainer().clientWidth < 700)
            view
              .getContainer()
              .querySelector(".maplibregl-ctrl-attrib")
              ?.classList.remove("maplibregl-compact-show");
          view.addSource("rings", { type: "geojson", data: EMPTY });
          for (const km of RINGS_KM) {
            // cada círculo só aparece quando tem tamanho para se ler
            const minzoom = Math.max(0, Math.log2((70 * METRES_PER_PX) / (km * 1000)));
            view.addLayer({
              id: `ring-${km}`,
              type: "line",
              source: "rings",
              minzoom,
              filter: ["all", ["==", ["geometry-type"], "LineString"], ["==", ["get", "km"], km]],
              layout: { "line-cap": "round" },
              paint: {
                "line-color": c.ink,
                "line-width": 2,
                "line-dasharray": [0.5, 3],
                "line-opacity": 0.7,
              },
            });
            view.addLayer({
              id: `ring-label-${km}`,
              type: "symbol",
              source: "rings",
              minzoom,
              filter: ["all", ["==", ["geometry-type"], "Point"], ["==", ["get", "km"], km]],
              layout: {
                "text-field": ["get", "label"],
                "text-size": 14,
                "text-font": ["Noto Sans Bold"],
              },
              paint: { "text-color": c.ink, "text-halo-color": c.paper, "text-halo-width": 3 },
            });
          }
          view.addSource("locs", {
            type: "geojson",
            data: EMPTY,
            cluster: true,
            clusterRadius: 44,
            clusterMaxZoom: 15,
            promoteId: "id",
          });
          view.addLayer({
            id: "clusters",
            type: "circle",
            source: "locs",
            filter: ["has", "point_count"],
            paint: {
              "circle-color": c.paper,
              "circle-radius": ["step", ["get", "point_count"], 22, 10, 25, 100, 30],
              "circle-stroke-width": 2,
              "circle-stroke-color": c.ink,
            },
          });
          // "4 locais" e não "4": o número sozinho confundia-se com a posição na lista
          view.addLayer({
            id: "cluster-count",
            type: "symbol",
            source: "locs",
            filter: ["has", "point_count"],
            layout: {
              "text-field": [
                "format",
                ["get", "point_count_abbreviated"],
                { "font-scale": 1.25 },
                "\nlocais",
                { "font-scale": 0.85 },
              ],
              "text-size": 13,
              "text-line-height": 1,
              "text-font": ["Noto Sans Bold"],
              "text-allow-overlap": true,
            },
            paint: { "text-color": c.ink },
          });
          view.addSource("main", { type: "geojson", data: EMPTY });
          for (const [source, filter] of [
            ["locs", ["!", ["has", "point_count"]]],
            ["main", ["has", "id"]],
          ] as const) {
            const main = source === "main";
            view.addLayer({
              id: source === "main" ? "main" : "points",
              type: "circle",
              source,
              filter: filter as unknown as maplibregl.FilterSpecification,
              paint: {
                "circle-color": main
                  ? c.main
                  : ["case", ["boolean", ["feature-state", "hl"], false], c.ink, c.pin],
                "circle-radius": main ? 20 : 15,
                "circle-stroke-width": main ? 3 : 2,
                "circle-stroke-color": c.paper,
              },
            });
            view.addLayer({
              id: `${source}-rank`,
              type: "symbol",
              source,
              filter: filter as unknown as maplibregl.FilterSpecification,
              layout: {
                "text-field": ["get", "rank"],
                "text-size": main ? 17 : 14,
                "text-font": ["Noto Sans Bold"],
                "text-allow-overlap": true,
              },
              paint: {
                "text-color": c.onPin,
              },
            });
          }
          view.on("click", "clusters", (e) => {
            const f = e.features?.[0];
            if (!f) return;
            const src = view.getSource("locs") as maplibregl.GeoJSONSource;
            src.getClusterExpansionZoom(f.properties?.cluster_id as number).then((zoom) => {
              const center = (f.geometry as Point).coordinates as [number, number];
              view.easeTo({ center, zoom });
            });
          });
          for (const layer of ["points", "main"]) {
            view.on("click", layer, (e) => {
              const id = e.features?.[0]?.properties?.id as number | undefined;
              if (id != null && id !== latest.current.focus?.id) latest.current.onSelect?.(id);
            });
            view.on("mouseenter", layer, (e) =>
              latest.current.onHover?.((e.features?.[0]?.properties?.id as number) ?? null),
            );
            view.on("mouseleave", layer, () => latest.current.onHover?.(null));
          }
          for (const layer of ["points", "main", "clusters"]) {
            view.on("mouseenter", layer, () => {
              view.getCanvas().style.cursor = "pointer";
            });
            view.on("mouseleave", layer, () => {
              view.getCanvas().style.cursor = "";
            });
          }
          setMap(view);
        });
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
      setMap(null);
      m?.remove();
    };
  }, [theme]);

  // pontos: o destaque (local aberto, ou o mais perto) fica fora dos grupos, sempre visível
  const mainId = focus?.id ?? (origin ? locations.find((l) => l.coords)?.id : undefined);
  useEffect(() => {
    if (!map) return;
    const all = locations.flatMap((l, i) => (l.coords ? [toFeature(l, i + 1)] : []));
    if (focus?.coords && !all.some((f) => f.id === focus.id)) all.push(toFeature(focus, 100));
    const set = (id: string, features: Feature[]) =>
      (map.getSource(id) as maplibregl.GeoJSONSource).setData({
        type: "FeatureCollection",
        features,
      });
    set(
      "locs",
      all.filter((f) => f.id !== mainId),
    );
    set(
      "main",
      all.filter((f) => f.id === mainId),
    );
  }, [map, locations, focus, mainId]);

  // enquadramento: ao mudar de cena, e quando o mapa muda muito de altura (ecrã inteiro no telemóvel)
  useEffect(() => {
    if (!map) return;
    const box = map.getContainer();
    const frame = () => {
      if (focus) {
        if (focus.coords)
          map.flyTo({ center: [focus.coords.lon, focus.coords.lat], zoom: 15, duration: 900 });
        return;
      }
      const pts = locations.flatMap((l) => l.coords ?? []).slice(0, origin ? 8 : 200);
      if (origin) pts.push(origin);
      const first = pts[0];
      if (!first) return;
      const b = new maplibregl.LngLatBounds();
      for (const p of pts) b.extend([p.lon, p.lat]);
      const small = Math.min(box.clientWidth, box.clientHeight) < 400;
      map.fitBounds(b, {
        padding: small ? { top: 34, right: 40, bottom: 56, left: 40 } : 80,
        maxZoom: 15,
        duration: 900,
      });
    };
    let height = box.clientHeight;
    const onResize = () => {
      if (Math.abs(box.clientHeight - height) < 200) return;
      height = box.clientHeight;
      frame();
    };
    frame();
    map.on("resize", onResize);
    return () => {
      map.off("resize", onResize);
    };
  }, [map, locations, origin, focus]);

  useEffect(() => {
    if (!map) return;
    (map.getSource("rings") as maplibregl.GeoJSONSource).setData(origin ? toRings(origin) : EMPTY);
    if (!origin) return;
    const dot = document.createElement("div");
    dot.className = "you";
    const marker = new maplibregl.Marker({ element: dot })
      .setLngLat([origin.lon, origin.lat])
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, origin]);

  useEffect(() => {
    if (!map || highlightId == null) return;
    map.setFeatureState({ source: "locs", id: highlightId }, { hl: true });
    return () => {
      // o mapa pode já ter saído (mudança de tema)
      if (map.getSource("locs"))
        map.setFeatureState({ source: "locs", id: highlightId }, { hl: false });
    };
  }, [map, highlightId]);

  if (failed) return <p className="map-failed">Não foi possível carregar o mapa.</p>;
  return <div ref={el} className="map" />;
}
