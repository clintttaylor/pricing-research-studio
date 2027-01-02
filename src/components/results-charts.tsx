"use client";

import { CONFIDENCE_FOOTNOTE } from "@/lib/results/copy";
import type { AnalysisResult } from "@/lib/pricing/types";

function linePath(xs: number[], ys: number[], x: (v: number) => number, y: (v: number) => number): string {
  return xs.map((value, index) => `${index === 0 ? "M" : "L"} ${x(value)} ${y(ys[index])}`).join(" ");
}

export function VwChart({ result }: { result: AnalysisResult }) {
  const vw = result.vanWestendorp;
  if (!vw || vw.grid.length === 0) return null;
  const width = 680;
  const height = 320;
  const min = vw.grid[0];
  const max = vw.grid[vw.grid.length - 1];
  const x = (price: number) => 48 + ((price - min) / Math.max(max - min, 1)) * (width - 72);
  const y = (share: number) => 20 + (1 - share) * (height - 80);
  const series = [
    { key: "Too Cheap", values: vw.curves.tooCheap, color: "#0f766e" },
    { key: "Not Cheap", values: vw.curves.notCheap, color: "#0369a1" },
    { key: "Not Expensive", values: vw.curves.notExpensive, color: "#b45309" },
    { key: "Too Expensive", values: vw.curves.tooExpensive, color: "#be123c" },
  ];
  return (
    <figure className="rounded-2xl border border-slate-200 bg-white p-4">
      <figcaption className="text-sm font-medium">Van Westendorp curves</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full">
        {vw.pmc.value != null && vw.pme.value != null ? (
          <rect
            x={x(vw.pmc.value)}
            y={20}
            width={Math.max(0, x(vw.pme.value) - x(vw.pmc.value))}
            height={height - 80}
            fill="#ccfbf1"
            opacity={0.7}
          />
        ) : null}
        {series.map((item) => (
          <path key={item.key} d={linePath(vw.grid, item.values, x, y)} fill="none" stroke={item.color} strokeWidth={2} />
        ))}
        {result.bootstrap && !result.bootstrap.pmc.suppressed && result.bootstrap.pmc.low != null && result.bootstrap.pmc.high != null ? (
          <rect
            x={x(result.bootstrap.pmc.low)}
            y={height - 58}
            width={Math.max(2, x(result.bootstrap.pmc.high) - x(result.bootstrap.pmc.low))}
            height={8}
            fill="#0f766e"
            opacity={0.35}
          />
        ) : null}
      </svg>
      <p className="mt-2 text-xs text-slate-500">{CONFIDENCE_FOOTNOTE}</p>
    </figure>
  );
}

export function NmsChart({ result }: { result: AnalysisResult }) {
  const nms = result.nms;
  if (!nms || nms.breakpoints.length === 0) return null;
  const width = 680;
  const height = 320;
  const min = nms.breakpoints[0];
  const max = nms.breakpoints[nms.breakpoints.length - 1];
  const maxRev = Math.max(...nms.revenue, 1);
  const x = (price: number) => 48 + ((price - min) / Math.max(max - min, 1)) * (width - 72);
  const yTrial = (share: number) => 20 + (1 - share) * (height - 80);
  const yRev = (value: number) => 20 + (1 - value / maxRev) * (height - 80);
  return (
    <figure className="rounded-2xl border border-slate-200 bg-white p-4">
      <figcaption className="text-sm font-medium">NMS trial and expected revenue</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full">
        {result.bootstrap?.nmsOptimalRevenuePrice.low != null && result.bootstrap.nmsOptimalRevenuePrice.high != null ? (
          <rect
            x={x(result.bootstrap.nmsOptimalRevenuePrice.low)}
            y={20}
            width={Math.max(2, x(result.bootstrap.nmsOptimalRevenuePrice.high) - x(result.bootstrap.nmsOptimalRevenuePrice.low))}
            height={height - 80}
            fill="#dbeafe"
            opacity={0.7}
          />
        ) : null}
        <path d={linePath(nms.breakpoints, nms.trial, x, yTrial)} fill="none" stroke="#0f766e" strokeWidth={2} />
        <path d={linePath(nms.breakpoints, nms.revenue, x, yRev)} fill="none" stroke="#1d4ed8" strokeWidth={2} />
      </svg>
      <p className="mt-2 text-xs text-slate-500">{CONFIDENCE_FOOTNOTE}</p>
    </figure>
  );
}

export function GgChart({ result }: { result: AnalysisResult }) {
  const gg = result.gaborGranger;
  if (!gg) return null;
  const width = 680;
  const height = 320;
  const demand = gg.smoothedDemand ?? gg.demand;
  const min = gg.ladder[0];
  const max = gg.ladder[gg.ladder.length - 1];
  const maxRev = Math.max(...gg.revenue, 1);
  const x = (price: number) => 48 + ((price - min) / Math.max(max - min, 1)) * (width - 72);
  const yDemand = (share: number) => 20 + (1 - share) * (height - 80);
  const yRev = (value: number) => 20 + (1 - value / maxRev) * (height - 80);
  return (
    <figure className="rounded-2xl border border-slate-200 bg-white p-4">
      <figcaption className="text-sm font-medium">Gabor-Granger demand, revenue, and elasticity</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full">
        {result.bootstrap?.ggRevenueMaximizingPrice.low != null && result.bootstrap.ggRevenueMaximizingPrice.high != null ? (
          <rect
            x={x(result.bootstrap.ggRevenueMaximizingPrice.low)}
            y={20}
            width={Math.max(2, x(result.bootstrap.ggRevenueMaximizingPrice.high) - x(result.bootstrap.ggRevenueMaximizingPrice.low))}
            height={height - 80}
            fill="#fef3c7"
            opacity={0.8}
          />
        ) : null}
        <path d={linePath(gg.ladder, demand, x, yDemand)} fill="none" stroke="#0f766e" strokeWidth={2} />
        <path d={linePath(gg.ladder, gg.revenue, x, yRev)} fill="none" stroke="#1d4ed8" strokeWidth={2} />
      </svg>
      <ul className="mt-3 space-y-1 text-xs text-slate-600">
        {gg.elasticity.map((row) => (
          <li key={`${row.fromPrice}-${row.toPrice}`}>
            {row.fromPrice} to {row.toPrice}: {row.value == null ? "n/a" : row.value.toFixed(3)} ({row.label})
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-500">{CONFIDENCE_FOOTNOTE}</p>
    </figure>
  );
}
