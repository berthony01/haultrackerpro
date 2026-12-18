// Locked Batch C: contract workflow tools resolve the EFFECTIVE recruiter
// tier, so agency Team (included Growth) and agency Growth (included Fleet)
// owners get what Pricing and UI capabilities promise. Standalone-only checks
// blocked paying agency customers. Manual_beta and dual-entitlement conflict
// stay excluded because effective_recruiter_tier returns neither growth nor
// fleet for them. Carrier settlement issuance is untouched (standalone only).
export async function hasContractTier(
  admin: { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }> },
  recruiterId: string,
): Promise<boolean> {
  const { data, error } = await admin.rpc("effective_recruiter_tier", {
    _recruiter_id: recruiterId,
  });
  if (error) {
    console.error("effective_recruiter_tier failed", { code: "tier_check_failed" });
    return false;
  }
  return data === "growth" || data === "fleet";
}
