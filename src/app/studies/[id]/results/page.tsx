import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ResultsExplorer } from "@/components/results-explorer";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { canCreateShareLinks, canExportDecks } from "@/lib/billing/plans";
import { readCookieUser } from "@/lib/auth/session";
import { getStudy, isStudyPurchased } from "@/lib/store";

export default async function StudyResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await readCookieUser();
  if (!auth) redirect("/login");
  const { id } = await params;
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) notFound();
  const purchased = await isStudyPurchased(study.id);
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
        <p className="text-sm text-slate-500">
          <Link href={`/studies/${study.id}`} className="text-teal-700">
            {study.title}
          </Link>
        </p>
        <h1 className="mt-2 text-3xl font-semibold">Study results</h1>
        <div className="mt-8">
          <ResultsExplorer
            studyId={study.id}
            canShare={canCreateShareLinks(auth.workspace.plan)}
            canDeck={canExportDecks(auth.workspace.plan, purchased)}
          />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
