"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function StudyControls({
  studyId,
  status,
  studyCode,
}: {
  studyId: string;
  status: string;
  studyCode: string;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function setStatus(action: string) {
    setError(null);
    const response = await fetch(`/api/studies/${studyId}/status`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Could not update status.");
      return;
    }
    router.refresh();
  }

  async function runPreview() {
    const response = await fetch(`/api/studies/${studyId}/byop/preview`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ respondentId: "TEST_12345" }),
    });
    const data = await response.json();
    setPreview(JSON.stringify(data, null, 2));
  }

  return (
    <div className="space-y-4">
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {status === "draft" || status === "paused" ? (
          <button type="button" className="rounded-lg bg-teal-700 px-3 py-2 text-sm text-white" onClick={() => setStatus(status === "paused" ? "resume" : "live")}>
            {status === "paused" ? "Resume" : "Live"}
          </button>
        ) : null}
        {status === "fielding" ? (
          <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => setStatus("pause")}>
            Pause
          </button>
        ) : null}
        {status !== "closed" ? (
          <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => setStatus("close")}>
            Close
          </button>
        ) : null}
        <a className="rounded-lg border px-3 py-2 text-sm" href={`/s/${studyCode}?test=1`}>
          Open test survey
        </a>
        <a className="rounded-lg border px-3 py-2 text-sm" href={`/api/studies/${studyId}/reconciliation`}>
          Reconciliation CSV
        </a>
        <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={runPreview}>
          Preview 5 exits
        </button>
      </div>
      {preview ? <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs">{preview}</pre> : null}
    </div>
  );
}
