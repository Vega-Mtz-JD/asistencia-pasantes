"use client";

export default function ErrorPage() {
  return (
    <main className="mx-auto grid w-full max-w-5xl content-start gap-4 px-5 py-16 sm:px-10">
      <h1 className="text-4xl font-light">No pudimos mostrar esta página</h1>
      <p>Revisa tu internet y vuelve a intentarlo. Si sigue fallando, avisa al administrador.</p>
      <button
        onClick={() => window.location.reload()}
        className="w-fit rounded-lg bg-primary px-5 py-2.5 font-medium text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        Recargar
      </button>
    </main>
  );
}
