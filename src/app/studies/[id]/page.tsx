import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StudyControls } from "@/components/study-controls";
import { StudyForm } from "@/components/study-form";
import { readCookieUser } from "@/lib/auth/session";
import { byopEntryUrl } from "@/lib/byop";
import { publicSiteOrigin } from "@/lib/site";
import { countRealCompletes, getStudy } from "@/lib/store";

export default async function StudyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await readCookieUser();
  if (!auth) redirect("/login");
  const { id } = await params;
  const study = await getStudy(id);
  if (!study || study.workspaceId !== auth.workspace.id) notFound();
  const realCompletes = await countRealCompletes(study.id);
  const entryUrl = byopEntryUrl(publicSiteOrigin(), study.studyCode, study.byop);
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-sm text-slate-500">
          <Link href="/studies" className="text-teal-700">
            Studies
          </Link>
        </p>
        <h1 className="mt-2 text-3xl font-semibold">{study.title}</h1>
        <p className="mt-2 text-sm text-slate-600">
          Status: {study.status}. Real completes: {realCompletes}
          {auth.workspace.plan === "free" ? " of 25 on the Free tier" : ""}.
        </p>
        <p className="mt-2 break-all text-sm text-slate-600">Entry URL: {entryUrl}</p>
        <div className="mt-6">
          <StudyControls studyId={study.id} status={study.status} studyCode={study.studyCode} />
        </div>
        <p className="mt-4">
          <Link href={`/studies/${study.id}/results`} className="text-sm text-teal-700 hover:underline">
            Open results
          </Link>
        </p>
        {study.status === "draft" || study.status === "paused" ? (
          <div className="mt-8">
            <StudyForm
              studyId={study.id}
              initial={{
                title: study.title,
                mode: study.mode,
                productConcept: study.productConcept,
                currency: study.currency,
                billingCadence: study.billingCadence,
                priceLadder: study.priceLadder,
                screenerQuestions: study.screenerQuestions,
                subgroupQuestions: study.subgroupQuestions,
                byop: study.byop,
              }}
            />
          </div>
        ) : (
          <p className="mt-8 text-sm text-slate-600">Pause the study to edit fielding settings.</p>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
