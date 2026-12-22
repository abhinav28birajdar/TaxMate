import Image from "next/image";
import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" aria-label="TaxMate home" className="inline-flex shrink-0 items-center gap-2 text-xl font-bold tracking-tight text-white">
      <Image src="/logo.png" width={36} height={36} priority alt="" className="rounded-lg bg-white" />
      <span>Tax<span className="text-emerald-400">Mate</span></span>
    </Link>
  );
}
