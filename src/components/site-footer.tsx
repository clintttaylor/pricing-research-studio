import { FOOTER_ENDORSEMENT } from "@/lib/public-copy";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <p>Pricing Research Studio is a product line of MaxDiff Studio, LLC.</p>
        <p className="flex flex-wrap gap-3">
          <a href="/methodology">Methodology</a>
          <a href="/pricing">Pricing</a>
          <a href="/help">Help</a>
        </p>
        <p>{FOOTER_ENDORSEMENT}</p>
      </div>
    </footer>
  );
}
