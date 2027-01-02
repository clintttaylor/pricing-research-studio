import type { Metadata } from "next";
import Link from "next/link";
import { PortalButton, PricingActions } from "@/components/pricing-actions";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Free, Per-Study, Team, and Agency plans for Van Westendorp, NMS, and Gabor-Granger studies. Bring your own panel. No panel fees.",
};

export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Pricing</h1>
        <p className="mt-3 max-w-3xl text-slate-600">
          Bring your own panel. No panel fees. Every paid study includes Van Westendorp, NMS,
          Gabor-Granger, subgroup cuts, bootstrap confidence ranges, and 8-slide PPTX/PDF decks.
        </p>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-xl font-semibold">Free</h2>
            <p className="mt-2 text-2xl font-semibold">$0</p>
            <p className="mt-3 text-sm text-slate-600">
              BYOP only, 25 real completes, interactive demo sandbox, and the free browser VW/NMS
              calculator up to 2,000 rows with PNG and CSV export. PPTX/PDF decks require a paid study.
            </p>
            <Link href="/signup" className="mt-4 inline-block text-sm text-teal-700 hover:underline">
              Start free
            </Link>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-xl font-semibold">Per-Study</h2>
            <p className="mt-2 text-2xl font-semibold">$149 per study</p>
            <p className="text-sm text-slate-500">$99 Q1 2027 introductory rate</p>
            <p className="mt-3 text-sm text-slate-600">
              All 3 methods, subgroup cuts, bootstrap confidence ranges, 0% BYOP markup, and 8-slide
              PPTX/PDF decks. Read-only share links stay on Team and Agency.
            </p>
            <PricingActions plan="per_study" label="Buy a study" />
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-xl font-semibold">Team</h2>
            <p className="mt-2 text-2xl font-semibold">$199/mo or $1,990/yr</p>
            <p className="text-sm text-slate-500">Q1 2027 intro $149/mo with 12-month lock, or $1,490/yr for Year 1</p>
            <p className="mt-3 text-sm text-slate-600">5 seats, unlimited studies, read-only share links, 0% BYOP markup.</p>
            <PricingActions plan="team_month" label="Start Team monthly" />
            <PricingActions plan="team_year" label="Start Team yearly" />
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-xl font-semibold">Agency</h2>
            <p className="mt-2 text-2xl font-semibold">$449/mo or $4,490/yr</p>
            <p className="text-sm text-slate-500">Q1 2027 intro $349/mo with 12-month lock, or $3,490/yr for Year 1</p>
            <p className="mt-3 text-sm text-slate-600">15 seats, unlimited studies, read-only share links, 0% BYOP markup.</p>
            <PricingActions plan="agency_month" label="Start Agency monthly" />
            <PricingActions plan="agency_year" label="Start Agency yearly" />
          </article>
        </div>
        <div className="mt-8">
          <PortalButton />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
