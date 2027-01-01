import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid w-full max-w-5xl gap-4 px-5 py-16 sm:px-10">
      <h1 className="text-4xl font-light">No encontramos esa página</h1>
      <p>Puede que la dirección esté mal escrita o que ya no exista.</p>
      <Link href="/inicio" className="font-semibold text-primary underline underline-offset-4">Volver al inicio</Link>
    </main>
  );
}
