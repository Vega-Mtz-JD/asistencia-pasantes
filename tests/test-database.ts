/** Las pruebas borran datos: solo se permite una base cuyo nombre termine en _test. */
export function assertTestDatabase(url: string | undefined): string {
  const name = url ? new URL(url).pathname.slice(1) : "";
  if (!url || !name.endsWith("_test"))
    throw new Error(`Las pruebas solo corren en una base terminada en _test, no en "${name}".`);
  return url;
}
