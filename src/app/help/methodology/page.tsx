import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Methodology guide",
  description: "Plain-English guide to recommended prices, acceptable ranges, and confidence ranges.",
};

export default function HelpMethodologyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Methodology guide</h1>
        <p className="mt-4 text-sm leading-6 text-slate-600">
          The recommended price is the number to take to a pricing meeting. Combined and VW+NMS studies
          lead with the NMS Optimal Revenue Price. VW-only studies lead with OPP inside PMC to PME.
          Gabor-Granger-only studies lead with the revenue-maximizing price among the prices tested.
        </p>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          A 90% confidence range answers a practical question: if you surveyed a different group of the
          same size, this price would most likely land in this range. Confidence ranges from 1,000
          bootstrap resamples of respondents.
        </p>
        <p className="mt-6 text-sm">
          Technical formulas, weights, and benchmark counts are on{" "}
          <Link href="/methodology" className="text-teal-700 hover:underline">
            /methodology
          </Link>
          .
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
