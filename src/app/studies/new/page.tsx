import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StudyForm } from "@/components/study-form";
import { readCookieUser } from "@/lib/auth/session";

export default async function NewStudyPage() {
  const auth = await readCookieUser();
  if (!auth) redirect("/login");
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold">New study</h1>
        <div className="mt-6">
          <StudyForm />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
