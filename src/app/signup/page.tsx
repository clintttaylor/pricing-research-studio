"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, displayName }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Could not create the account.");
      return;
    }
    router.push("/studies");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold">Create a workspace</h1>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <input className="w-full rounded-lg border px-3 py-2" placeholder="Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          <input className="w-full rounded-lg border px-3 py-2" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="w-full rounded-lg border px-3 py-2" placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="rounded-lg bg-teal-700 px-4 py-2 text-white" type="submit">
            Create account
          </button>
        </form>
        <p className="mt-4 text-sm">
          Already have an account? <Link href="/login" className="text-teal-700">Sign in</Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
