import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Exports and decks",
  description: "Download raw, cleaned, summary, and QC CSV files, plus PPTX and PDF executive decks.",
};

export default function HelpExportsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Exports and decks</h1>
        <ul className="mt-6 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
          <li>Raw CSV keeps every live response, including excluded rows and reason codes.</li>
          <li>Cleaned CSV keeps valid analysis rows after hard exclusions.</li>
          <li>Summary CSV lists recommended prices and confidence ranges.</li>
          <li>QC CSV lists hard exclusions and soft flags with exact counts.</li>
          <li>CSV cells that look like spreadsheet formulas are neutralized. Numeric negatives stay numeric.</li>
          <li>PPTX and PDF decks follow an 8-slide outline and require a paid study.</li>
          <li>Read-only share links are included on Team and Agency.</li>
        </ul>
        <p className="mt-6 text-sm">
          See also <Link href="/help/faq" className="text-teal-700 hover:underline">FAQ</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
