"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SignOutButton } from "./sign-out-button";

export function SiteHeader() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (response) => {
        const data = (await response.json()) as { user?: unknown };
        setSignedIn(Boolean(data.user));
      })
      .catch(() => setSignedIn(false));
  }, []);

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <Link href="/" className="text-lg font-semibold tracking-tight text-slate-900">
          Pricing Research Studio
        </Link>
        <nav className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
          <Link href="/calculator" className="hover:text-slate-900">
            Calculator
          </Link>
          <Link href="/methodology" className="hover:text-slate-900">
            Methodology
          </Link>
          <Link href="/pricing" className="hover:text-slate-900">
            Pricing
          </Link>
          <Link href="/help" className="hover:text-slate-900">
            Help
          </Link>
          <Link href="/guides/panels" className="hover:text-slate-900">
            Panel guides
          </Link>
          <Link href="/studies" className="hover:text-slate-900">
            Studies
          </Link>
          {signedIn ? (
            <SignOutButton />
          ) : (
            <Link href="/login" className="hover:text-slate-900">
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
