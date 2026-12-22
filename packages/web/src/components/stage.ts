import type { Coords, Location } from "@sns-conv/schema";
import { createContext, useContext } from "react";

/** O que o mapa mostra. As páginas descrevem a cena; o mapa é um só e passa de uma para a outra. */
export interface Scene {
  /** pela ordem da lista: a posição é o número no mapa */
  locations: Location[];
  origin: Coords | null;
  /** local aberto; sem ele, o mapa enquadra os resultados */
  focus: Location | null;
  highlightId: number | null;
  onSelect?: (id: number) => void;
  onHover?: (id: number | null) => void;
}
type SetScene = (next: (previous: Scene | null) => Scene | null) => void;

export const StageContext = createContext<SetScene>(() => {});
export const useStage = () => useContext(StageContext);
