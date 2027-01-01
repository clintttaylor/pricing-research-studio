"use client";

import { useEffect, useMemo, useState } from "react";
import { NMS_SCALE, SURVEY_COPY, formatPrice } from "@/lib/copy/survey";
import { validateVwDraft, type VwDraft } from "@/lib/survey/order-validation";
import type { StaircaseState } from "@/lib/pricing/gabor-granger";

interface PublicStudy {
  studyCode: string;
  title: string;
  mode: string;
  status: string;
  currency: string;
  cadence: string;
  product: string;
  concept: string;
  screeners: Array<{ id: string; prompt: string; options: Array<{ id: string; label: string }> }>;
  subgroups: Array<{ id: string; prompt: string; options: Array<{ id: string; label: string }> }>;
  priceLadder: number[] | null;
  questions: { tooCheap: string; bargain: string; expensive: string; tooExpensive: string };
}

interface SessionView {
  currentStep: string;
  status: string;
  isTest: boolean;
  tooCheap: number | null;
  bargain: number | null;
  expensive: number | null;
  tooExpensive: number | null;
  ggState: StaircaseState | null;
  answers: Record<string, unknown>;
  byopRedirectUrl: string | null;
  previewRedirectUrl?: string | null;
  disposition?: string | null;
}

const emptyDraft: VwDraft = { tooCheap: "", bargain: "", expensive: "", tooExpensive: "" };

export function SurveyRunner({ studyCode }: { studyCode: string }) {
  const [study, setStudy] = useState<PublicStudy | null>(null);
  const [session, setSession] = useState<SessionView | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<VwDraft>(emptyDraft);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);

  const search = typeof window === "undefined" ? "" : window.location.search;
  const test = useMemo(() => new URLSearchParams(search).get("test") === "1", [search]);

  useEffect(() => {
    let cancelled = false;
    async function start() {
      const response = await fetch("/api/survey/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studyCode, search: window.location.search, test }),
      });
      const data = await response.json();
      if (cancelled) return;
      if (!response.ok) {
        if (data.redirectUrl) {
          window.location.href = data.redirectUrl;
          return;
        }
        setError(data.error ?? "This survey is not available.");
        return;
      }
      setStudy(data.study);
      setSession(data.session);
      setToken(data.sessionToken);
    }
    start().catch(() => setError("The survey could not be started."));
    return () => {
      cancelled = true;
    };
  }, [studyCode, test]);

  const vwErrors = study ? validateVwDraft(draft, study.currency) : null;

  async function advance(action: string, payload?: Record<string, unknown>) {
    if (!token) return;
    setBusy(true);
    setError(null);
    const response = await fetch("/api/survey/advance", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionToken: token, action, payload }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "Please check your answers.");
      return;
    }
    setSession(data.session);
    if (data.session.byopRedirectUrl && data.session.status !== "in_progress" && !data.session.isTest) {
      window.location.href = data.session.byopRedirectUrl;
    }
  }

  if (error && !study) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-[375px] px-4 py-10">
        <p className="text-base text-slate-700">{error}</p>
      </main>
    );
  }
  if (!study || !session) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-[375px] px-4 py-10">
        <p className="text-base text-slate-600">Loading survey...</p>
      </main>
    );
  }

  const step = session.currentStep;
  const priceHint = `Enter a price in ${study.currency} ${study.cadence}.`;

  return (
    <main className="mx-auto min-h-screen w-full max-w-[375px] bg-white px-4 py-6 pb-20">
      {session.isTest ? (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Test session. Answers are isolated from real results.
        </p>
      ) : null}
      {error ? <p className="mb-4 text-sm text-red-700">{error}</p> : null}

      {step === "welcome" ? (
        <section>
          <h1 className="text-2xl font-semibold text-slate-950">{study.title}</h1>
          <p className="mt-4 text-base leading-7 text-slate-700">{study.concept}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => advance("begin")}
            className="mt-8 min-h-11 w-full rounded-xl bg-teal-700 px-4 py-3 text-base font-medium text-white"
          >
            Start
          </button>
        </section>
      ) : null}

      {step === "screener" ? (
        <ScreenerStep study={study} session={session} busy={busy} onAnswer={advance} />
      ) : null}

      {step === "vw" ? (
        <section>
          <h1 className="text-xl font-semibold">Price questions</h1>
          {(
            [
              ["tooCheap", study.questions.tooCheap],
              ["bargain", study.questions.bargain],
              ["expensive", study.questions.expensive],
              ["tooExpensive", study.questions.tooExpensive],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="mt-5 block">
              <span className="text-sm font-medium text-slate-800">{label}</span>
              <span className="mt-1 block text-xs text-slate-500">{priceHint}</span>
              <span className="mt-2 flex min-h-11 items-center rounded-xl border border-slate-300 px-3">
                <span className="mr-2 text-slate-500">{study.currency}</span>
                <input
                  inputMode="decimal"
                  value={draft[field]}
                  onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}
                  onBlur={() => setTouched({ ...touched, [field]: true })}
                  className="min-h-11 w-full bg-transparent text-base outline-none"
                />
              </span>
              {touched[field] && vwErrors?.[field] ? (
                <span className="mt-1 block text-sm text-red-700">{vwErrors[field]}</span>
              ) : null}
            </label>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTouched({ tooCheap: true, bargain: true, expensive: true, tooExpensive: true });
              if (vwErrors && Object.values(vwErrors).some(Boolean)) return;
              advance("vw", { ...draft });
            }}
            className="mt-8 min-h-11 w-full rounded-xl bg-teal-700 px-4 py-3 text-base font-medium text-white"
          >
            Next
          </button>
        </section>
      ) : null}

      {step === "nms_bargain" || step === "nms_expensive" ? (
        <section>
          <h1 className="text-xl font-semibold">
            {step === "nms_bargain"
              ? SURVEY_COPY.nmsBargain(
                  study.product,
                  formatPrice(session.bargain ?? 0, study.currency),
                  study.cadence,
                )
              : SURVEY_COPY.nmsExpensive(
                  study.product,
                  formatPrice(session.expensive ?? 0, study.currency),
                  study.cadence,
                )}
          </h1>
          <div className="mt-6 grid gap-3">
            {NMS_SCALE.map((item) => (
              <button
                key={item.value}
                type="button"
                disabled={busy}
                onClick={() =>
                  advance("nms", { which: step === "nms_bargain" ? "bargain" : "expensive", intent: item.value })
                }
                className="min-h-11 rounded-xl border border-slate-300 px-4 py-3 text-left text-base"
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {step === "gg_transition" ? (
        <section>
          <h1 className="text-xl font-semibold">{SURVEY_COPY.ggTransition}</h1>
          <button
            type="button"
            disabled={busy}
            onClick={() => advance("gg_continue")}
            className="mt-8 min-h-11 w-full rounded-xl bg-teal-700 px-4 py-3 text-base font-medium text-white"
          >
            Continue
          </button>
        </section>
      ) : null}

      {step === "gg" && session.ggState && study.priceLadder ? (
        <section>
          <h1 className="text-xl font-semibold">
            {SURVEY_COPY.ggQuestion(
              study.product,
              formatPrice(study.priceLadder[session.ggState.current - 1], study.currency),
              study.cadence,
            )}
          </h1>
          <div className="mt-8 grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => advance("gg", { yes: true })}
              className="min-h-11 rounded-xl bg-teal-700 px-4 py-3 text-base font-medium text-white"
            >
              Yes
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => advance("gg", { yes: false })}
              className="min-h-11 rounded-xl border border-slate-300 px-4 py-3 text-base font-medium"
            >
              No
            </button>
          </div>
        </section>
      ) : null}

      {step === "subgroup" ? (
        <ScreenerStep
          study={{ ...study, screeners: study.subgroups }}
          session={session}
          busy={busy}
          onAnswer={(action, payload) => advance("subgroup", payload)}
          prefix="subgroup"
        />
      ) : null}

      {step === "complete" && session.status === "in_progress" ? (
        <section>
          <h1 className="text-xl font-semibold">Thank you</h1>
          <p className="mt-3 text-base text-slate-700">Submit your answers to finish.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => advance("complete")}
            className="mt-8 min-h-11 w-full rounded-xl bg-teal-700 px-4 py-3 text-base font-medium text-white"
          >
            Submit
          </button>
        </section>
      ) : null}

      {session.status !== "in_progress" ? (
        <section>
          <h1 className="text-xl font-semibold">Thank you</h1>
          <p className="mt-3 text-base text-slate-700">
            {session.isTest
              ? "This test session is complete and was not counted as a real response."
              : "Your answers have been recorded."}
          </p>
          {session.isTest && session.previewRedirectUrl ? (
            <p className="mt-3 break-all text-sm text-slate-600">
              Test return URL (not opened automatically): {String(session.previewRedirectUrl)}
            </p>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}

function ScreenerStep({
  study,
  session,
  busy,
  onAnswer,
  prefix = "screener",
}: {
  study: { screeners: Array<{ id: string; prompt: string; options: Array<{ id: string; label: string }> }> };
  session: SessionView;
  busy: boolean;
  onAnswer: (action: string, payload?: Record<string, unknown>) => void;
  prefix?: string;
}) {
  const question = study.screeners.find((item) => session.answers[`${prefix}:${item.id}`] == null) ?? study.screeners[0];
  if (!question) return null;
  return (
    <section>
      <h1 className="text-xl font-semibold">{question.prompt}</h1>
      <div className="mt-6 grid gap-3">
        {question.options.map((option) => (
          <button
            key={option.id}
            type="button"
            disabled={busy}
            onClick={() => onAnswer(prefix, { questionId: question.id, optionId: option.id })}
            className="min-h-11 rounded-xl border border-slate-300 px-4 py-3 text-left text-base"
          >
            {option.label}
          </button>
        ))}
      </div>
    </section>
  );
}
