import Stripe from "stripe";
import { PLAN_CATALOG, planFromCheckout, seatLimitForPlan, type CheckoutPlan } from "./plans";
import {
  findWorkspaceByStripeCustomer,
  getWorkspace,
  markStudyPurchased,
  updateWorkspaceBilling,
} from "@/lib/store";

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function webhookConfigured(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key);
}

export async function createCheckoutSession(input: {
  workspaceId: string;
  customerEmail: string;
  plan: CheckoutPlan;
  studyId?: string | null;
  origin: string;
}): Promise<{ url: string } | { error: string; status: number }> {
  const stripe = getStripe();
  if (!stripe) {
    return { error: "Billing is not configured in this environment.", status: 503 };
  }
  const catalog = PLAN_CATALOG[input.plan];
  const recurring =
    "interval" in catalog
      ? { interval: catalog.interval }
      : undefined;
  const session = await stripe.checkout.sessions.create({
    mode: recurring ? "subscription" : "payment",
    customer_email: input.customerEmail,
    success_url: `${input.origin}/pricing?checkout=success`,
    cancel_url: `${input.origin}/pricing?checkout=cancel`,
    metadata: {
      workspace_id: input.workspaceId,
      plan: input.plan,
      study_id: input.studyId ?? "",
    },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: catalog.amountCents,
          product_data: { name: `Pricing Research Studio ${catalog.name}` },
          ...(recurring ? { recurring } : {}),
        },
      },
    ],
  });
  if (!session.url) return { error: "Stripe did not return a checkout URL.", status: 502 };
  return { url: session.url };
}

export async function createPortalSession(input: {
  workspaceId: string;
  origin: string;
}): Promise<{ url: string } | { error: string; status: number }> {
  const stripe = getStripe();
  if (!stripe) return { error: "Billing is not configured in this environment.", status: 503 };
  const workspace = await getWorkspace(input.workspaceId);
  if (!workspace?.stripeCustomerId) {
    return { error: "No Stripe customer is on file for this workspace.", status: 400 };
  }
  const session = await stripe.billingPortal.sessions.create({
    customer: workspace.stripeCustomerId,
    return_url: `${input.origin}/pricing`,
  });
  return { url: session.url };
}

export function constructWebhookEvent(rawBody: string, signature: string | null): Stripe.Event {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !secret) {
    throw new Error("unconfigured");
  }
  if (!signature) {
    throw new Error("missing_signature");
  }
  return stripe.webhooks.constructEvent(rawBody, signature, secret);
}

export async function applyStripeEvent(event: Stripe.Event): Promise<void> {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const workspaceId = session.metadata?.workspace_id;
    const planKey = session.metadata?.plan as CheckoutPlan | undefined;
    if (!workspaceId || !planKey) return;
    const plan = planFromCheckout(planKey);
    await updateWorkspaceBilling(workspaceId, {
      plan,
      stripeCustomerId: typeof session.customer === "string" ? session.customer : session.customer?.id ?? null,
      stripeSubscriptionId:
        typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null,
      billingInterval: planKey.endsWith("year") ? "year" : planKey.endsWith("month") ? "month" : null,
      subscriptionStatus: "active",
      seatLimit: seatLimitForPlan(plan),
    });
    if (plan === "per_study" && session.metadata?.study_id) {
      await markStudyPurchased(workspaceId, session.metadata.study_id, session.id);
    }
    return;
  }
  if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
    const subscription = event.data.object as Stripe.Subscription;
    const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
    const workspace = await findWorkspaceByStripeCustomer(customerId);
    if (!workspace) return;
    if (event.type === "customer.subscription.deleted" || subscription.status === "canceled") {
      await updateWorkspaceBilling(workspace.id, {
        plan: "free",
        subscriptionStatus: "canceled",
        stripeSubscriptionId: subscription.id,
        seatLimit: 1,
      });
      return;
    }
    await updateWorkspaceBilling(workspace.id, {
      subscriptionStatus: subscription.status,
      stripeSubscriptionId: subscription.id,
    });
  }
}
