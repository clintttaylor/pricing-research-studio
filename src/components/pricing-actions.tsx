"use client";

import { useState } from "react";

export function PricingActions({ plan, label }: { plan: string; label: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function checkout() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Checkout is unavailable.");
        return;
      }
      window.location.href = data.url;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" className="mt-4 rounded-lg bg-teal-700 px-3 py-2 text-sm text-white" onClick={checkout} disabled={busy}>
        {busy ? "Opening checkout..." : label}
      </button>
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

export function PortalButton() {
  const [error, setError] = useState<string | null>(null);
  async function openPortal() {
    const response = await fetch("/api/billing/portal", { method: "POST" });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Customer portal is unavailable.");
      return;
    }
    window.location.href = data.url;
  }
  return (
    <div>
      <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={openPortal}>
        Open customer portal
      </button>
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
