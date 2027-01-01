import Link from "next/link";

/** Va sobre el cielo. */
export function NoticeLink() {
  return (
    <Link href="/que-se-guarda"
      className="-m-2 w-fit rounded p-2 text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-[#ffd68a]">
      Qué se guarda y quién lo ve
    </Link>
  );
}
