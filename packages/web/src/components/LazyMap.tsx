import { type ComponentProps, useEffect, useRef, useState } from "react";
import type { MapView } from "./MapView";

/** O mapa pesa mais do que o resto da app: só é pedido quando o lugar dele fica à vista. */
export function LazyMap(props: ComponentProps<typeof MapView>) {
  const ref = useRef<HTMLDivElement>(null);
  const [View, setView] = useState<typeof MapView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        seen.disconnect();
        import("./MapView").then(
          (m) => alive && setView(() => m.MapView),
          () => alive && setFailed(true),
        );
      },
      { rootMargin: "200px" },
    );
    seen.observe(el);
    return () => {
      alive = false;
      seen.disconnect();
    };
  }, []);
  if (View) return <View key={props.theme} {...props} />;
  return (
    <div ref={ref} className="map-slot">
      {failed && <p className="map-failed">Não foi possível carregar o mapa.</p>}
    </div>
  );
}
