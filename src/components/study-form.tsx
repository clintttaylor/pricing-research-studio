"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BYOP_PROVIDERS,
  BYOP_PROVIDER_LABELS,
  bilendiRedirects,
  defaultByop,
  prolificCompleteUrl,
  providerPreset,
  type ByopConfig,
  type ByopProvider,
} from "@/lib/byop";
import { defaultLadder } from "@/lib/studies/validate";

const MODES = [
  ["van_westendorp", "Van Westendorp"],
  ["van_westendorp_nms", "Van Westendorp + NMS"],
  ["gabor_granger", "Gabor-Granger"],
  ["combined_vw_nms_gg", "Combined VW + NMS + GG"],
] as const;

export function StudyForm({
  studyId,
  initial,
}: {
  studyId?: string;
  initial?: Record<string, unknown>;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(String(initial?.title ?? ""));
  const [mode, setMode] = useState(String(initial?.mode ?? "van_westendorp_nms"));
  const [conceptTitle, setConceptTitle] = useState(
    String((initial?.productConcept as { title?: string } | undefined)?.title ?? ""),
  );
  const [summary, setSummary] = useState(
    String((initial?.productConcept as { summary?: string } | undefined)?.summary ?? ""),
  );
  const [currency, setCurrency] = useState(String(initial?.currency ?? "USD"));
  const [cadence, setCadence] = useState(String(initial?.billingCadence ?? "per_month"));
  const [ladder, setLadder] = useState(
    Array.isArray(initial?.priceLadder) ? (initial?.priceLadder as number[]).join(", ") : defaultLadder().join(", "),
  );
  const [byop, setByop] = useState<ByopConfig>((initial?.byop as ByopConfig) ?? defaultByop());
  const [prolificCodes, setProlificCodes] = useState({ completed: "", screenout: "", qualityFail: "" });
  const [bilendiToken, setBilendiToken] = useState("");
  const [screenerPrompt, setScreenerPrompt] = useState("");
  const [subgroupPrompt, setSubgroupPrompt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const needsGg = mode === "gabor_granger" || mode === "combined_vw_nms_gg";

  const payload = useMemo(
    () => ({
      title,
      mode,
      productConcept: { title: conceptTitle || title, summary },
      currency,
      billingCadence: cadence,
      priceLadder: needsGg
        ? ladder
            .split(",")
            .map((item) => Number(item.trim()))
            .filter((item) => Number.isFinite(item))
        : null,
      screenerQuestions: screenerPrompt
        ? [
            {
              id: "scr_1",
              prompt: screenerPrompt,
              options: [
                { id: "yes", label: "Yes" },
                { id: "no", label: "No", disqualify: true },
              ],
            },
          ]
        : initial?.screenerQuestions ?? [],
      subgroupQuestions: subgroupPrompt
        ? [
            {
              id: "sub_1",
              prompt: subgroupPrompt,
              options: [
                { id: "a", label: "Group A" },
                { id: "b", label: "Group B" },
              ],
            },
          ]
        : initial?.subgroupQuestions ?? [],
      byop,
    }),
    [title, mode, conceptTitle, summary, currency, cadence, ladder, needsGg, screenerPrompt, subgroupPrompt, byop, initial],
  );

  async function save() {
    setError(null);
    const response = await fetch(studyId ? `/api/studies/${studyId}` : "/api/studies", {
      method: studyId ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) {
      setError((data.errors ?? [data.error]).join(" "));
      return;
    }
    router.push(`/studies/${data.study.id}`);
    router.refresh();
  }

  function applyProvider(provider: ByopProvider) {
    setByop(providerPreset(provider, byop.staging));
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <label className="block text-sm font-medium">
        Study title
        <input className="mt-1 w-full rounded-lg border px-3 py-2" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="block text-sm font-medium">
        Mode
        <select className="mt-1 w-full rounded-lg border px-3 py-2" value={mode} onChange={(e) => setMode(e.target.value)}>
          {MODES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Product concept title
        <input className="mt-1 w-full rounded-lg border px-3 py-2" value={conceptTitle} onChange={(e) => setConceptTitle(e.target.value)} />
      </label>
      <label className="block text-sm font-medium">
        Concept statement shown to respondents
        <textarea className="mt-1 w-full rounded-lg border px-3 py-2" rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Currency
          <input className="mt-1 w-full rounded-lg border px-3 py-2" value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} />
        </label>
        <label className="block text-sm font-medium">
          Billing cadence
          <select className="mt-1 w-full rounded-lg border px-3 py-2" value={cadence} onChange={(e) => setCadence(e.target.value)}>
            <option value="per_month">Per month</option>
            <option value="per_seat_month">Per seat per month</option>
            <option value="per_year">Per year</option>
            <option value="one_time">One-time</option>
          </select>
        </label>
      </div>
      {needsGg ? (
        <label className="block text-sm font-medium">
          Gabor-Granger price ladder (5 to 9 prices)
          <input className="mt-1 w-full rounded-lg border px-3 py-2" value={ladder} onChange={(e) => setLadder(e.target.value)} />
        </label>
      ) : null}
      <label className="block text-sm font-medium">
        Optional screener prompt (No disqualifies)
        <input className="mt-1 w-full rounded-lg border px-3 py-2" value={screenerPrompt} onChange={(e) => setScreenerPrompt(e.target.value)} />
      </label>
      <label className="block text-sm font-medium">
        Optional subgroup prompt
        <input className="mt-1 w-full rounded-lg border px-3 py-2" value={subgroupPrompt} onChange={(e) => setSubgroupPrompt(e.target.value)} />
      </label>

      <section className="rounded-xl border border-slate-200 p-4">
        <h2 className="font-semibold">Bring your own panel. No panel fees.</h2>
        <label className="mt-3 block text-sm font-medium">
          Provider
          <select
            className="mt-1 w-full rounded-lg border px-3 py-2"
            value={byop.provider}
            onChange={(e) => applyProvider(e.target.value as ByopProvider)}
          >
            {BYOP_PROVIDERS.map((provider) => (
              <option key={provider} value={provider}>
                {BYOP_PROVIDER_LABELS[provider]}
              </option>
            ))}
          </select>
        </label>
        {byop.provider === "purespectrum" ? (
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={byop.staging}
              onChange={(e) => setByop(providerPreset("purespectrum", e.target.checked))}
            />
            Use PureSpectrum staging host
          </label>
        ) : null}
        {byop.provider === "prolific" ? (
          <div className="mt-3 grid gap-2">
            {(["completed", "screenout", "qualityFail"] as const).map((key) => (
              <input
                key={key}
                placeholder={`${key} completion code`}
                className="rounded-lg border px-3 py-2 text-sm"
                value={prolificCodes[key]}
                onChange={(e) => {
                  const next = { ...prolificCodes, [key]: e.target.value };
                  setProlificCodes(next);
                  setByop({
                    ...byop,
                    redirects: {
                      ...byop.redirects,
                      [key]: prolificCompleteUrl(next[key]),
                    },
                  });
                }}
              />
            ))}
          </div>
        ) : null}
        {byop.provider === "bilendi" ? (
          <input
            className="mt-3 w-full rounded-lg border px-3 py-2 text-sm"
            placeholder="Bilendi project token"
            value={bilendiToken}
            onChange={(e) => {
              setBilendiToken(e.target.value);
              setByop({ ...byop, redirects: bilendiRedirects(e.target.value) });
            }}
          />
        ) : null}
        {(["completed", "screenout", "qualityFail", "overQuota", "duplicate"] as const).map((key) => (
          <label key={key} className="mt-3 block text-sm">
            {key} redirect
            <input
              className="mt-1 w-full rounded-lg border px-3 py-2"
              value={byop.redirects[key]}
              onChange={(e) => setByop({ ...byop, redirects: { ...byop.redirects, [key]: e.target.value } })}
            />
          </label>
        ))}
      </section>
      <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-white">
        Save study
      </button>
    </form>
  );
}
