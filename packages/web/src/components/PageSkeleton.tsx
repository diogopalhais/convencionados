/** Esqueleto com a forma das páginas de prestador (`split`) e de dados: reserva o espaço até os dados chegarem. */
export function PageSkeleton({ split = false }: { split?: boolean }) {
  const content = (
    <>
      <span className="sr-only">A carregar…</span>
      <div className="prov-head" aria-hidden="true">
        <div className="skeleton sk-line" />
        <div className="skeleton sk-title" />
        <div className="skeleton sk-line wide" />
      </div>
      <div className="skeleton sk-highlights" aria-hidden="true" />
    </>
  );
  if (split)
    return (
      <div className="shell provider page-skeleton" role="status">
        <div className="pane page">
          {content}
          <div className="skeleton sk-panel" aria-hidden="true" />
        </div>
        <div className="stage" aria-hidden="true" />
      </div>
    );
  return (
    <div className="wrap page page-skeleton" role="status">
      {content}
      <div className="detail" aria-hidden="true">
        <div className="skeleton sk-panel" />
        <div className="skeleton sk-panel" />
      </div>
    </div>
  );
}
