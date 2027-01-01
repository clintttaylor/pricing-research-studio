import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { PANEL_GUIDES } from "@/lib/panel-guides";

export const metadata: Metadata = {
  title: "Bring your own panel",
  description: "Bring your own panel. No panel fees. Entry URLs, five disposition redirects, and provider setup guides.",
};

export default function HelpByopPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Bring your own panel. No panel fees.</h1>
        <p className="mt-4 text-slate-600">
          Send respondents from a panel you already use, or from your own list. Pricing Research Studio
          gives you one entry link and five standard end-of-survey redirects. There are no panel fees.
        </p>
        <h2 className="mt-8 text-xl font-semibold">Entry URL</h2>
        <pre className="mt-3 rounded-lg bg-slate-50 p-3 font-mono text-xs">
          https://pricingresearchstudio.com/s/STUDY_CODE?rid=&#123;RID&#125;
        </pre>
        <h2 className="mt-8 text-xl font-semibold">Five dispositions</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
          <li>Completed: the respondent submitted the survey.</li>
          <li>Screenout: the respondent failed a screener.</li>
          <li>Quality Fail: a hard quality rule you enabled rejected the response. Speeders and soft flags do not trigger Quality Fail by default.</li>
          <li>Over Quota: the study or Free tier complete cap is full.</li>
          <li>Duplicate: the respondent ID already finished. If Duplicate is blank, the Screenout URL is used.</li>
        </ul>
        <h2 className="mt-8 text-xl font-semibold">Provider guides</h2>
        <ul className="mt-3 space-y-2 text-sm">
          <li>
            <Link href="/guides/panels" className="text-teal-700 hover:underline">
              All panel setup guides
            </Link>
          </li>
          {PANEL_GUIDES.map((guide) => (
            <li key={guide.slug}>
              <Link href={`/guides/panels/${guide.slug}`} className="text-teal-700 hover:underline">
                {guide.name}
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
