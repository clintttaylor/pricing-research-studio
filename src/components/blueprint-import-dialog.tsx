"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function BlueprintImportDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function importBlueprint() {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setError("Paste a valid JSON Study Blueprint.");
      return;
    }
    const response = await fetch("/api/studies/import-blueprint", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ blueprint: parsed }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError((data.errors ?? [data.error]).join(" "));
      return;
    }
    router.push(`/studies/${data.study.id}`);
  }

  return (
    <div>
      <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => setOpen(true)}>
        Import Study Blueprint
      </button>
      {open ? (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-lg">
            <h2 className="text-lg font-semibold">Import Study Blueprint v1</h2>
            <p className="mt-2 text-sm text-slate-600">
              Paste a sanitized JSON blueprint from MaxDiff Studio or ChoiceBased Studio.
            </p>
            <textarea
              className="mt-3 h-48 w-full rounded-lg border p-2 font-mono text-xs"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className="rounded-lg bg-teal-700 px-3 py-2 text-sm text-white" onClick={importBlueprint}>
                Import
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
