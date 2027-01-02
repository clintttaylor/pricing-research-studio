import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Getting started",
  description: "Create a pricing study, send respondents through Bring Your Own Panel, and read the recommended price.",
};

export default function GettingStartedPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Getting started</h1>
        <ol className="mt-6 list-decimal space-y-3 pl-5 text-sm leading-6 text-slate-600">
          <li>Create an account and open Studies.</li>
          <li>Choose Van Westendorp, NMS, Gabor-Granger, or a combined study.</li>
          <li>Set the product concept, currency, billing cadence, and any subgroup questions.</li>
          <li>Go Live and send respondents to the entry URL. Bring your own panel. No panel fees.</li>
          <li>Open Results to see the recommended price, 90% confidence range, charts, and QC counts.</li>
        </ol>
        <p className="mt-6 text-sm">
          Next: <Link href="/help/methodology" className="text-teal-700 hover:underline">methodology guide</Link>
          {" "}or <Link href="/calculator" className="text-teal-700 hover:underline">free calculator</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
