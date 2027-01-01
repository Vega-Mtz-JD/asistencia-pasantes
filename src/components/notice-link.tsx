import Link from "next/link";

const style = "-m-2 w-fit rounded p-2 text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-current";

export const NoticeLink = () => <Link href="/que-se-guarda" className={style}>Qué se guarda y quién lo ve</Link>;
export const CreditsLink = () => <Link href="/creditos" className={style}>Créditos de las fotos</Link>;
