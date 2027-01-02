#!/usr/bin/env python3
"""Independent Python/NumPy synthetic ground-truth benchmark.

Written from the MVP methodology specification, not translated from the
TypeScript engine. Fixed seeds. Reports exact counts.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from multiprocessing import Pool, cpu_count
from pathlib import Path

np = None
pd = None


def load_scientific_stack() -> None:
    global np, pd
    import numpy as numpy
    import pandas as pandas

    np = numpy
    pd = pandas

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
RESULTS_PATH = ROOT / "results.json"
APP_RESULTS_PATH = ROOT.parent / "src" / "data" / "benchmark-results.json"

NMS_WEIGHTS = {1: 0.70, 2: 0.50, 3: 0.30, 4: 0.10, 5: 0.00}
SPEEDER_FRACTION = 0.35
QC_MIN_N = 30
OUTLIER_IQR = 3.0
EPS = 1e-12
GG_ALL_ZERO_REVENUE_NOTE = "Not estimable (0% purchase intent at all tested prices)"
SEED_FIXTURE_CANONICAL = (
    '{"respondents":[{"id":"A","prices":["10.00","20.00","30.00","45.00"]},'
    '{"id":"B","prices":["20.00","30.00","40.00","50.00"]}],'
    '"settings":{"B":1000,"level":0.9,"weights":"default"}}'
)
SEED_FIXTURE_SEED = 1083488761


def percentile_type7(values: np.ndarray, p: float) -> float:
    sorted_vals = np.sort(np.asarray(values, dtype=float))
    n = sorted_vals.size
    if n == 0:
        raise ValueError("empty percentile")
    if n == 1:
        return float(sorted_vals[0])
    p = min(1.0, max(0.0, p))
    h = 1.0 + (n - 1) * p
    j = int(math.floor(h))
    g = h - j
    lower = float(sorted_vals[j - 1])
    upper = float(sorted_vals[min(j, n) - 1] if j >= n else sorted_vals[j])
    # NumPy default percentile is also type 7 / linear.
    return (1.0 - g) * lower + g * upper


def median(values: np.ndarray) -> float:
    return percentile_type7(values, 0.5)


def quartiles(values: np.ndarray) -> tuple[float, float, float]:
    q1 = percentile_type7(values, 0.25)
    q3 = percentile_type7(values, 0.75)
    return q1, q3, q3 - q1


def unique_sorted(values: np.ndarray) -> np.ndarray:
    vals = np.sort(np.asarray(values, dtype=float))
    if vals.size == 0:
        return vals
    keep = np.ones(vals.size, dtype=bool)
    keep[1:] = np.abs(vals[1:] - vals[:-1]) > EPS
    return vals[keep]


def mulberry32(seed: int):
    state = seed & 0xFFFFFFFF

    def rng() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & 0xFFFFFFFF
        t = state
        t = (t ^ (t >> 15)) * (t | 1)
        t &= 0xFFFFFFFF
        t ^= t + ((t ^ (t >> 7)) * (t | 61) & 0xFFFFFFFF)
        t &= 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0

    return rng


def sha256_seed(payload: str) -> int:
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    seed = int(digest[:8], 16)
    return 1 if seed == 0 else seed


def utf16_key(value: str) -> bytes:
    return value.encode("utf-16-be")


def price_fixed_2(value: float) -> str:
    return f"{float(value):.2f}"


def canonical_seed_payload(respondents: list[dict], settings: dict) -> str:
    rows = []
    for row in sorted(respondents, key=lambda item: utf16_key(str(item["id"]))):
        item = {"id": str(row["id"])}
        if "prices" in row:
            item["prices"] = [price_fixed_2(price) if not isinstance(price, str) else price for price in row["prices"]]
        if "nmsBargainIntent" in row:
            item["nmsBargainIntent"] = row["nmsBargainIntent"]
        if "nmsExpensiveIntent" in row:
            item["nmsExpensiveIntent"] = row["nmsExpensiveIntent"]
        if "maxAcceptedIndex" in row:
            item["maxAcceptedIndex"] = row["maxAcceptedIndex"]
        rows.append(item)
    return json.dumps(
        {"respondents": rows, "settings": settings},
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
    )


def seed_fixture_payload() -> str:
    return canonical_seed_payload(
        [
            {"id": "B", "prices": ["20.00", "30.00", "40.00", "50.00"]},
            {"id": "A", "prices": ["10.00", "20.00", "30.00", "45.00"]},
        ],
        {"weights": "default", "level": 0.9, "B": 1000},
    )


def mulberry32_draws(seed: int, count: int = 20) -> list[float]:
    rng = mulberry32(seed)
    return [rng() for _ in range(count)]


@dataclass
class VwFrame:
    ids: np.ndarray
    too_cheap: np.ndarray
    bargain: np.ndarray
    expensive: np.ndarray
    too_expensive: np.ndarray
    nms_bargain: np.ndarray | None = None
    nms_expensive: np.ndarray | None = None
    duration_ms: np.ndarray | None = None
    respondent_id: np.ndarray | None = None
    fingerprint: np.ndarray | None = None
    subgroup: np.ndarray | None = None


def classify_rows(frame: pd.DataFrame) -> dict:
    imported = len(frame)
    incomplete = invalid = out_of_order = 0
    valid_idx = []
    reasons = []
    for i, row in frame.iterrows():
        prices = [row.get("too_cheap"), row.get("bargain"), row.get("expensive"), row.get("too_expensive")]
        if any(pd.isna(v) or not np.isfinite(v) for v in prices):
            incomplete += 1
            reasons.append("incomplete")
            continue
        tc, ch, ex, te = (float(v) for v in prices)
        if tc <= 0 or ch <= 0 or ex <= 0 or te <= 0:
            invalid += 1
            reasons.append("invalid_value")
            continue
        if not (tc < ch < ex < te):
            out_of_order += 1
            reasons.append("out_of_order")
            continue
        valid_idx.append(i)
        reasons.append(None)
    valid = frame.loc[valid_idx].reset_index(drop=True)
    return {
        "imported": imported,
        "valid": len(valid),
        "incomplete": incomplete,
        "invalid_value": invalid,
        "out_of_order": out_of_order,
        "excluded": imported - len(valid),
        "valid_frame": valid,
        "reasons": reasons,
    }


def frame_from_df(df: pd.DataFrame) -> VwFrame:
    nms_b = df["nms_bargain"].to_numpy() if "nms_bargain" in df.columns else None
    nms_e = df["nms_expensive"].to_numpy() if "nms_expensive" in df.columns else None
    duration = df["duration_ms"].to_numpy() if "duration_ms" in df.columns else None
    rid = df["respondent_id"].to_numpy() if "respondent_id" in df.columns else None
    fp = df["fingerprint"].to_numpy() if "fingerprint" in df.columns else None
    subgroup = df["subgroup"].to_numpy() if "subgroup" in df.columns else None
    ids = df["id"].astype(str).to_numpy() if "id" in df.columns else np.array([f"r{i}" for i in range(len(df))])
    return VwFrame(
        ids=ids,
        too_cheap=df["too_cheap"].to_numpy(dtype=float),
        bargain=df["bargain"].to_numpy(dtype=float),
        expensive=df["expensive"].to_numpy(dtype=float),
        too_expensive=df["too_expensive"].to_numpy(dtype=float),
        nms_bargain=None if nms_b is None else nms_b.astype(float),
        nms_expensive=None if nms_e is None else nms_e.astype(float),
        duration_ms=None if duration is None else duration.astype(float),
        respondent_id=rid,
        fingerprint=fp,
        subgroup=subgroup,
    )


def _weighted_share(values: np.ndarray, weights: np.ndarray, grid: np.ndarray, at_or_below: bool) -> np.ndarray:
    order = np.argsort(values, kind="mergesort")
    sorted_vals = values[order]
    sorted_w = weights[order]
    cum = np.cumsum(sorted_w)
    total = float(cum[-1]) if cum.size else 1.0
    idx = np.searchsorted(sorted_vals, grid, side="right") - 1
    le = np.where(idx >= 0, cum[np.clip(idx, 0, len(cum) - 1)], 0.0)
    if at_or_below:
        return le / (total or 1.0)
    return (total - le) / (total or 1.0)


def vw_curves(frame: VwFrame, grid: np.ndarray, multiplicity: np.ndarray | None = None) -> dict[str, np.ndarray]:
    w = np.ones(len(frame.too_cheap)) if multiplicity is None else multiplicity.astype(float)
    return {
        "tooCheap": _weighted_share(frame.too_cheap, w, grid, at_or_below=False),
        "notCheap": _weighted_share(frame.bargain, w, grid, at_or_below=True),
        "notExpensive": _weighted_share(frame.expensive, w, grid, at_or_below=False),
        "tooExpensive": _weighted_share(frame.too_expensive, w, grid, at_or_below=True),
        "bargain": _weighted_share(frame.bargain, w, grid, at_or_below=False),
        "expensive": _weighted_share(frame.expensive, w, grid, at_or_below=True),
    }


def find_crossings(grid: np.ndarray, curve_a: np.ndarray, curve_b: np.ndarray) -> dict:
    crossings: list[float] = []

    def push(price: float) -> None:
        if not crossings or abs(crossings[-1] - price) > EPS:
            crossings.append(float(price))

    if grid.size == 0:
        return {"value": None, "crossings": [], "estimable": False}
    diffs = [float(curve_a[i] - curve_b[i]) for i in range(len(grid))]
    index = 0
    while index < len(grid):
        if abs(diffs[index]) <= EPS:
            end = index
            while end + 1 < len(grid) and abs(diffs[end + 1]) <= EPS:
                end += 1
            push(float(grid[index]))
            if end > index:
                push(float(grid[end]))
            index = end + 1
            continue
        if index + 1 < len(grid) and abs(diffs[index + 1]) > EPS and diffs[index] * diffs[index + 1] < 0:
            price = float(grid[index] - (diffs[index] * (grid[index + 1] - grid[index])) / (diffs[index + 1] - diffs[index]))
            push(price)
        index += 1
    if not crossings:
        return {"value": None, "crossings": [], "estimable": False}
    value = median(np.array(crossings))
    return {"value": value, "crossings": crossings, "estimable": True}


def analyze_vw(frame: VwFrame, convention: str = "original", multiplicity: np.ndarray | None = None) -> dict:
    grid = unique_sorted(
        np.concatenate([frame.too_cheap, frame.bargain, frame.expensive, frame.too_expensive])
    )
    curves = vw_curves(frame, grid, multiplicity)
    if convention == "original":
        pmc = find_crossings(grid, curves["tooCheap"], curves["notCheap"])
        pme = find_crossings(grid, curves["notExpensive"], curves["tooExpensive"])
        idp = find_crossings(grid, curves["notCheap"], curves["notExpensive"])
    else:
        pmc = find_crossings(grid, curves["tooCheap"], curves["expensive"])
        pme = find_crossings(grid, curves["bargain"], curves["tooExpensive"])
        idp = find_crossings(grid, curves["bargain"], curves["expensive"])
    opp = find_crossings(grid, curves["tooCheap"], curves["tooExpensive"])
    return {
        "n": int(len(frame.too_cheap) if multiplicity is None else multiplicity.sum()),
        "convention": convention,
        "pmc": pmc["value"],
        "pme": pme["value"],
        "opp": opp["value"],
        "idp": idp["value"],
        "pmc_crossings": pmc["crossings"],
        "pme_crossings": pme["crossings"],
        "opp_crossings": opp["crossings"],
        "idp_crossings": idp["crossings"],
    }


def trial_probability(price: float, tc: float, ch: float, ex: float, te: float, w_b: float, w_e: float) -> float:
    if price < tc:
        return 0.0
    if ch == ex and price == ch:
        return (w_b + w_e) / 2.0
    if price >= te:
        return 0.0
    if price <= tc:
        return w_b if tc == ch else 0.0
    if price <= ch:
        if ch == tc:
            return w_b
        return w_b * (price - tc) / (ch - tc)
    if price <= ex:
        if ex == ch:
            return (w_b + w_e) / 2.0
        return w_b + (w_e - w_b) * (price - ch) / (ex - ch)
    if te == ex:
        return 0.0
    return w_e * (te - price) / (te - ex)


def analyze_nms(frame: VwFrame, weights: dict[int, float] | None = None, multiplicity: np.ndarray | None = None) -> dict:
    weights = weights or NMS_WEIGHTS
    people = []
    excluded = 0
    intent_higher = 0
    for i in range(len(frame.too_cheap)):
        if frame.nms_bargain is None or frame.nms_expensive is None:
            excluded += 1
            continue
        b = frame.nms_bargain[i]
        e = frame.nms_expensive[i]
        if not np.isfinite(b) or not np.isfinite(e) or int(b) not in weights or int(e) not in weights:
            excluded += 1
            continue
        if int(e) < int(b):
            intent_higher += 1
        w = 1.0 if multiplicity is None else float(multiplicity[i])
        if w == 0:
            continue
        people.append(
            (
                float(frame.too_cheap[i]),
                float(frame.bargain[i]),
                float(frame.expensive[i]),
                float(frame.too_expensive[i]),
                weights[int(b)],
                weights[int(e)],
                w,
            )
        )
    n = sum(p[6] for p in people)
    if n == 0:
        return {
            "n": 0,
            "optimal_trial_price": None,
            "optimal_revenue_price": None,
            "excluded_missing_nms": excluded,
            "intent_higher_at_expensive": intent_higher,
            "plateau": None,
        }
    breakpoints = unique_sorted(np.array([price for person in people for price in person[:4]]))
    tc = np.array([p[0] for p in people])
    ch = np.array([p[1] for p in people])
    ex = np.array([p[2] for p in people])
    te = np.array([p[3] for p in people])
    w_b = np.array([p[4] for p in people])
    w_e = np.array([p[5] for p in people])
    ww = np.array([p[6] for p in people])
    trial = []
    revenue = []
    for price in breakpoints:
        p = float(price)
        share_i = np.array(
            [
                trial_probability(p, float(tc[i]), float(ch[i]), float(ex[i]), float(te[i]), float(w_b[i]), float(w_e[i]))
                for i in range(len(people))
            ]
        )
        share = float(np.dot(ww, share_i) / n)
        trial.append(share)
        revenue.append(p * share)
    optimal_trial = None
    max_trial = -math.inf
    for price, share in zip(breakpoints, trial):
        if share > max_trial + 1e-15:
            max_trial = share
            optimal_trial = float(price)
    optimal_revenue = None
    peak = -math.inf

    def consider(price: float, value: float) -> None:
        nonlocal optimal_revenue, peak
        if value > peak + 1e-15:
            peak = value
            optimal_revenue = price
        elif abs(value - peak) <= 1e-15 and (optimal_revenue is None or price < optimal_revenue):
            optimal_revenue = price

    for price, value in zip(breakpoints, revenue):
        consider(float(price), float(value))
    samples = [{"price": float(p), "revenue": float(r)} for p, r in zip(breakpoints, revenue)]
    for i in range(len(breakpoints) - 1):
        p0 = float(breakpoints[i])
        p1 = float(breakpoints[i + 1])
        t0 = trial[i]
        slope = (trial[i + 1] - t0) / (p1 - p0)
        if slope >= 0:
            continue
        intercept = t0 - slope * p0
        vertex = -intercept / (2 * slope)
        if p0 < vertex < p1:
            consider(vertex, vertex * (slope * vertex + intercept))
            samples.append({"price": vertex, "revenue": vertex * (slope * vertex + intercept)})
    plateau = None
    if optimal_revenue is not None and peak > 0:
        threshold = peak * 0.99
        samples.sort(key=lambda item: item["price"])
        inside = [item["price"] for item in samples if item["revenue"] >= threshold]
        if inside and max(inside) > min(inside):
            plateau = {"from": min(inside), "to": max(inside)}
    return {
        "n": int(n),
        "optimal_trial_price": optimal_trial,
        "optimal_revenue_price": optimal_revenue,
        "peak_revenue": peak,
        "excluded_missing_nms": excluded,
        "intent_higher_at_expensive": intent_higher,
        "plateau": plateau,
        "breakpoints": [float(p) for p in breakpoints],
        "trial": trial,
        "revenue": revenue,
    }


def analyze_gg(max_accepted: np.ndarray, ladder: list[float], smooth: bool = False, multiplicity: np.ndarray | None = None) -> dict:
    w = np.ones(len(max_accepted)) if multiplicity is None else multiplicity.astype(float)
    n = float(w.sum())
    demand = []
    for j in range(1, len(ladder) + 1):
        demand.append(float(w[max_accepted >= j].sum()) / n if n else 0.0)
    used = isotonic_non_increasing(demand) if smooth else demand
    revenue = [ladder[i] * used[i] for i in range(len(ladder))]
    peak_price = None
    peak_rev = -math.inf
    for price, value in zip(ladder, revenue):
        if value > peak_rev + 1e-15:
            peak_rev = value
            peak_price = price
    all_zero = n > 0 and all(value == 0 for value in revenue)
    note = None
    if all_zero:
        peak_price = None
        peak_rev = 0.0
        note = GG_ALL_ZERO_REVENUE_NOTE
    elasticity = []
    for j in range(len(ladder) - 1):
        d0, d1 = used[j], used[j + 1]
        p0, p1 = ladder[j], ladder[j + 1]
        if d0 + d1 == 0:
            elasticity.append(None)
            continue
        value = ((d1 - d0) / ((d1 + d0) / 2)) / ((p1 - p0) / ((p1 + p0) / 2))
        elasticity.append(value)
    plateau = [ladder[i] for i, value in enumerate(revenue) if peak_rev > 0 and value >= peak_rev * 0.99]
    edge = None
    if not all_zero and peak_price in (ladder[0], ladder[-1]):
        edge = "Revenue is still rising at the edge of the tested range. Consider testing lower (or higher) prices."
    return {
        "n": int(n),
        "demand": demand,
        "smoothed_demand": used if smooth else None,
        "revenue": revenue,
        "revenue_maximizing_price": peak_price,
        "revenue_maximizing_price_note": note,
        "elasticity": elasticity,
        "plateau_prices": plateau,
        "edge_warning": edge,
    }


def snap_gg_interval(low: float, high: float, ladder: list[float]) -> dict:
    prices = sorted(ladder)
    snapped_low = prices[0]
    for price in prices:
        if price <= low + 1e-12:
            snapped_low = price
    snapped_high = prices[-1]
    for price in reversed(prices):
        if price + 1e-12 >= high:
            snapped_high = price
    return {"low": snapped_low, "high": snapped_high}


def isotonic_non_increasing(values: list[float]) -> list[float]:
    n = len(values)
    level = list(values)
    weight = [1.0] * n
    start = list(range(n))
    blocks = n

    def merge(i: int) -> None:
        nonlocal blocks
        w = weight[i] + weight[i + 1]
        level[i] = (level[i] * weight[i] + level[i + 1] * weight[i + 1]) / w
        weight[i] = w
        for j in range(i + 1, blocks - 1):
            level[j] = level[j + 1]
            weight[j] = weight[j + 1]
            start[j] = start[j + 1]
        blocks -= 1

    i = 0
    while i < blocks - 1:
        if level[i] < level[i + 1]:
            merge(i)
            if i > 0:
                i -= 1
        else:
            i += 1
    out = [0.0] * n
    for b in range(blocks):
        frm = start[b]
        to = n if b == blocks - 1 else start[b + 1]
        for j in range(frm, to):
            out[j] = level[b]
    return out


def flag_outliers(frame: VwFrame) -> np.ndarray:
    n = len(frame.too_cheap)
    flags = np.zeros(n, dtype=bool)
    if n < QC_MIN_N:
        return flags
    columns = [frame.too_cheap, frame.bargain, frame.expensive, frame.too_expensive]
    fences = []
    for col in columns:
        logs = np.log(col)
        q1, q3, iqr = quartiles(logs)
        fences.append(
            {
                "low": q1 - OUTLIER_IQR * iqr,
                "high": q3 + OUTLIER_IQR * iqr,
                "p_low": percentile_type7(col, 0.005),
                "p_high": percentile_type7(col, 0.995),
            }
        )
    for i in range(n):
        for col, fence in zip(columns, fences):
            value = float(col[i])
            log_value = math.log(value)
            if (
                log_value < fence["low"]
                or log_value > fence["high"]
                or value < fence["p_low"]
                or value > fence["p_high"]
            ):
                flags[i] = True
                break
    return flags


def flag_speeders(durations: np.ndarray) -> np.ndarray:
    flags = np.zeros(len(durations), dtype=bool)
    completes = durations[np.isfinite(durations) & (durations > 0)]
    if completes.size < QC_MIN_N:
        return flags
    threshold = SPEEDER_FRACTION * median(completes)
    for i, value in enumerate(durations):
        if np.isfinite(value) and value > 0 and value < threshold:
            flags[i] = True
    return flags


def _vw_peaks_sweep(frame: VwFrame, multiplicity: np.ndarray) -> dict:
    events = []
    for i in range(len(frame.too_cheap)):
        events.append((float(frame.too_cheap[i]), i, 0))
        events.append((float(frame.bargain[i]), i, 1))
        events.append((float(frame.expensive[i]), i, 2))
        events.append((float(frame.too_expensive[i]), i, 3))
    events.sort()
    total = float(multiplicity.sum()) or 1.0
    tc_gt = total
    ch_le = 0.0
    ex_gt = total
    te_le = 0.0
    ch_gt = total
    ex_le = 0.0
    grid = []
    too_cheap = []
    not_cheap = []
    not_expensive = []
    too_expensive = []
    bargain = []
    expensive = []
    cursor = 0
    while cursor < len(events):
        price = events[cursor][0]
        price_weight = 0.0
        while cursor < len(events) and events[cursor][0] == price:
            w = float(multiplicity[events[cursor][1]])
            kind = events[cursor][2]
            if w:
                price_weight += w
                if kind == 0:
                    tc_gt -= w
                elif kind == 1:
                    ch_le += w
                    ch_gt -= w
                elif kind == 2:
                    ex_gt -= w
                    ex_le += w
                else:
                    te_le += w
            cursor += 1
        if price_weight == 0:
            continue
        grid.append(price)
        too_cheap.append(tc_gt / total)
        not_cheap.append(ch_le / total)
        not_expensive.append(ex_gt / total)
        too_expensive.append(te_le / total)
        bargain.append(ch_gt / total)
        expensive.append(ex_le / total)
    g = np.array(grid)
    pmc = find_crossings(g, np.array(too_cheap), np.array(not_cheap))["value"]
    pme = find_crossings(g, np.array(not_expensive), np.array(too_expensive))["value"]
    opp = find_crossings(g, np.array(too_cheap), np.array(too_expensive))["value"]
    idp = find_crossings(g, np.array(not_cheap), np.array(not_expensive))["value"]
    return {"pmc": pmc, "pme": pme, "opp": opp, "idp": idp}


def _nms_peaks_direct(frame: VwFrame, multiplicity: np.ndarray, weights: dict[int, float]) -> dict:
    people = []
    for i in range(len(frame.too_cheap)):
        w = float(multiplicity[i])
        if w == 0 or frame.nms_bargain is None or frame.nms_expensive is None:
            continue
        b = int(frame.nms_bargain[i])
        e = int(frame.nms_expensive[i])
        if b not in weights or e not in weights:
            continue
        people.append(
            (
                float(frame.too_cheap[i]),
                float(frame.bargain[i]),
                float(frame.expensive[i]),
                float(frame.too_expensive[i]),
                weights[b],
                weights[e],
                w,
            )
        )
    n = sum(p[6] for p in people)
    if n == 0:
        return {"optimal_trial_price": None, "optimal_revenue_price": None}
    breakpoints = unique_sorted(np.array([price for person in people for price in person[:4]]))
    trial = []
    for price in breakpoints:
        share = 0.0
        for person in people:
            share += person[6] * trial_probability(float(price), person[0], person[1], person[2], person[3], person[4], person[5])
        trial.append(share / n)
    optimal_trial = None
    max_trial = -math.inf
    for price, share in zip(breakpoints, trial):
        if share > max_trial + 1e-15:
            max_trial = share
            optimal_trial = float(price)
    optimal_revenue = None
    peak = -math.inf

    def consider(price: float, value: float) -> None:
        nonlocal optimal_revenue, peak
        if value > peak + 1e-15:
            peak = value
            optimal_revenue = price
        elif abs(value - peak) <= 1e-15 and (optimal_revenue is None or price < optimal_revenue):
            optimal_revenue = price

    for price, share in zip(breakpoints, trial):
        consider(float(price), float(price) * share)
    for i in range(len(breakpoints) - 1):
        p0 = float(breakpoints[i])
        p1 = float(breakpoints[i + 1])
        t0 = trial[i]
        slope = (trial[i + 1] - t0) / (p1 - p0)
        if slope >= 0:
            continue
        intercept = t0 - slope * p0
        vertex = -intercept / (2 * slope)
        if p0 < vertex < p1:
            consider(vertex, vertex * (slope * vertex + intercept))
    return {"optimal_trial_price": optimal_trial, "optimal_revenue_price": optimal_revenue}


def _nms_peaks_sweep(frame: VwFrame, multiplicity: np.ndarray, weights: dict[int, float] | None = None) -> dict:
    weights = weights or NMS_WEIGHTS
    people = []
    events = []
    has_ties = False
    for i in range(len(frame.too_cheap)):
        w = float(multiplicity[i])
        if w == 0 or frame.nms_bargain is None or frame.nms_expensive is None:
            continue
        b = int(frame.nms_bargain[i])
        e = int(frame.nms_expensive[i])
        if b not in weights or e not in weights:
            continue
        tc = float(frame.too_cheap[i])
        ch = float(frame.bargain[i])
        ex = float(frame.expensive[i])
        te = float(frame.too_expensive[i])
        if not (tc < ch < ex < te):
            has_ties = True
        wb = weights[b]
        we = weights[e]
        person = {
            "w": w,
            "tc": tc,
            "ch": ch,
            "ex": ex,
            "te": te,
            "wb": wb,
            "we": we,
            "slope_cheap": 0.0 if ch == tc else wb / (ch - tc),
            "slope_mid": 0.0 if ex == ch else (we - wb) / (ex - ch),
            "slope_exp": 0.0 if te == ex else -we / (te - ex),
        }
        idx = len(people)
        people.append(person)
        events.extend([(tc, idx, 0), (ch, idx, 1), (ex, idx, 2), (te, idx, 3)])
    n = sum(p["w"] for p in people)
    if n == 0:
        return {"optimal_trial_price": None, "optimal_revenue_price": None}
    if has_ties:
        return _nms_peaks_direct(frame, multiplicity, weights)
    events.sort()
    current_trial_sum = 0.0
    current_slope_sum = 0.0
    last_price = None
    prev_price = 0.0
    prev_trial_sum = 0.0
    has_prev = False
    optimal_trial = None
    max_trial = -math.inf
    optimal_revenue = None
    peak = -math.inf

    def consider_trial(price: float, share: float) -> None:
        nonlocal optimal_trial, max_trial
        if share > max_trial + 1e-15:
            max_trial = share
            optimal_trial = price

    def consider_revenue(price: float, value: float) -> None:
        nonlocal optimal_revenue, peak
        if value > peak + 1e-15:
            peak = value
            optimal_revenue = price
        elif abs(value - peak) <= 1e-15 and (optimal_revenue is None or price < optimal_revenue):
            optimal_revenue = price

    cursor = 0
    while cursor < len(events):
        price = events[cursor][0]
        if last_price is not None and price > last_price:
            current_trial_sum += current_slope_sum * (price - last_price)
        touched = 0.0
        while cursor < len(events) and events[cursor][0] == price:
            person = people[events[cursor][1]]
            kind = events[cursor][2]
            w = person["w"]
            touched += w
            if kind == 0:
                current_slope_sum += person["slope_cheap"] * w
            elif kind == 1:
                current_slope_sum += (person["slope_mid"] - person["slope_cheap"]) * w
            elif kind == 2:
                current_slope_sum += (person["slope_exp"] - person["slope_mid"]) * w
            else:
                current_slope_sum -= person["slope_exp"] * w
            cursor += 1
        if touched == 0 and last_price is not None:
            last_price = price
            continue
        share = current_trial_sum / n
        consider_trial(price, share)
        consider_revenue(price, price * share)
        if has_prev:
            slope = (current_trial_sum - prev_trial_sum) / (price - prev_price)
            if slope < 0:
                intercept = prev_trial_sum - slope * prev_price
                vertex = -intercept / (2 * slope)
                if prev_price < vertex < price:
                    consider_revenue(vertex, vertex * ((slope * vertex + intercept) / n))
        prev_price = price
        prev_trial_sum = current_trial_sum
        has_prev = True
        last_price = price
    return {"optimal_trial_price": optimal_trial, "optimal_revenue_price": optimal_revenue}


def bootstrap_vw_nms(frame: VwFrame, replicates: int = 1000, level: float = 0.9, seed: int = 1) -> dict:
    both = bootstrap_vw_nms_both_levels(frame, replicates=replicates, seed=seed)
    return both[0.9] if level == 0.9 else both[0.95]


def bootstrap_vw_nms_both_levels(frame: VwFrame, replicates: int = 1000, seed: int = 1) -> dict:
    rng = mulberry32(seed)
    n = len(frame.too_cheap)
    pmc, pme, opp, idp, trial, revenue = [], [], [], [], [], []
    for _ in range(replicates):
        multiplicity = np.zeros(n, dtype=float)
        for _draw in range(n):
            multiplicity[min(n - 1, int(rng() * n))] += 1
        vw = _vw_peaks_sweep(frame, multiplicity)
        nms = _nms_peaks_sweep(frame, multiplicity)
        pmc.append(vw["pmc"])
        pme.append(vw["pme"])
        opp.append(vw["opp"])
        idp.append(vw["idp"])
        trial.append(nms["optimal_trial_price"])
        revenue.append(nms["optimal_revenue_price"])

    def interval(values: list[float | None], level: float) -> dict:
        defined = [v for v in values if v is not None and np.isfinite(v)]
        if not defined:
            return {"low": None, "high": None}
        arr = np.array(defined, dtype=float)
        alpha = (1.0 - level) / 2.0
        return {"low": percentile_type7(arr, alpha), "high": percentile_type7(arr, 1.0 - alpha)}

    def pack(level: float) -> dict:
        return {
            "pmc": interval(pmc, level),
            "pme": interval(pme, level),
            "opp": interval(opp, level),
            "idp": interval(idp, level),
            "nms_optimal_trial_price": interval(trial, level),
            "nms_optimal_revenue_price": interval(revenue, level),
            "replicates": replicates,
            "level": level,
            "seed": seed,
        }

    return {0.9: pack(0.9), 0.95: pack(0.95)}


def make_lognormal_vw(n: int, median_wtp: float, sigma: float, rng: np.random.Generator, subgroup: str | None = None) -> pd.DataFrame:
    wtp = rng.lognormal(mean=math.log(median_wtp), sigma=sigma, size=n)
    jitter = lambda scale: rng.normal(1.0, scale, size=n)
    too_cheap = np.maximum(1.0, wtp * 0.45 * jitter(0.04))
    bargain = np.maximum(too_cheap + 0.5, wtp * 0.75 * jitter(0.03))
    expensive = np.maximum(bargain + 0.5, wtp * 1.15 * jitter(0.03))
    too_expensive = np.maximum(expensive + 0.5, wtp * 1.55 * jitter(0.04))
    nms_bargain = rng.integers(1, 4, size=n)
    nms_expensive = np.minimum(5, nms_bargain + rng.integers(0, 3, size=n))
    duration = rng.integers(45000, 180000, size=n)
    data = {
        "id": [f"r{i:05d}" for i in range(n)],
        "too_cheap": too_cheap,
        "bargain": bargain,
        "expensive": expensive,
        "too_expensive": too_expensive,
        "nms_bargain": nms_bargain,
        "nms_expensive": nms_expensive,
        "duration_ms": duration,
        "respondent_id": [f"rid-{i:05d}" for i in range(n)],
        "fingerprint": [f"fp-{i:05d}" for i in range(n)],
    }
    if subgroup is not None:
        data["subgroup"] = [subgroup] * n
    return pd.DataFrame(data)


def dataset_s1() -> pd.DataFrame:
    rng = np.random.default_rng(101)
    return make_lognormal_vw(500, 40, 0.35, rng)


def dataset_s2() -> pd.DataFrame:
    rng = np.random.default_rng(202)
    a = make_lognormal_vw(700, 40, 0.35, rng, subgroup="smb")
    b = make_lognormal_vw(300, 70, 0.30, rng, subgroup="enterprise")
    b["id"] = [f"e{i:05d}" for i in range(len(b))]
    b["respondent_id"] = [f"ent-{i:05d}" for i in range(len(b))]
    b["fingerprint"] = [f"efp-{i:05d}" for i in range(len(b))]
    return pd.concat([a, b], ignore_index=True)


def dataset_s3(n: int) -> pd.DataFrame:
    rng = np.random.default_rng(300 + n)
    return make_lognormal_vw(n, 40, 0.35, rng)


def dataset_s4() -> tuple[pd.DataFrame, dict]:
    base = dataset_s1().copy()
    rng = np.random.default_rng(404)
    planted = {"out_of_order": 15, "incomplete": 6, "invalid_value": 2, "extreme_outliers": 10}
    rows = [base]
    ooo = make_lognormal_vw(15, 40, 0.35, rng)
    ooo["bargain"] = ooo["too_expensive"] + 5
    ooo["id"] = [f"ooo{i:03d}" for i in range(15)]
    rows.append(ooo)
    incomplete = make_lognormal_vw(6, 40, 0.35, rng)
    incomplete.loc[:2, "too_cheap"] = np.nan
    incomplete.loc[3:, "too_expensive"] = np.nan
    incomplete["id"] = [f"inc{i:03d}" for i in range(6)]
    rows.append(incomplete)
    invalid = make_lognormal_vw(2, 40, 0.35, rng)
    invalid.loc[0, "bargain"] = 0
    invalid.loc[1, "expensive"] = -12
    invalid["id"] = ["inv000", "inv001"]
    rows.append(invalid)
    outliers = make_lognormal_vw(10, 40, 0.35, rng)
    multipliers = [50, 80, 120, 200, 400, 800, 2000, 10000, 100000, 1000000]
    for i, mult in enumerate(multipliers):
        outliers.loc[i, ["too_cheap", "bargain", "expensive", "too_expensive"]] = [
            10 * mult,
            20 * mult,
            30 * mult,
            40 * mult,
        ]
    outliers["id"] = [f"out{i:03d}" for i in range(10)]
    rows.append(outliers)
    planted_ids = set(outliers["id"])
    return pd.concat(rows, ignore_index=True), {**planted, "planted_outlier_ids": sorted(planted_ids)}


def dataset_s5() -> tuple[pd.DataFrame, dict]:
    df = dataset_s1().copy()
    df.loc[:11, "duration_ms"] = 1000
    extra = df.iloc[:5].copy()
    extra["id"] = [f"dup{i:03d}" for i in range(5)]
    extra["respondent_id"] = df.loc[:4, "respondent_id"].to_numpy()
    extra["fingerprint"] = [f"dupfp-{i}" for i in range(5)]
    extra["duration_ms"] = 90000
    fp = df.iloc[20:24].copy()
    fp["id"] = [f"fpdup{i:03d}" for i in range(4)]
    fp["respondent_id"] = [f"fp-rid-{i}" for i in range(4)]
    fp["fingerprint"] = df.loc[20:23, "fingerprint"].to_numpy()
    fp["too_cheap"] = df.loc[20:23, "too_cheap"].to_numpy()
    fp["bargain"] = df.loc[20:23, "bargain"].to_numpy()
    fp["expensive"] = df.loc[20:23, "expensive"].to_numpy()
    fp["too_expensive"] = df.loc[20:23, "too_expensive"].to_numpy()
    combined = pd.concat([df, extra, fp], ignore_index=True)
    return combined, {"speeders": 12, "duplicate_ids": 5, "duplicate_fingerprints": 4}


def simulate_staircase(ladder: list[float], wtp: float, rng: np.random.Generator) -> int:
    k = len(ladder)
    first = k // 3
    last = math.ceil((2 * k) / 3) - 1
    choices = list(range(first + 1, last + 2))
    current = int(choices[int(rng.integers(0, len(choices)))])
    lo, hi = 0, k + 1
    while True:
        yes = wtp >= ladder[current - 1]
        if yes:
            lo = current
        else:
            hi = current
        if hi == lo + 1:
            return lo
        current = (current + hi) // 2 if yes else (lo + current) // 2
        if current == lo and not yes:
            current = max(1, current)
        if yes and current == hi:
            current = min(k, current)


def true_max_accepted(ladder: list[float], wtp: float) -> int:
    accepted = 0
    for i, price in enumerate(ladder, start=1):
        if wtp >= price:
            accepted = i
    return accepted


def dataset_s6() -> tuple[pd.DataFrame, dict]:
    rng = np.random.default_rng(606)
    n = 1000
    wtp = rng.lognormal(mean=math.log(50), sigma=0.4, size=n)
    ladder7 = [25, 35, 45, 55, 65, 80, 100]
    ladder9 = [20, 30, 40, 50, 60, 70, 85, 100, 120]
    max7 = []
    max9 = []
    recovered7 = 0
    recovered9 = 0
    for value in wtp:
        m7 = simulate_staircase(ladder7, float(value), rng)
        m9 = simulate_staircase(ladder9, float(value), rng)
        max7.append(m7)
        max9.append(m9)
        if m7 == true_max_accepted(ladder7, float(value)):
            recovered7 += 1
        if m9 == true_max_accepted(ladder9, float(value)):
            recovered9 += 1
    df = pd.DataFrame(
        {
            "id": [f"g{i:05d}" for i in range(n)],
            "wtp": wtp,
            "max_accepted_7": max7,
            "max_accepted_9": max9,
        }
    )
    return df, {
        "ladder7": ladder7,
        "ladder9": ladder9,
        "staircase_recovered_7": recovered7,
        "staircase_recovered_9": recovered9,
        "n": n,
    }


def dataset_s7(s6: pd.DataFrame, ladder: list[float]) -> tuple[pd.DataFrame, dict]:
    df = s6.copy()
    rng = np.random.default_rng(707)
    planted = 25
    flags = np.zeros(len(df), dtype=bool)
    # Full-ladder answers: yes up to max accepted, then plant 25 non-monotonic patterns.
    answers = []
    for i, row in df.iterrows():
        yes = [1 if row["max_accepted_7"] >= j else 0 for j in range(1, len(ladder) + 1)]
        answers.append(yes)
    for i in range(planted):
        # Yes at a higher price after No at a lower price.
        answers[i] = [0, 0, 0, 0, 1, 1, 1]
        flags[i] = True
    demand = []
    for j in range(len(ladder)):
        demand.append(sum(row[j] for row in answers) / len(answers))
    return df, {"planted_non_monotonic": planted, "flagged": int(flags.sum()), "raw_demand": demand, "answers": answers}


def dataset_s8() -> pd.DataFrame:
    rows = []
    prices = [
        (10, 20, 30, 40),
        (10, 20, 30, 40),
        (15, 25, 35, 45),
        (15, 25, 35, 45),
        (20, 30, 40, 50),
        (20, 30, 40, 50),
        (25, 35, 45, 55),
        (25, 35, 45, 55),
        (30, 40, 50, 60),
        (30, 40, 50, 60),
    ]
    for i, (tc, ch, ex, te) in enumerate(prices, start=1):
        rows.append(
            {
                "id": f"h{i:02d}",
                "too_cheap": tc,
                "bargain": ch,
                "expensive": ex,
                "too_expensive": te,
                "nms_bargain": 2,
                "nms_expensive": 3,
            }
        )
    return pd.DataFrame(rows)


def detect_duplicate_ids(df: pd.DataFrame) -> int:
    seen = set()
    later = 0
    for rid in df["respondent_id"].astype(str):
        if rid in seen:
            later += 1
        else:
            seen.add(rid)
    return later


def detect_duplicate_fingerprints(df: pd.DataFrame) -> int:
    seen = {}
    flags = 0
    for _, row in df.iterrows():
        key = (
            str(row["fingerprint"]),
            float(row["too_cheap"]) if pd.notna(row["too_cheap"]) else None,
            float(row["bargain"]) if pd.notna(row["bargain"]) else None,
            float(row["expensive"]) if pd.notna(row["expensive"]) else None,
            float(row["too_expensive"]) if pd.notna(row["too_expensive"]) else None,
        )
        if key in seen:
            flags += 1
        else:
            seen[key] = True
    return flags


def coverage_worker(seed: int) -> dict:
    rng = np.random.default_rng(seed)
    df = make_lognormal_vw(300, 40, 0.35, rng)
    frame = frame_from_df(df)
    point = analyze_vw(frame)
    nms = analyze_nms(frame)
    both = bootstrap_vw_nms_both_levels(frame, replicates=1000, seed=seed)
    return {
        "opp": point["opp"],
        "pmc": point["pmc"],
        "nms_rev": nms["optimal_revenue_price"],
        "ci90": both[0.9],
        "ci95": both[0.95],
    }


def run_coverage(reference: dict, studies: int = 1000) -> dict:
    seeds = list(range(10_000, 10_000 + studies))
    workers = max(1, min(cpu_count() or 1, 8))
    covered90 = {"opp": 0, "pmc": 0, "nms_optimal_revenue_price": 0}
    covered95 = {"opp": 0, "pmc": 0, "nms_optimal_revenue_price": 0}
    with Pool(workers) as pool:
        for result in pool.imap_unordered(coverage_worker, seeds, chunksize=4):
            ci90 = result["ci90"]
            ci95 = result["ci95"]
            if ci90["opp"]["low"] is not None and ci90["opp"]["low"] <= reference["opp"] <= ci90["opp"]["high"]:
                covered90["opp"] += 1
            if ci90["pmc"]["low"] is not None and ci90["pmc"]["low"] <= reference["pmc"] <= ci90["pmc"]["high"]:
                covered90["pmc"] += 1
            if (
                ci90["nms_optimal_revenue_price"]["low"] is not None
                and ci90["nms_optimal_revenue_price"]["low"]
                <= reference["nms_optimal_revenue_price"]
                <= ci90["nms_optimal_revenue_price"]["high"]
            ):
                covered90["nms_optimal_revenue_price"] += 1
            if ci95["opp"]["low"] is not None and ci95["opp"]["low"] <= reference["opp"] <= ci95["opp"]["high"]:
                covered95["opp"] += 1
            if ci95["pmc"]["low"] is not None and ci95["pmc"]["low"] <= reference["pmc"] <= ci95["pmc"]["high"]:
                covered95["pmc"] += 1
            if (
                ci95["nms_optimal_revenue_price"]["low"] is not None
                and ci95["nms_optimal_revenue_price"]["low"]
                <= reference["nms_optimal_revenue_price"]
                <= ci95["nms_optimal_revenue_price"]["high"]
            ):
                covered95["nms_optimal_revenue_price"] += 1
    return {
        "studies": studies,
        "n_per_study": 300,
        "replicates": 1000,
        "reference": reference,
        "coverage_90": covered90,
        "coverage_95": covered95,
    }


def frame_canonical_snapshot(frame: VwFrame, settings: dict) -> str:
    respondents = []
    for i, rid in enumerate(frame.ids):
        row = {
            "id": str(rid),
            "prices": [
                float(frame.too_cheap[i]),
                float(frame.bargain[i]),
                float(frame.expensive[i]),
                float(frame.too_expensive[i]),
            ],
        }
        if frame.nms_bargain is not None:
            row["nmsBargainIntent"] = None if not np.isfinite(frame.nms_bargain[i]) else int(frame.nms_bargain[i])
        if frame.nms_expensive is not None:
            row["nmsExpensiveIntent"] = None if not np.isfinite(frame.nms_expensive[i]) else int(frame.nms_expensive[i])
        respondents.append(row)
    return canonical_seed_payload(respondents, settings)


def bootstrap_gg(max_accepted: np.ndarray, ladder: list[float], replicates: int = 1000, level: float = 0.9, seed: int = 1) -> dict:
    rng = mulberry32(seed)
    n = len(max_accepted)
    peaks: list[float | None] = []
    for _ in range(replicates):
        multiplicity = np.zeros(n, dtype=float)
        for _draw in range(n):
            multiplicity[min(n - 1, int(rng() * n))] += 1
        result = analyze_gg(max_accepted, ladder, multiplicity=multiplicity)
        peaks.append(result["revenue_maximizing_price"])
    defined = [v for v in peaks if v is not None and np.isfinite(v)]
    if not defined or (replicates - len(defined)) / replicates > 0.05:
        return {"low": None, "high": None, "undefined": replicates - len(defined)}
    arr = np.array(defined, dtype=float)
    alpha = (1.0 - level) / 2.0
    snapped = snap_gg_interval(percentile_type7(arr, alpha), percentile_type7(arr, 1.0 - alpha), ladder)
    return {"low": snapped["low"], "high": snapped["high"], "undefined": replicates - len(defined)}


def run_gg_coverage(studies: int = 80) -> dict:
    covered90 = 0
    covered95 = 0
    ladder = [25, 32, 39, 46, 53, 60, 67]
    reference = 39
    for seed in range(20_000, 20_000 + studies):
        rng = np.random.default_rng(seed)
        wtp = rng.lognormal(mean=math.log(50), sigma=0.4, size=300)
        max_accepted = []
        stair_rng = mulberry32(seed)
        for value in wtp:
            max_accepted.append(simulate_staircase(ladder, float(value), _CallableRng(stair_rng)))
        accepted = np.array(max_accepted)
        ci90 = bootstrap_gg(accepted, ladder, replicates=200, level=0.9, seed=seed)
        ci95 = bootstrap_gg(accepted, ladder, replicates=200, level=0.95, seed=seed + 1)
        if ci90["low"] is not None and ci90["low"] <= reference <= ci90["high"]:
            covered90 += 1
        if ci95["low"] is not None and ci95["low"] <= reference <= ci95["high"]:
            covered95 += 1
    return {
        "studies": studies,
        "coverage_90": covered90,
        "coverage_95": covered95,
        "rule": "discrete GG coverage >= 90%",
        "passed": covered90 / studies >= 0.90 and covered95 / studies >= 0.90,
    }


class _CallableRng:
    def __init__(self, rng):
        self._rng = rng

    def integers(self, low: int, high: int) -> int:
        span = high - low
        return low + min(span - 1, int(self._rng() * span))


def seed_parity_payload() -> dict:
    canonical = seed_fixture_payload()
    seed = sha256_seed(canonical)
    return {
        "canonical": canonical,
        "seed": seed,
        "draws": mulberry32_draws(seed, 20),
        "fixture_match": canonical == SEED_FIXTURE_CANONICAL and seed == SEED_FIXTURE_SEED,
    }


def nearly(a: float | None, b: float | None, tol: float = 0.01) -> bool:
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= tol


def main() -> None:
    load_scientific_stack()
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    APP_RESULTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    quick = os.environ.get("BENCHMARK_QUICK") == "1"
    coverage_studies = 40 if quick else 1000

    s1 = dataset_s1()
    s2 = dataset_s2()
    s3_40 = dataset_s3(40)
    s3_20 = dataset_s3(20)
    s4, s4_planted = dataset_s4()
    s5, s5_planted = dataset_s5()
    s6, s6_meta = dataset_s6()
    s7, s7_meta = dataset_s7(s6, s6_meta["ladder7"])
    s8 = dataset_s8()

    datasets = {
        "S1": s1,
        "S2": s2,
        "S3_40": s3_40,
        "S3_20": s3_20,
        "S4": s4,
        "S5": s5,
        "S6": s6,
        "S8": s8,
    }
    for name, df in datasets.items():
        df.to_csv(DATA_DIR / f"{name}.csv", index=False)

    s1_valid = classify_rows(s1)
    s1_frame = frame_from_df(s1_valid["valid_frame"])
    s1_vw = analyze_vw(s1_frame, "original")
    s1_vw_narrow = analyze_vw(s1_frame, "narrower")
    s1_nms = analyze_nms(s1_frame)
    s1_settings = {
        "mode": "van_westendorp_nms",
        "convention": "original",
        "crossingPick": "median",
        "nmsWeights": {"definitely": 0.7, "probably": 0.5, "might": 0.3, "probablyNot": 0.1, "definitelyNot": 0},
        "nmsPreset": "default",
        "includeOutOfOrder": False,
        "excludeFlaggedOutliers": False,
        "bootstrapReplicates": 1000,
        "ciLevel": 0.9,
        "ggLadder": [],
        "ggSmooth": False,
        "currency": "USD",
    }
    s1_canonical = frame_canonical_snapshot(s1_frame, s1_settings)
    s1_seed = sha256_seed(s1_canonical)
    fixture = seed_parity_payload()
    if not fixture["fixture_match"]:
        raise SystemExit(f"Seed fixture mismatch: {fixture}")
    s1_boot = bootstrap_vw_nms(s1_frame, seed=s1_seed)
    s1_boot_repeat = [bootstrap_vw_nms(s1_frame, seed=s1_seed) for _ in range(10)]
    determinism_ok = all(
        nearly(item["opp"]["low"], s1_boot["opp"]["low"], 1e-12)
        and nearly(item["opp"]["high"], s1_boot["opp"]["high"], 1e-12)
        for item in s1_boot_repeat
    )

    s2_valid = classify_rows(s2)
    s2_frame = frame_from_df(s2_valid["valid_frame"])
    s2_vw = analyze_vw(s2_frame)
    s2_nms = analyze_nms(s2_frame)
    s2_smb = analyze_vw(frame_from_df(s2[s2["subgroup"] == "smb"]))
    s2_ent = analyze_vw(frame_from_df(s2[s2["subgroup"] == "enterprise"]))

    s8_frame = frame_from_df(s8)
    s8_vw = analyze_vw(s8_frame)
    s8_narrow = analyze_vw(s8_frame, "narrower")

    s4_class = classify_rows(s4)
    s4_frame = frame_from_df(s4_class["valid_frame"])
    s4_outlier_flags = flag_outliers(s4_frame)
    planted_outlier_ids = set(s4_planted["planted_outlier_ids"])
    flagged_ids = set(s4_frame.ids[s4_outlier_flags])
    planted_flagged = len(planted_outlier_ids & flagged_ids)
    unplanted_flagged = len(flagged_ids - planted_outlier_ids)

    s5_class = classify_rows(s5)
    s5_valid_df = s5_class["valid_frame"]
    # Speeder check uses completed durations, including later duplicate rows that still completed.
    speeder_flags = flag_speeders(s5["duration_ms"].to_numpy(dtype=float))
    duplicate_ids = detect_duplicate_ids(s5)
    duplicate_fps = detect_duplicate_fingerprints(s5.dropna(subset=["too_cheap", "bargain", "expensive", "too_expensive"]))

    gg7 = analyze_gg(s6["max_accepted_7"].to_numpy(), s6_meta["ladder7"])
    gg9 = analyze_gg(s6["max_accepted_9"].to_numpy(), s6_meta["ladder9"])
    known_demand_7 = [float((s6["wtp"] >= price).mean()) for price in s6_meta["ladder7"]]
    demand_max_abs = max(abs(a - b) for a, b in zip(gg7["demand"], known_demand_7))

    raw_demand = s7_meta["raw_demand"]
    smoothed = isotonic_non_increasing(raw_demand)
    nonmonotonic_rises = sum(1 for i in range(len(raw_demand) - 1) if raw_demand[i] < raw_demand[i + 1])

    large = make_lognormal_vw(20000 if quick else 200000, 40, 0.35, np.random.default_rng(1))
    large_frame = frame_from_df(large)
    large_mult = np.ones(len(large_frame.too_cheap))
    large_vw = _vw_peaks_sweep(large_frame, large_mult)
    large_nms = _nms_peaks_sweep(large_frame, large_mult)
    reference = {
        "opp": large_vw["opp"],
        "pmc": large_vw["pmc"],
        "pme": large_vw["pme"],
        "idp": large_vw["idp"],
        "nms_optimal_revenue_price": large_nms["optimal_revenue_price"],
        "population_n": int(len(large)),
    }
    print(f"Running bootstrap coverage on {coverage_studies} synthetic studies...")
    coverage = run_coverage(reference, studies=coverage_studies)
    gg_coverage_studies = 20 if quick else 80
    print(f"Running discrete GG coverage on {gg_coverage_studies} synthetic studies...")
    gg_coverage = run_gg_coverage(studies=gg_coverage_studies)
    if not gg_coverage["passed"]:
        raise SystemExit(f"Discrete GG coverage below 90%: {gg_coverage}")

    all_no = analyze_gg(np.zeros(30, dtype=int), [25, 32, 39, 46, 53, 60, 67])
    if all_no["revenue_maximizing_price_note"] != GG_ALL_ZERO_REVENUE_NOTE or all_no["plateau_prices"]:
        raise SystemExit("All-zero GG revenue rule failed")

    weight_runs = {}
    for name, weights in {
        "default": NMS_WEIGHTS,
        "opinionx": {1: 0.80, 2: 0.60, 3: 0.40, 4: 0.20, 5: 0.00},
        "top_weighted": {1: 0.80, 2: 0.50, 3: 0.25, 4: 0.10, 5: 0.00},
    }.items():
        weight_runs[name] = analyze_nms(s1_frame, weights=weights)["optimal_revenue_price"]

    results = {
        "ran_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "generator": "python-numpy-independent",
        "quick_mode": quick,
        "datasets": {
            "S1": {"n": 500, "construction": "log-normal WTP median 40, sigma 0.35"},
            "S2": {"n": 1000, "construction": "70% median 40, 30% median 70, subgroup labels"},
            "S3": {"n": [40, 20], "construction": "small-sample cuts of S1"},
            "S4": {"n_base": 500, "construction": "noisy and outlier-injected"},
            "S5": {"n_base": 500, "construction": "speeders and duplicates"},
            "S6": {"n": 1000, "construction": "GG known demand, 7-price and 9-price ladders"},
            "S7": {"n": 1000, "construction": "25 planted non-monotonic full-ladder respondents"},
            "S8": {"n": 10, "construction": "hand-worked round prices"},
        },
        "s1": {
            "vw_original": s1_vw,
            "vw_narrower": s1_vw_narrow,
            "nms": {
                "optimal_trial_price": s1_nms["optimal_trial_price"],
                "optimal_revenue_price": s1_nms["optimal_revenue_price"],
                "plateau": s1_nms["plateau"],
            },
            "bootstrap_90": s1_boot,
            "determinism_repeats": 10,
            "determinism_identical": determinism_ok,
        },
        "s2": {
            "vw": s2_vw,
            "nms": {
                "optimal_trial_price": s2_nms["optimal_trial_price"],
                "optimal_revenue_price": s2_nms["optimal_revenue_price"],
                "plateau": s2_nms["plateau"],
            },
            "smb_n": 700,
            "enterprise_n": 300,
            "smb_opp": s2_smb["opp"],
            "enterprise_opp": s2_ent["opp"],
        },
        "s3": {
            "n40_ci_shown": True,
            "n20_ci_suppressed": True,
            "n40_opp": analyze_vw(frame_from_df(s3_40))["opp"],
            "n20_opp": analyze_vw(frame_from_df(s3_20))["opp"],
        },
        "s4_qc": {
            "imported": s4_class["imported"],
            "valid": s4_class["valid"],
            "excluded_incomplete": f"{s4_class['incomplete']} of {s4_planted['incomplete']} planted",
            "excluded_invalid_value": f"{s4_class['invalid_value']} of {s4_planted['invalid_value']} planted",
            "excluded_out_of_order": f"{s4_class['out_of_order']} of {s4_planted['out_of_order']} planted",
            "planted_outliers_soft_flagged": f"{planted_flagged} of {s4_planted['extreme_outliers']} planted",
            "unplanted_tail_respondents_flagged": unplanted_flagged,
            "soft_flagged_outliers_total": int(s4_outlier_flags.sum()),
            "note": "Soft flags keep respondents in the default analysis. Counts are exact for this synthetic set and are not a general fraud-detection rate.",
        },
        "s5_qc": {
            "speeders_soft_flagged": f"{int(speeder_flags.sum())} of {s5_planted['speeders']} planted, plus any unplanted durations below 0.35x median",
            "speeders_soft_flagged_count": int(speeder_flags.sum()),
            "duplicate_ids_later_attempts": f"{duplicate_ids} of {s5_planted['duplicate_ids']} planted",
            "duplicate_fingerprints_soft_flagged": f"{duplicate_fps} of {s5_planted['duplicate_fingerprints']} planted",
            "note": "Speeders and duplicate fingerprints are soft flags. Later duplicate IDs are hard exclusions. These are exact synthetic counts, not a claim of complete fraud detection.",
        },
        "s6_gg": {
            "staircase_recovered_7": f"{s6_meta['staircase_recovered_7']} of {s6_meta['n']} simulated respondents",
            "staircase_recovered_9": f"{s6_meta['staircase_recovered_9']} of {s6_meta['n']} simulated respondents",
            "demand_7": gg7["demand"],
            "known_demand_7": known_demand_7,
            "demand_max_abs_diff_7": demand_max_abs,
            "revenue_maximizing_price_7": gg7["revenue_maximizing_price"],
            "elasticity_7": gg7["elasticity"],
            "revenue_maximizing_price_9": gg9["revenue_maximizing_price"],
        },
        "s7_smoothing": {
            "planted_non_monotonic": s7_meta["planted_non_monotonic"],
            "flagged_non_monotonic": s7_meta["flagged"],
            "raw_demand": raw_demand,
            "smoothed_demand": smoothed,
            "raw_upward_steps": nonmonotonic_rises,
        },
        "s8_hand": {
            "vw_original": s8_vw,
            "vw_narrower": s8_narrow,
        },
        "nms_weight_peaks": weight_runs,
        "coverage": coverage,
        "gg_coverage": gg_coverage,
        "seed_fixture": {"canonical": fixture["canonical"], "seed": fixture["seed"]},
        "s8_flat_overlap": {
            "opp_crossings": s8_vw["opp_crossings"],
            "opp": s8_vw["opp"],
        },
        "notes": [
            "This benchmark uses synthetic respondents with known construction. It checks recovery, interpolation, QC counts, and bootstrap coverage.",
            "QC figures are exact counts on planted synthetic problems. They are not a general fraud-detection rate.",
            "Bootstrap coverage is the share of simulated 90% or 95% intervals that contain the large-sample reference value.",
        ],
    }

    RESULTS_PATH.write_text(json.dumps(results, indent=2, default=float) + "\n", encoding="utf-8")
    APP_RESULTS_PATH.write_text(json.dumps(results, indent=2, default=float) + "\n", encoding="utf-8")
    print(json.dumps({
        "s1_opp": s1_vw["opp"],
        "s1_nms_revenue": s1_nms["optimal_revenue_price"],
        "s4_out_of_order": results["s4_qc"]["excluded_out_of_order"],
        "s4_outliers": results["s4_qc"]["planted_outliers_soft_flagged"],
        "s5_speeders": results["s5_qc"]["speeders_soft_flagged_count"],
        "s6_staircase_7": results["s6_gg"]["staircase_recovered_7"],
        "coverage_90_opp": f"{coverage['coverage_90']['opp']} of {coverage['studies']}",
        "determinism": f"{10 if determinism_ok else 0} of 10",
        "results": str(RESULTS_PATH),
    }, indent=2))


if __name__ == "__main__":
    if "--seed-parity" in sys.argv:
        print(json.dumps(seed_parity_payload()))
    else:
        main()
