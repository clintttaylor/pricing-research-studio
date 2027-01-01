import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { PANEL_GUIDES } from "@/lib/panel-guides";

export const metadata: Metadata = {
  title: "Panel setup guides",
  description:
    "Bring Your Own Panel setup for Prolific, Cint Exchange, PureSpectrum, Dynata, Toluna, Bilendi, and CloudResearch Connect. No panel fees.",
};

export default function PanelGuidesPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12">
        <p className="text-sm font-medium text-teal-700">Bring your own panel. No panel fees.</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Panel setup guides</h1>
        <p className="mt-4 max-w-3xl text-slate-600">
          Pricing Research Studio fields pricing surveys with the panel you already use. Each study can
          capture the panel respondent id, route the five standard exits, preview the round trip, and
          download a free Reconciliation CSV.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PANEL_GUIDES.map((guide) => (
            <Link
              key={guide.slug}
              href={`/guides/panels/${guide.slug}`}
              className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-teal-300"
            >
              <h2 className="text-lg font-semibold">{guide.name}</h2>
              <p className="mt-2 text-sm text-slate-600">{guide.summary}</p>
            </Link>
          ))}
        </div>
        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Custom panel</h2>
          <p className="mt-2 text-sm text-slate-600">
            Any other panel can use the Custom provider with `?rid=&#123;RID&#125;`. A blank Duplicate exit falls back
            to Screenout. If both are blank, the respondent stays on the thank-you page.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
