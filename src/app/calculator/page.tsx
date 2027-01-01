import type { Metadata } from "next";
import { CalculatorApp } from "@/components/calculator-app";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Free Van Westendorp pricing calculator",
  description:
    "Paste Van Westendorp answers and get original curves, NMS revenue prices, and 90% bootstrap confidence ranges in your browser. Up to 2,000 rows.",
};

export default function CalculatorPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Free pricing calculator</h1>
        <p className="mt-3 max-w-3xl text-slate-600">
          Paste or upload Van Westendorp answers, with optional Newton-Miller-Smith columns. The calculator
          checks strict price order, draws the original curves, and computes 90% bootstrap confidence ranges
          in your browser. Nothing is sent to the server. Up to 2,000 rows. PNG and CSV export are free.
          PPTX and PDF decks require a paid study.
        </p>
        <div className="mt-8">
          <CalculatorApp />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
