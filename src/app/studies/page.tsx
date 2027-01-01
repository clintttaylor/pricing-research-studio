import Link from "next/link";
import { redirect } from "next/navigation";
import { BlueprintImportDialog } from "@/components/blueprint-import-dialog";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { readCookieUser } from "@/lib/auth/session";
import { listStudies } from "@/lib/store";

export default async function StudiesPage() {
  const auth = await readCookieUser();
  if (!auth) redirect("/login");
  const studies = await listStudies(auth.workspace.id);
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-semibold">Studies</h1>
          <div className="flex gap-2">
            <BlueprintImportDialog />
            <Link href="/studies/new" className="rounded-lg bg-teal-700 px-3 py-2 text-sm text-white">
              New study
            </Link>
          </div>
        </div>
        <ul className="mt-8 space-y-3">
          {studies.map((study) => (
            <li key={study.id} className="rounded-xl border bg-white p-4">
              <Link href={`/studies/${study.id}`} className="font-medium text-teal-800">
                {study.title}
              </Link>
              <p className="mt-1 text-sm text-slate-600">
                {study.mode} · {study.status} · /s/{study.studyCode}
              </p>
            </li>
          ))}
        </ul>
        {studies.length === 0 ? <p className="mt-8 text-slate-600">No studies yet. Create one or import a blueprint.</p> : null}
      </main>
      <SiteFooter />
    </div>
  );
}
