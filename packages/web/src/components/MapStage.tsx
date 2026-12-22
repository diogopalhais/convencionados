import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { useTheme } from "../theme";
import { LazyMap } from "./LazyMap";
import type { Scene } from "./stage";

/** Lugar do mapa. No telemóvel é uma faixa que não rouba o deslizar da página; abre em ecrã inteiro. */
export function MapStage({ scene }: { scene: Scene | null }) {
  const { theme } = useTheme();
  const { key } = useLocation();
  const [open, setOpen] = useState(false);
  // escolher um local no mapa leva à ficha, por isso fecha
  // biome-ignore lint/correctness/useExhaustiveDependencies: a navegação é que fecha
  useEffect(() => setOpen(false), [key]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.documentElement.classList.add("map-open");
    window.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.classList.remove("map-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const place = scene?.focus;
  if (place && !place.coords && scene.locations.length < 2) return null;
  return (
    <section
      className={`stage${open ? " open" : ""}`}
      aria-label={
        place ? "Mapa do local" : "Mapa dos resultados; os mesmos prestadores estão na lista"
      }
    >
      {scene && (
        <>
          <LazyMap theme={theme} scene={scene} />
          <button
            type="button"
            className="btn stage-toggle"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "Fechar mapa" : "Ver mapa"}
          </button>
        </>
      )}
    </section>
  );
}
