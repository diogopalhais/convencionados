import { Route, Routes } from "react-router";
import { Layout } from "./components/Layout";
import { Home } from "./pages/Home";
import { Privacy } from "./pages/Privacy";
import { Provider } from "./pages/Provider";
import { Quality } from "./pages/Quality";

/** Rotas da app, partilhadas pelo navegador (main.tsx) e pela pré-renderização (prerender.tsx). */
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="p/:id" element={<Provider />} />
        <Route path="qualidade" element={<Quality />} />
        <Route path="privacidade" element={<Privacy />} />
      </Route>
    </Routes>
  );
}
