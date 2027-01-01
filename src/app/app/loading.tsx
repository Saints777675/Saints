export default function Loading() {
  return <div className="workspace-loading" role="status" aria-live="polite">
    <p>Carregando seção…</p>
    <div className="workspace-loading-bar" aria-hidden="true" />
    <div className="workspace-loading-bar" aria-hidden="true" />
    <div className="workspace-loading-bar" aria-hidden="true" />
  </div>;
}
