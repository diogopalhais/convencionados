/** Esqueleto com a forma das páginas de prestador e de dados: reserva o espaço até os dados chegarem. */
export function PageSkeleton() {
  return (
    <div className="wrap page provider page-skeleton" role="status">
      <span className="sr-only">A carregar…</span>
      <div className="prov-head" aria-hidden="true">
        <div className="skeleton sk-line" />
        <div className="skeleton sk-title" />
        <div className="skeleton sk-line wide" />
      </div>
      <div className="skeleton sk-highlights" aria-hidden="true" />
      <div className="detail" aria-hidden="true">
        <div className="skeleton sk-panel" />
        <div className="skeleton sk-panel" />
      </div>
    </div>
  );
}
