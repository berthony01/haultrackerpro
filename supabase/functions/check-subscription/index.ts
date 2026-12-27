import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import {
  DRIVER_PLAN_PRICE_ENV,
  decideDriverCheckSubscription,
  hasGenuineDriverManualOverride,
  resolveDriverPlanKey,
  resolveDriverStripeCustomerId,
  DriverBillingConflictError,
  type DriverPriceConfig,
} from "../_shared/driver-billing.ts";
import {
  epochSecondsToIso,
  getStripeSubscriptionPeriod,
} from "../_shared/stripe-billing-catalog.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: Record<string, unknown>) => {
  console.log(`[CHECK-SUBSCRIPTION] ${step}${details ? ` - ${JSON.stringify(details)}` : ''}`);
};

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseService = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    logStep("Function started");

    const driverPriceConfig: DriverPriceConfig = {
      pro_monthly: Deno.env.get(DRIVER_PLAN_PRICE_ENV.pro_monthly),
      pro_yearly: Deno.env.get(DRIVER_PLAN_PRICE_ENV.pro_yearly),
    };

    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { /* no body is fine */ }
    if (body?.action === "expire_trials") {
      logStep("expire_trials called but trials are removed — no-op");
      return json({ ok: true, deprecated: true }, 200);
    }

    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY is not set");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ subscribed: false }, 200);
    }

    const supabaseAnon = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? ""
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseAnon.auth.getUser(token);
    if (userError) {
      logStep("Auth failed, returning unsubscribed", { message: userError.message });
      return json({ subscribed: false }, 200);
    }
    const user = userData.user;
    if (!user) throw new Error("User not authenticated");
    logStep("User authenticated", { userId: user.id });

    const { data: existingSub } = await supabaseService
      .from("subscriptions")
      .select("status, plan_key, stripe_customer_id, stripe_subscription_id, trial_end, current_period_end")
      .eq("user_id", user.id)
      .maybeSingle();

    const { data: profile } = await supabaseService
      .from("profiles")
      .select("subscription_status, subscription_expires_at, stripe_subscription_id")
      .eq("user_id", user.id)
      .maybeSingle();

    // Only a genuine manual override (Pro with no Stripe subscription id
    // and no expired trial or period) is preserved against Stripe state.
    // A stored active status or profile pro flag on a Stripe-backed row
    // is just the last sync of that subscription and must not block a
    // downgrade when Stripe says the subscription ended.
    const hasManualOverride = hasGenuineDriverManualOverride(
      existingSub,
      profile,
      Date.now(),
    );
    const storedSubscribed = hasManualOverride ||
      existingSub?.status === "active" ||
      profile?.subscription_status === "pro";

    const downgradeDriver = async (
      status: string,
      downgradeCustomerId: string | null,
    ) => {
      await supabaseService.from("subscriptions").upsert({
        user_id: user.id,
        stripe_customer_id: downgradeCustomerId,
        plan_key: "free",
        status,
        cancel_at_period_end: false,
        stripe_subscription_id: null,
        stripe_price_id: null,
        current_period_start: null,
        current_period_end: null,
        trial_start: null,
        trial_end: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      await supabaseService.from("profiles").update({
        subscription_status: "free",
        subscription_plan: null,
        stripe_subscription_id: null,
        subscription_expires_at: null,
        ...(downgradeCustomerId
          ? { stripe_customer_id: downgradeCustomerId }
          : {}),
      }).eq("user_id", user.id);
    };

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

    let customerId: string | null;
    try {
      customerId = await resolveDriverStripeCustomerId(supabaseService, stripe, user.id, driverPriceConfig);
    } catch (e) {
      if (e instanceof DriverBillingConflictError) {
        logStep("Driver billing conflict detected, failing closed, preserving stored state", { message: e.message });
        return json({ subscribed: storedSubscribed, conflict: true }, 200);
      }
      throw e;
    }

    if (!customerId) {
      logStep("No driver Stripe customer on file");
      if (hasManualOverride) {
        logStep("Manual override found, preserving");
        return json({ subscribed: true }, 200);
      }
      // An expired no-card trial, an expired manual period, or a stale
      // profile pro flag with no Stripe identity anywhere is settled to
      // free so reconciliation does not keep reading it as Pro.
      const hasExpiredManualState = !existingSub?.stripe_subscription_id &&
        !profile?.stripe_subscription_id &&
        ((existingSub?.status === "trialing" ||
          existingSub?.status === "active") ||
          profile?.subscription_status === "pro");
      if (hasExpiredManualState) {
        await downgradeDriver("free", existingSub?.stripe_customer_id ?? null);
      }
      return json({ subscribed: false }, 200);
    }

    let subscription: Stripe.Subscription | undefined;
    let storedSubscriptionRetrieveFailed = false;
    // The stored subscription id may live only on the profile mirror when
    // the subscriptions row is missing or has not been synced yet.
    const storedSubscriptionId = existingSub?.stripe_subscription_id ||
      profile?.stripe_subscription_id || null;
    if (storedSubscriptionId) {
      try {
        subscription = await stripe.subscriptions.retrieve(storedSubscriptionId);
      } catch (e) {
        storedSubscriptionRetrieveFailed = true;
        logStep("Stored subscription id could not be retrieved", { message: e instanceof Error ? e.message : String(e) });
      }
    }
    if (!subscription) {
      const subs = await stripe.subscriptions.list({ customer: customerId, status: "active", limit: 1 });
      subscription = subs.data[0];
    }

    // Never treat a recruiter/agency-tagged subscription as driver entitlement.
    if (subscription && subscription.metadata?.billing_context && subscription.metadata.billing_context !== "driver") {
      logStep("Ignoring non-driver subscription found on driver customer", { billingContext: subscription.metadata.billing_context });
      subscription = undefined;
    }

    if (subscription) {
      const priceId = subscription.items.data[0]?.price?.id || "";
      const planKey = resolveDriverPlanKey(priceId, driverPriceConfig);

      if (subscription.status === "active" && !planKey) {
        logStep("Active subscription uses an unrecognized price, not granting Pro", { priceId });
        return json({ subscribed: hasManualOverride }, 200);
      }

      const decision = decideDriverCheckSubscription({
        row: existingSub,
        profile,
        stripeStatus: subscription.status,
        storedSubscriptionRetrieveFailed: false,
        nowMs: Date.now(),
      });

      if (decision.action === "preserve_manual") {
        logStep("Manual override found, preserving despite terminal Stripe subscription");
        return json({ subscribed: true }, 200);
      }

      if (decision.action === "downgrade") {
        // Expired or canceled Stripe subscription: downgrade now. The
        // stored active status and profile pro flag came from this same
        // subscription and do not preserve Pro.
        await downgradeDriver(subscription.status, customerId);
        logStep("Driver downgraded, Stripe subscription terminal", { status: subscription.status });
        return json({ subscribed: false }, 200);
      }

      // Basil API: period fields live on subscription items, with the
      // top-level fields as fallback for older payload shapes. Missing
      // values become null instead of throwing on an invalid date.
      const period = getStripeSubscriptionPeriod(subscription);
      const subscriptionEnd = epochSecondsToIso(period.endSeconds);
      const subscriptionStart = epochSecondsToIso(period.startSeconds);
      const trialStart = subscription.trial_start ? new Date(subscription.trial_start * 1000).toISOString() : null;
      const trialEnd = subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null;
      const productId = subscription.items.data[0]?.price?.product ?? null;

      await supabaseService.from("subscriptions").upsert({
        user_id: user.id,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscription.id,
        stripe_price_id: priceId,
        plan_key: planKey ?? "free",
        status: subscription.status,
        cancel_at_period_end: subscription.cancel_at_period_end,
        current_period_start: subscriptionStart,
        current_period_end: subscriptionEnd,
        trial_start: trialStart,
        trial_end: trialEnd,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });

      await supabaseService.from("profiles").update({
        subscription_status: decision.subscribed ? "pro" : "free",
        subscription_plan: planKey,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscription.id,
        subscription_expires_at: subscriptionEnd,
      }).eq("user_id", user.id);

      logStep("Subscription synced", { status: subscription.status, planKey });
      return json({ subscribed: decision.subscribed, product_id: productId, subscription_end: subscriptionEnd }, 200);
    }

    const noSubscriptionDecision = decideDriverCheckSubscription({
      row: existingSub,
      profile,
      stripeStatus: null,
      storedSubscriptionRetrieveFailed,
      nowMs: Date.now(),
    });

    if (noSubscriptionDecision.action === "preserve_manual") {
      logStep("Manual override found, preserving status despite no live Stripe subscription");
      return json({ subscribed: true }, 200);
    }

    if (noSubscriptionDecision.action === "preserve_stored_transient") {
      // The stored Stripe subscription could not be read. Preserve stored
      // state untouched rather than downgrading on a transient failure.
      logStep("Stored subscription unreadable, preserving stored state");
      return json({ subscribed: noSubscriptionDecision.subscribed }, 200);
    }

    await downgradeDriver("free", customerId);
    return json({ subscribed: false }, 200);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: msg });
    return json({ error: "Unable to check subscription status." }, 500);
  }
});
