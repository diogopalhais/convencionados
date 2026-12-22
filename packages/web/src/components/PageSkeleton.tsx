/** Esqueleto com a forma da ficha (`split`) e da página de dados: reserva o espaço até os dados chegarem. */
export function PageSkeleton({ split = false }: { split?: boolean }) {
  return (
    <div className={`${split ? "pane provider" : "wrap page"} page-skeleton`} role="status">
      <span className="sr-only">A carregar…</span>
      <div className="skeleton sk-title" aria-hidden="true" />
      <div className="skeleton sk-line" aria-hidden="true" />
      <div className="skeleton sk-highlights" aria-hidden="true" />
      <div className="skeleton sk-panel" aria-hidden="true" />
    </div>
  );
}
