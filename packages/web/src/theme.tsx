import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { BRAND } from "./brand";

export type Theme = "light" | "dark";
/** Preferência guardada. Sem escolha, o site é escuro; também pode ser claro ou seguir o sistema. */
export type ThemePref = "system" | Theme;
const KEY = "sns-conv-theme";

interface ThemeCtx {
  /** modo efetivamente aplicado */
  theme: Theme;
  pref: ThemePref;
  setPref: (p: ThemePref) => void;
  /** escuro → claro → sistema → escuro */
  cycle: () => void;
}
const Ctx = createContext<ThemeCtx>({
  theme: "dark",
  pref: "dark",
  setPref: () => {},
  cycle: () => {},
});

function readStored(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "system" || v === "light" ? v : "dark";
  } catch {
    return "dark";
  }
}
function systemTheme(): Theme {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPref] = useState<ThemePref>(readStored);
  const [system, setSystem] = useState<Theme>(systemTheme);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystem(mq.matches ? "dark" : "light");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const theme: Theme = pref === "system" ? system : pref;
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#0a2a33" : "#c5e2e8");
    try {
      if (pref === "dark") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, pref);
    } catch {
      /* armazenamento indisponível: a preferência fica só nesta sessão */
    }
  }, [theme, pref]);
  const value = useMemo<ThemeCtx>(
    () => ({
      theme,
      pref,
      setPref,
      cycle: () => setPref((p) => (p === "dark" ? "light" : p === "light" ? "system" : "dark")),
    }),
    [theme, pref],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  return useContext(Ctx);
}

/** Título do documento por página, para leitores de ecrã e separadores. */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    const prev = document.title;
    document.title = title ? `${title} · ${BRAND}` : BRAND;
    return () => {
      document.title = prev;
    };
  }, [title]);
}
