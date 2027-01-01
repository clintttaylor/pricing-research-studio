import { notFound } from "next/navigation";
import { ResultsExplorer } from "@/components/results-explorer";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { resolveShareToken } from "@/lib/results/share";

export default async function SharePage({ params }: { params: Promise<{ shareToken: string }> }) {
  const { shareToken } = await params;
  const study = await resolveShareToken(shareToken);
  if (!study) notFound();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
        <p className="text-sm text-slate-500">Read-only stakeholder view</p>
        <h1 className="mt-2 text-3xl font-semibold">{study.title}</h1>
        <div className="mt-8">
          <ResultsExplorer shareToken={shareToken} readOnly />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
