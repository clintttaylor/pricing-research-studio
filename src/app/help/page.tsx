import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Help center",
  description: "Guides for getting started, methodology, Bring Your Own Panel, exports, and FAQ.",
};

const ARTICLES = [
  { href: "/help/getting-started", title: "Getting started", summary: "Create a study, field it, and read the recommended price." },
  { href: "/help/methodology", title: "Methodology guide", summary: "Plain-English companion to the technical methodology page." },
  { href: "/help/byop", title: "Bring your own panel", summary: "Entry URLs, five disposition redirects, and provider guides." },
  { href: "/help/exports", title: "Exports and decks", summary: "CSV exports, PPTX and PDF decks, and share links." },
  { href: "/help/faq", title: "FAQ", summary: "Short answers for buyers, researchers, and panel setup." },
];

export default function HelpIndexPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Help center</h1>
        <p className="mt-3 text-slate-600">
          Start here for study setup, methodology, Bring Your Own Panel, and exports.
        </p>
        <ul className="mt-8 space-y-4">
          {ARTICLES.map((article) => (
            <li key={article.href} className="rounded-2xl border border-slate-200 bg-white p-5">
              <Link href={article.href} className="text-lg font-medium text-teal-800 hover:underline">
                {article.title}
              </Link>
              <p className="mt-2 text-sm text-slate-600">{article.summary}</p>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
