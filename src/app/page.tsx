import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-12 px-6 py-16">
        <section className="max-w-3xl">
          <p className="text-sm font-medium uppercase tracking-wide text-teal-700">
            Pricing research for product and insights teams
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
            Find a recommended price, with a confidence range you can take to the board.
          </h1>
          <p className="mt-5 text-lg leading-8 text-slate-600">
            Pricing Research Studio runs Van Westendorp, Newton-Miller-Smith, and Gabor-Granger
            studies in one place. Every headline price includes a 90% bootstrap confidence range,
            an acceptable price band, and a revenue view. Bring Your Own Panel. No panel fees from
            Pricing Research Studio.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/calculator" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white">
              Free pricing calculator
            </Link>
            <Link href="/guides/panels" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium">
              Panel setup guides
            </Link>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Van Westendorp</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Four price questions draw the acceptable range, with exact curve crossings rather
              than rounding to the nearest typed price.
            </p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Newton-Miller-Smith</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Purchase-likelihood answers turn the acceptable range into a trial curve and a
              revenue index, so you can see which price earns the most.
            </p>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold">Gabor-Granger</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              An adaptive yes or no staircase tests a short price ladder and reports the
              revenue-maximizing price among the prices tested.
            </p>
          </article>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h2 className="text-2xl font-semibold">Locked launch pricing</h2>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-sm text-slate-500">Free</dt>
              <dd className="text-xl font-semibold">$0</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Per study</dt>
              <dd className="text-xl font-semibold">$149</dd>
              <p className="text-sm text-slate-500">$99 Q1 2027 introductory rate</p>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Team</dt>
              <dd className="text-xl font-semibold">$199/mo</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Agency</dt>
              <dd className="text-xl font-semibold">$449/mo</dd>
            </div>
          </dl>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
