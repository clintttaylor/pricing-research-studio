import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Link href="/" className="text-lg font-semibold tracking-tight text-slate-900">
          Pricing Research Studio
        </Link>
        <p className="text-sm text-slate-500">Confidence ranges on every recommended price</p>
      </div>
    </header>
  );
}
