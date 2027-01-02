import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import benchmark from "@/data/benchmark-results.json";

export const metadata: Metadata = {
  title: "Methodology",
  description:
    "Plain-English and exact specifications for Van Westendorp, Newton-Miller-Smith, Gabor-Granger, QC, and bootstrap confidence ranges, with an independent Python/NumPy benchmark.",
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export default function MethodologyPage() {
  const results = asRecord(benchmark);
  const s1 = asRecord(results.s1);
  const s4 = asRecord(results.s4_qc);
  const s5 = asRecord(results.s5_qc);
  const s6 = asRecord(results.s6_gg);
  const coverage = asRecord(results.coverage);
  const coverage90 = asRecord(coverage.coverage_90);
  const ranAt = typeof results.ran_at === "string" ? results.ran_at : null;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Methodology</h1>
        <p className="mt-4 text-slate-600">
          Pricing Research Studio publishes the exact rules behind every recommended price. A buyer can
          read the plain-English version first. A scientist can check the formulas, defaults, and the
          independent Python/NumPy benchmark.
        </p>
        <p className="mt-3 text-sm">
          <Link href="/help/methodology" className="text-teal-700 hover:underline">
            Plain-English methodology guide
          </Link>
        </p>

        <h2 className="mt-10 text-xl font-semibold">What each method asks</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Van Westendorp asks four prices: too cheap to trust, a bargain, getting expensive, and too
          expensive. Newton-Miller-Smith then asks how likely the person would be to buy at their own
          bargain price and at their own expensive price. Gabor-Granger shows specific prices and asks
          yes or no.
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
          <li>Too Cheap: At what price would the product be so cheap that you would doubt its quality?</li>
          <li>Bargain: At what price would the product be a bargain, a great buy for the money?</li>
          <li>Expensive: At what price would the product start to feel expensive?</li>
          <li>Too Expensive: At what price would the product be so expensive that you would not consider buying it?</li>
        </ul>

        <h2 className="mt-10 text-xl font-semibold">Order rule</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Valid answers must satisfy Too Cheap &lt; Bargain &lt; Expensive &lt; Too Expensive. Ties are
          illogical. The survey blocks an illogical set until the respondent corrects it. Imported rows
          that fail the rule are hard-excluded and counted. Example: Imported 412 rows. Valid: 389.
          Excluded: 23 (incomplete 6, invalid value 2, out of order 15).
        </p>

        <h2 className="mt-10 text-xl font-semibold">Curve convention and interpolation</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          The default chart uses the original Van Westendorp curves: Too Cheap, Not Cheap, Not Expensive,
          and Too Expensive. A labeled advanced option shows the narrower non-inverted range. Crossing
          points use piecewise-linear interpolation:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs">
          p* = g_k - D(g_k) * (g_(k+1) - g_k) / (D(g_(k+1)) - D(g_k))
        </pre>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          If curves cross more than once, the median crossing is shown. The median is the middle crossing
          after sorting, or the average of the two middle crossings when the count is even. R
          pricesensitivitymeter uses the lowest crossing (min). If they never cross, the point is not
          estimable. If PMC is greater than or equal to PME, both values stay visible with a warning.
        </p>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          When two curves touch and stay equal across a stretch of the price grid, only the start and end
          grid points of that flat overlap count. Those two endpoints are averaged to the midpoint.
          Interior grid points on the flat stretch are not counted as extra crossings.
        </p>

        <h2 className="mt-10 text-xl font-semibold">NMS weights</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Default purchase-likelihood weights are conventions used in practice, not proven constants.
          Revenue is an index, never a forecast. When imported rows are allowed to keep tied prices,
          zero-width segments are skipped so the trial curve never divides by zero. Purchase probability
          is 0 below Too Cheap. At a tied Bargain and Expensive price, the trial value is the average of
          the bargain and expensive purchase probabilities.
        </p>
        <table className="mt-3 w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2">Answer</th>
              <th>Default</th>
              <th>OpinionX-style</th>
              <th>Top-weighted</th>
            </tr>
          </thead>
          <tbody>
            <tr><td className="py-1">Definitely would buy</td><td>0.70</td><td>0.80</td><td>0.80</td></tr>
            <tr><td className="py-1">Probably would buy</td><td>0.50</td><td>0.60</td><td>0.50</td></tr>
            <tr><td className="py-1">Might or might not buy</td><td>0.30</td><td>0.40</td><td>0.25</td></tr>
            <tr><td className="py-1">Probably would not buy</td><td>0.10</td><td>0.20</td><td>0.10</td></tr>
            <tr><td className="py-1">Definitely would not buy</td><td>0.00</td><td>0.00</td><td>0.00</td></tr>
          </tbody>
        </table>

        <h2 className="mt-10 text-xl font-semibold">Gabor-Granger</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          The default is an adaptive staircase with a random start in the middle third of the ladder and
          binary Yes/No answers. For a ladder of length K, the 0-indexed start range is floor(K / 3)
          through ceil(2K / 3) - 1. Each staircase step uses the floor midpoint of the remaining open
          interval. Demand at a price is the share whose highest accepted price is at least
          that price. Arc elasticity between adjacent prices is:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs">
          E = ((D2 - D1) / ((D2 + D1) / 2)) / ((P2 - P1) / ((P2 + P1) / 2))
        </pre>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Raw demand is the default. Isotonic smoothing is an optional labeled toggle. Confidence bounds
          for the Revenue-Maximizing Price are shown as exact tested ladder prices. When a percentile
          falls between two tested prices, the lower bound snaps down and the upper bound snaps up.
          Discrete Gabor-Granger coverage uses a conservative rule of at least 90%. If purchase intent is
          0% at every tested price, the Revenue-Maximizing Price is reported as Not estimable (0%
          purchase intent at all tested prices) and no revenue plateau is emitted.
        </p>

        <h2 className="mt-10 text-xl font-semibold">QC checks</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
          <li>Speeder: duration below 0.35x median, computed when at least 30 completes exist. Soft flag.</li>
          <li>Extreme price outlier: log-scale 3.0 IQR fence or 0.5th/99.5th percentile. Soft flag. Applied at N of 30 or more.</li>
          <li>Imported hard exclusions use strict precedence: incomplete, then invalid value, then out of order. Each excluded row is counted once, so the reason counts sum to Total Excluded.</li>
          <li>Out-of-order imported rows: hard exclusion, counted.</li>
          <li>Duplicate respondent ID: later attempt hard-excluded.</li>
          <li>Duplicate fingerprint: subsequent matches only. The first chronological submission stays unflagged.</li>
          <li>Outlier percentiles use Hyndman-Fan Type 7 linear interpolation, matching NumPy method linear and R type 7.</li>
        </ul>

        <h2 className="mt-10 text-xl font-semibold">Bootstrap confidence ranges</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Default settings are B = 1,000 resamples, 90% percentile intervals, and a deterministic seed
          from the SHA-256 of the canonical snapshot. The canonical snapshot is compact UTF-8 JSON with
          recursively sorted object keys, respondents sorted by ID, and prices written as two-decimal
          strings. The first 32 bits of the digest, read as a big-endian unsigned integer, seed
          Mulberry32. If that integer is zero, the seed is 1. The same seed is used in the app, the
          browser calculator worker, and the Python benchmark. Percentiles use Hyndman-Fan Type 7 linear
          interpolation. The 95% range is optional. Executive copy says confidence range. This page uses
          bootstrap percentile confidence interval.
        </p>

        <h2 className="mt-10 text-xl font-semibold">Combined-study order</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Combined studies ask Van Westendorp first, then NMS, then Gabor-Granger. Showing fixed
          Gabor-Granger prices first would anchor the open-ended Van Westendorp answers.
        </p>

        <h2 className="mt-10 text-xl font-semibold">Independent benchmark</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          An independent Python/NumPy script recomputes eight synthetic datasets. Results below are exact
          counts from that script. They are not a general fraud-detection rate.
        </p>
        {ranAt ? (
          <div className="mt-4 space-y-2 text-sm text-slate-700">
            <p>Benchmark date: {ranAt}</p>
            <p>S1 OPP: {String(asRecord(s1.vw_original).opp ?? "pending")}</p>
            <p>S1 NMS Optimal Revenue Price: {String(asRecord(s1.nms).optimal_revenue_price ?? "pending")}</p>
            <p>S4 out-of-order exclusions: {String(s4.excluded_out_of_order ?? "pending")}</p>
            <p>S4 planted outliers soft-flagged: {String(s4.planted_outliers_soft_flagged ?? "pending")}</p>
            <p>S4 unplanted tail respondents flagged: {String(s4.unplanted_tail_respondents_flagged ?? "pending")}</p>
            <p>S5 speeders: {String(s5.speeders_soft_flagged ?? "pending")}</p>
            <p>S6 staircase recovery, 7-price ladder: {String(s6.staircase_recovered_7 ?? "pending")}</p>
            <p>
              90% OPP coverage: {String(coverage90.opp ?? "pending")} of {String(coverage.studies ?? "pending")} simulated studies
            </p>
            <p>
              Download the script at{" "}
              <Link href="/methodology/python_ground_truth.py" className="text-teal-700 hover:underline">
                /methodology/python_ground_truth.py
              </Link>
              .
            </p>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-600">Benchmark results will appear here after the script is run.</p>
        )}

        <h2 className="mt-10 text-xl font-semibold">References</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
          <li>Van Westendorp (1976, ESOMAR)</li>
          <li>Newton, Miller and Smith (1993, AMA ART Forum)</li>
          <li>pricesensitivitymeter documentation</li>
          <li>Gabor and Granger (1966)</li>
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
