export function LoadingScreen() {
  return (
    <main className="loading-page" role="status" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <span className="loading-spinner" aria-hidden="true">
        {Array.from({ length: 12 }, (_, index) => (
          <span className="loading-spinner__segment" key={index} />
        ))}
      </span>
    </main>
  );
}
