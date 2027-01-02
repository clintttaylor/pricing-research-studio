"use client";

import { useEffect, useMemo, useState } from "react";
import { DownloadButton } from "@/components/download-button";
import { GgChart, NmsChart, VwChart } from "@/components/results-charts";
import { formatPrice } from "@/lib/copy/survey";
import { CONFIDENCE_FOOTNOTE, DIVERGENCE_CALLOUT, RESULT_LABELS } from "@/lib/results/copy";
import type { StudyResultsPayload } from "@/lib/results/analyze-study";

export function ResultsExplorer({
  studyId,
  shareToken,
  readOnly = false,
  canShare = false,
  canDeck = false,
}: {
  studyId?: string;
  shareToken?: string;
  readOnly?: boolean;
  canShare?: boolean;
  canDeck?: boolean;
}) {
  const [payload, setPayload] = useState<StudyResultsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [excludeOutliers, setExcludeOutliers] = useState(false);
  const [ci95, setCi95] = useState(false);
  const [narrower, setNarrower] = useState(false);
  const [ggSmooth, setGgSmooth] = useState(false);
  const [subgroup, setSubgroup] = useState("");
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (excludeOutliers) params.set("excludeOutliers", "1");
    if (ci95) params.set("ci", "95");
    if (narrower) params.set("convention", "narrower");
    if (ggSmooth) params.set("ggSmooth", "1");
    if (subgroup) {
      const [questionId, optionId] = subgroup.split(":");
      params.set("subgroupQuestionId", questionId);
      params.set("subgroupOptionId", optionId);
    }
    return params.toString();
  }, [excludeOutliers, ci95, narrower, ggSmooth, subgroup]);

  useEffect(() => {
    const endpoint = shareToken
      ? `/api/share/${shareToken}?${query}`
      : `/api/studies/${studyId}/results?${query}`;
    fetch(endpoint)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load results.");
        setPayload(data as StudyResultsPayload);
      })
      .catch((err: Error) => setError(err.message));
  }, [query, shareToken, studyId]);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!payload) return <p className="text-sm text-slate-600">Loading results...</p>;

  const { result, study } = payload;
  const currency = study.currency;
  const rec = result.recommendedPrice;
  const level = result.settings.ciLevel === 0.95 ? "95%" : "90%";

  async function createShare() {
    if (!studyId) return;
    const response = await fetch(`/api/studies/${studyId}/share`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Could not create a share link.");
      return;
    }
    setShareUrl(data.url);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-500">{RESULT_LABELS.recommendedPrice}</p>
        <h2 className="mt-1 text-3xl font-semibold">
          {rec.value == null
            ? result.gaborGranger?.revenueMaximizingPriceNote ?? "Not estimable"
            : formatPrice(rec.value, currency)}
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          {rec.ci90
            ? `${level} confidence range: ${formatPrice(rec.ci90[0], currency)} to ${formatPrice(rec.ci90[1], currency)}`
            : "Confidence range withheld"}
        </p>
        {rec.ggCrosscheckPrice != null ? (
          <p className="mt-2 text-sm text-slate-600">
            Gabor-Granger cross-check: {formatPrice(rec.ggCrosscheckPrice, currency)}
          </p>
        ) : null}
        {rec.guardrailPmc != null && rec.guardrailPme != null ? (
          <p className="mt-1 text-sm text-slate-600">
            VW guardrail {formatPrice(rec.guardrailPmc, currency)} to {formatPrice(rec.guardrailPme, currency)}
          </p>
        ) : null}
        {rec.optimalTrialPrice != null ? (
          <p className="mt-1 text-sm text-slate-600">
            {RESULT_LABELS.nmsOptimalTrial}: {formatPrice(rec.optimalTrialPrice, currency)}
          </p>
        ) : null}
        {rec.idp != null ? (
          <p className="mt-1 text-sm text-slate-600">
            {RESULT_LABELS.idp}: {formatPrice(rec.idp, currency)}
          </p>
        ) : null}
        {result.flags.divergenceWarning ? (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{DIVERGENCE_CALLOUT}</p>
        ) : null}
        {result.nms?.revenuePlateau ? (
          <p className="mt-2 text-sm text-slate-700">
            Revenue is within 1% of its peak from {formatPrice(result.nms.revenuePlateau.from, currency)} to{" "}
            {formatPrice(result.nms.revenuePlateau.to, currency)}. This is a revenue plateau.
          </p>
        ) : null}
        {result.bootstrap?.bimodalRevenueNote ? (
          <p className="mt-2 text-sm text-slate-700">{result.bootstrap.bimodalRevenueNote}</p>
        ) : null}
        {result.gaborGranger?.edgeOfRangeWarning ? (
          <p className="mt-2 text-sm text-amber-800">{result.gaborGranger.edgeOfRangeWarning}</p>
        ) : null}
        {result.lowSampleWarning ? <p className="mt-2 text-sm text-amber-800">{result.lowSampleWarning}</p> : null}
        <p className="mt-3 text-xs text-slate-500">{CONFIDENCE_FOOTNOTE}</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-medium">Data quality and subgroup controls</h3>
        <p className="mt-2 text-sm text-slate-600">
          Valid N: {payload.qcDetail.validN}. Excluded out-of-order: {payload.qcDetail.excludedOutOfOrder}.
          Soft-flagged speeders (&lt;0.35x median): {payload.qcDetail.softFlaggedSpeeders}. Soft-flagged
          log-outliers: {payload.qcDetail.softFlaggedOutliers}.
        </p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={excludeOutliers} onChange={(e) => setExcludeOutliers(e.target.checked)} />
            Exclude flagged outliers
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={ci95} onChange={(e) => setCi95(e.target.checked)} />
            Show 95% confidence ranges
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={narrower} onChange={(e) => setNarrower(e.target.checked)} />
            Narrower acceptable range
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={ggSmooth} onChange={(e) => setGgSmooth(e.target.checked)} />
            Smoothed (monotonic) demand
          </label>
        </div>
        {study.subgroupQuestions.length > 0 ? (
          <label className="mt-3 block text-sm">
            Subgroup
            <select className="mt-1 w-full rounded-lg border px-3 py-2" value={subgroup} onChange={(e) => setSubgroup(e.target.value)}>
              <option value="">All respondents</option>
              {study.subgroupQuestions.flatMap((question) =>
                question.options.map((option) => (
                  <option key={`${question.id}:${option.id}`} value={`${question.id}:${option.id}`}>
                    {question.prompt}: {option.label}
                  </option>
                )),
              )}
            </select>
          </label>
        ) : null}
        {excludeOutliers ? (
          <p className="mt-2 text-sm text-slate-600">Excludes {payload.qcDetail.softFlaggedOutliers} flagged outliers</p>
        ) : (
          <p className="mt-2 text-sm text-slate-600">Clean view keeps soft-flagged respondents. Toggle to compare without flagged outliers.</p>
        )}
        {result.cleanVsRaw ? (
          <p className="mt-2 text-xs text-slate-500">
            Raw OPP {result.cleanVsRaw.opp ?? "n/a"}; cleaned OPP {result.vanWestendorp?.opp.value ?? "n/a"}.
          </p>
        ) : null}
      </section>

      <VwChart result={result} />
      <NmsChart result={result} />
      <GgChart result={result} />

      {payload.subgroups.length > 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-medium">Subgroup cuts</h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-700">
            {payload.subgroups.map((cut) => (
              <li key={`${cut.questionId}:${cut.optionId}`}>
                {cut.label}: N = {cut.n}. {cut.notice ?? "Normal display."}{" "}
                {cut.result?.recommendedPrice.value != null
                  ? formatPrice(cut.result.recommendedPrice.value, currency)
                  : cut.display === "hidden"
                    ? "Hidden"
                    : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!readOnly && studyId ? (
        <section className="flex flex-wrap gap-3">
          <a className="rounded-lg border px-3 py-2 text-sm" href={`/api/studies/${studyId}/exports?kind=raw`}>
            Raw CSV
          </a>
          <a className="rounded-lg border px-3 py-2 text-sm" href={`/api/studies/${studyId}/exports?kind=cleaned`}>
            Cleaned CSV
          </a>
          <a className="rounded-lg border px-3 py-2 text-sm" href={`/api/studies/${studyId}/exports?kind=summary`}>
            Summary CSV
          </a>
          <a className="rounded-lg border px-3 py-2 text-sm" href={`/api/studies/${studyId}/exports?kind=qc`}>
            QC CSV
          </a>
          {canDeck ? (
            <>
              <DownloadButton href={`/api/studies/${studyId}/deck?format=pptx&${query}`} label="Download PPTX" filename="executive-deck.pptx" />
              <DownloadButton href={`/api/studies/${studyId}/deck?format=pdf&${query}`} label="Download PDF" filename="executive-deck.pdf" />
            </>
          ) : (
            <p className="text-sm text-slate-600">PPTX and PDF decks require a paid study.</p>
          )}
          {canShare ? (
            <button type="button" className="rounded-lg bg-teal-700 px-3 py-2 text-sm text-white" onClick={createShare}>
              Create read-only share link
            </button>
          ) : (
            <p className="text-sm text-slate-600">Read-only share links are included on Team and Agency.</p>
          )}
          {shareUrl ? <p className="break-all text-sm text-teal-800">{shareUrl}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
