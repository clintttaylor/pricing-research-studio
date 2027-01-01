import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  BLANK_DUPLICATE_EXIT_TEXT,
  BLANK_EXIT_TEXT,
  PANEL_GUIDES,
  PANEL_GUIDE_SLUGS,
  panelGuideBySlug,
} from "@/lib/panel-guides";

export function generateStaticParams() {
  return PANEL_GUIDE_SLUGS.map((provider) => ({ provider }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ provider: string }>;
}): Promise<Metadata> {
  const { provider } = await params;
  const guide = panelGuideBySlug(provider);
  if (!guide) return {};
  return { title: guide.seoTitle, description: guide.seoDescription };
}

const EXIT_LABELS = [
  ["completed", "Complete"],
  ["screenout", "Screenout"],
  ["qualityFail", "Quality fail"],
  ["overQuota", "Over quota"],
  ["duplicate", "Duplicate"],
] as const;

export default async function PanelGuidePage({ params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const guide = panelGuideBySlug(provider);
  if (!guide) notFound();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-sm text-slate-500">
          <Link href="/guides/panels" className="text-teal-700 hover:underline">
            Panel setup guides
          </Link>
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">{guide.h1}</h1>
        <p className="mt-4 text-slate-600">{guide.summary}</p>
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Inbound link</h2>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 font-mono text-xs">
            {`https://pricingresearchstudio.com/s/STUDY_CODE?${guide.exampleQuery}`}
          </pre>
        </section>
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Exit redirects</h2>
          <dl className="mt-3 space-y-3">
            {EXIT_LABELS.map(([key, label]) => (
              <div key={key}>
                <dt className="text-sm font-medium">{label}</dt>
                <dd className="mt-1 text-sm text-slate-600">
                  {guide.exits[key] || (key === "duplicate" ? BLANK_DUPLICATE_EXIT_TEXT : BLANK_EXIT_TEXT)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Setup steps</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
            {guide.setupSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
        <section className="mt-8">
          <h2 className="text-lg font-semibold">Troubleshooting</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
            {guide.troubleshooting.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
        <section className="mt-8">
          <h2 className="text-lg font-semibold">FAQ</h2>
          {guide.faqs.map((faq) => (
            <div key={faq.q} className="mt-3">
              <h3 className="text-sm font-semibold">{faq.q}</h3>
              <p className="mt-1 text-sm text-slate-600">{faq.a}</p>
            </div>
          ))}
        </section>
        <ul className="mt-10 grid gap-2 text-sm sm:grid-cols-2">
          {PANEL_GUIDES.filter((item) => item.slug !== guide.slug).map((item) => (
            <li key={item.slug}>
              <Link href={`/guides/panels/${item.slug}`} className="text-teal-700 hover:underline">
                {item.name}
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
