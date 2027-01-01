import { applyStripeEvent, constructWebhookEvent, webhookConfigured } from "@/lib/billing/stripe";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!webhookConfigured()) {
    return json({ error: "Stripe webhook is not configured." }, 503);
  }
  const rawBody = await request.text();
  try {
    const event = constructWebhookEvent(rawBody, request.headers.get("stripe-signature"));
    await applyStripeEvent(event);
    return json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "invalid";
    if (message === "unconfigured") return json({ error: "Stripe webhook is not configured." }, 503);
    return json({ error: "Invalid Stripe signature." }, 400);
  }
}
