'use client';
export default function ErrorPage({ reset }: { reset: () => void }) { return <main className="standalone"><h1>No pudimos abrir el espacio.</h1><p>Reintentá en unos segundos.</p><button onClick={reset}>Reintentar</button></main>; }
