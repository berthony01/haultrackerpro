// Proven-invalid Checkout Session recovery.
//
// Runtime-neutral: no Deno globals, no Stripe SDK, no Supabase import,
// no environment reads. All I/O flows through the injected expire
// callback so this module is directly importable by Vitest and by both
// checkout orchestrators without coupling them to the business
// checkout claim layer.

export interface ExpirableCheckoutSession {
  id: string;
  status: string;
}

/**
 * Expire one proven-invalid Checkout Session and confirm Stripe reports
 * that exact session as expired. Returns false on any throw, missing
 * session, identity drift, or non-expired result. Callers must clear
 * stored claim or intent state only after this returns true, and must
 * not create a replacement session in the same attempt when it returns
 * false, so a wrong-price session never stays payable beside a fresh
 * one. Transient read failures must never reach this helper.
 */
export async function expireCheckoutSessionAndConfirm(
  expireSession: (
    sessionId: string,
  ) => Promise<ExpirableCheckoutSession | null>,
  expectedSessionId: string,
): Promise<boolean> {
  if (typeof expectedSessionId !== "string" || expectedSessionId === "") {
    return false;
  }
  let expired: ExpirableCheckoutSession | null;
  try {
    expired = await expireSession(expectedSessionId);
  } catch {
    return false;
  }
  return !!expired &&
    expired.id === expectedSessionId &&
    expired.status === "expired";
}
