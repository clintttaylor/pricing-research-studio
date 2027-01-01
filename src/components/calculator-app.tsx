"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { analyzeCalculatorText, calculatorResultsCsv, type CalculatorResult } from "@/lib/calculator/analyze";

const SAMPLE_ROWS = [
  "too_cheap,bargain,expensive,too_expensive,nms_bargain,nms_expensive",
  ...Array.from({ length: 36 }, (_, index) => {
    const tooCheap = 14 + ((index * 3) % 11);
    const bargain = tooCheap + 8 + (index % 5);
    const expensive = bargain + 10 + (index % 7);
    const tooExpensive = expensive + 14 + (index % 6);
    return `${tooCheap},${bargain},${expensive},${tooExpensive},${1 + (index % 3)},${2 + (index % 3)}`;
  }),
].join("\n");

export function CalculatorApp() {
  const [text, setText] = useState(SAMPLE_ROWS);
  const [result, setResult] = useState<CalculatorResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const worker = new Worker(new URL("../lib/calculator/analyze.worker.ts", import.meta.url), { type: "module" });
      const next = await new Promise<CalculatorResult>((resolve, reject) => {
        worker.onmessage = (event) => resolve(event.data as CalculatorResult);
        worker.onerror = () => reject(new Error("worker"));
        worker.postMessage({ text });
      });
      worker.terminate();
      setResult(next);
    } catch {
      setResult(analyzeCalculatorText(text));
    } finally {
      setBusy(false);
    }
  }

  const chart = useMemo(() => {
    const vw = result?.vanWestendorp;
    if (!vw || vw.grid.length === 0) return null;
    const width = 640;
    const height = 340;
    const min = vw.grid[0];
    const max = vw.grid[vw.grid.length - 1];
    const x = (price: number) => 48 + ((price - min) / Math.max(max - min, 1)) * (width - 72);
    const y = (share: number) => 24 + (1 - share) * (height - 96);
    const path = (values: number[]) =>
      values.map((value, index) => `${index === 0 ? "M" : "L"} ${x(vw.grid[index])} ${y(value)}`).join(" ");
    return { width, height, path, x, y, vw, min, max };
  }, [result]);

  function download(filename: string, content: string, type: string) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadPng() {
    const svg = chartRef.current?.querySelector("svg");
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const image = new Image();
    const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("png"));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 280;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const pngUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = pngUrl;
      link.download = "van-westendorp-chart.png";
      link.click();
      URL.revokeObjectURL(pngUrl);
    });
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <label className="block text-sm font-medium">
        Paste CSV or spreadsheet rows
        <textarea
          className="mt-2 h-40 w-full rounded-lg border p-3 font-mono text-xs"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="rounded-lg border px-3 py-2 text-sm">
          Upload CSV
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            className="hidden"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setText(await file.text());
            }}
          />
        </label>
        <button type="button" onClick={run} disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2 text-sm text-white">
          {busy ? "Calculating..." : "Calculate"}
        </button>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {result ? (
        <section className="space-y-4">
          <p className="text-sm text-slate-700">{result.parse.summaryText}</p>
          {result.parse.truncated ? <p className="text-sm text-amber-800">Only the first 2,000 rows were used.</p> : null}
          {result.lowSampleWarning ? <p className="text-sm text-amber-800">{result.lowSampleWarning}</p> : null}
          {result.outlierFlags > 0 ? (
            <p className="text-sm text-slate-600">Extreme price outliers flagged: {result.outlierFlags}. They stay in the results.</p>
          ) : null}
          {chart ? (
            <div ref={chartRef} className="overflow-x-auto rounded-xl border bg-white p-3">
              <svg viewBox={`0 0 ${chart.width} ${chart.height}`} className="h-auto w-full">
                <line x1="48" y1={chart.y(0)} x2={chart.width - 24} y2={chart.y(0)} stroke="#cbd5e1" />
                <line x1="48" y1={chart.y(1)} x2="48" y2={chart.y(0)} stroke="#cbd5e1" />
                {[0, 0.5, 1].map((share) => (
                  <g key={share}>
                    <line x1="44" y1={chart.y(share)} x2="48" y2={chart.y(share)} stroke="#94a3b8" />
                    <text x="8" y={chart.y(share) + 4} fontSize="10" fill="#64748b">
                      {Math.round(share * 100)}%
                    </text>
                  </g>
                ))}
                {[0, 0.5, 1].map((fraction) => {
                  const price = chart.min + (chart.max - chart.min) * fraction;
                  return (
                    <text key={fraction} x={chart.x(price) - 8} y={chart.height - 52} fontSize="10" fill="#64748b">
                      {price.toFixed(0)}
                    </text>
                  );
                })}
                <text x={chart.width / 2 - 12} y={chart.height - 36} fontSize="10" fill="#64748b">
                  Price
                </text>
                <path d={chart.path(chart.vw.curves.tooCheap)} fill="none" stroke="#0f766e" strokeWidth="2" />
                <path d={chart.path(chart.vw.curves.notCheap)} fill="none" stroke="#0369a1" strokeWidth="2" />
                <path d={chart.path(chart.vw.curves.notExpensive)} fill="none" stroke="#b45309" strokeWidth="2" />
                <path d={chart.path(chart.vw.curves.tooExpensive)} fill="none" stroke="#be123c" strokeWidth="2" />
                {(
                  [
                    ["PMC", chart.vw.pmc.value, "#0f766e"],
                    ["PME", chart.vw.pme.value, "#be123c"],
                    ["OPP", chart.vw.opp.value, "#334155"],
                    ["IDP", chart.vw.idp.value, "#7c3aed"],
                  ] as const
                ).map(([label, value, color]) =>
                  value == null ? null : (
                    <g key={label}>
                      <line x1={chart.x(value)} y1={chart.y(1)} x2={chart.x(value)} y2={chart.y(0)} stroke={color} strokeDasharray="3 3" />
                      <text
                        x={label === "IDP" || label === "PME" ? chart.x(value) - 22 : chart.x(value) + 4}
                        y={chart.y(1) + 12 + (label === "IDP" ? 12 : 0)}
                        fontSize="10"
                        fill={color}
                        stroke="#ffffff"
                        strokeWidth="3"
                        paintOrder="stroke"
                      >
                        {label}
                      </text>
                    </g>
                  ),
                )}
                <g fontSize="11">
                  <text x="56" y={chart.height - 14} fill="#0f766e">
                    Too Cheap
                  </text>
                  <text x="140" y={chart.height - 14} fill="#0369a1">
                    Not Cheap
                  </text>
                  <text x="220" y={chart.height - 14} fill="#b45309">
                    Not Expensive
                  </text>
                  <text x="330" y={chart.height - 14} fill="#be123c">
                    Too Expensive
                  </text>
                </g>
              </svg>
            </div>
          ) : null}
          {result.vanWestendorp ? (
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="py-2">Metric</th>
                  <th>Value</th>
                  <th>90% confidence range</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["PMC", result.vanWestendorp.pmc.value, result.bootstrap?.pmc],
                    ["PME", result.vanWestendorp.pme.value, result.bootstrap?.pme],
                    ["OPP", result.vanWestendorp.opp.value, result.bootstrap?.opp],
                    ["IDP", result.vanWestendorp.idp.value, result.bootstrap?.idp],
                    ["NMS Optimal Trial Price", result.nms?.optimalTrialPrice ?? null, result.bootstrap?.nmsOptimalTrialPrice],
                    ["NMS Optimal Revenue Price", result.nms?.optimalRevenuePrice ?? null, result.bootstrap?.nmsOptimalRevenuePrice],
                  ] as const
                ).map(([label, value, interval]) => (
                  <tr key={label} className="border-t">
                    <td className="py-2">{label}</td>
                    <td>{value == null ? "Not estimable" : value.toFixed(2)}</td>
                    <td>
                      {interval && !interval.suppressed && interval.low != null && interval.high != null
                        ? `${interval.low.toFixed(2)} to ${interval.high.toFixed(2)}`
                        : "Not shown"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          <p className="text-xs text-slate-500">Confidence ranges from 1,000 bootstrap resamples of respondents.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={downloadPng}>
              Export PNG chart
            </button>
            <button
              type="button"
              className="rounded-lg border px-3 py-2 text-sm"
              onClick={() => download("pricing-calculator-results.csv", calculatorResultsCsv(result), "text/csv")}
            >
              Export CSV results
            </button>
          </div>
        </section>
      ) : null}
      <section className="rounded-2xl border border-teal-100 bg-teal-50 p-5">
        <h2 className="text-lg font-semibold">Run a full study with executive decks</h2>
        <p className="mt-2 text-sm text-slate-700">
          The free calculator stays in your browser. A full Pricing Research Studio study adds BYOP fielding,
          Gabor-Granger, subgroup cuts, and PPTX or PDF executive decks.
        </p>
        <Link href="/signup" className="mt-4 inline-flex rounded-lg bg-teal-700 px-4 py-2 text-sm text-white">
          Start a full BYOP study
        </Link>
      </section>
    </div>
  );
}
