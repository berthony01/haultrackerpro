// Re-audit fix (Dec 18, 2026): group membership enforcement for the
// driver mapped to a dispatch group. Help text alone warned dispatch to
// check the driver is in the group; nothing verified it. The adapter now
// calls Bot API getChatMember for the mapped driver after a successful
// /bind and when a /load review card is proposed, and appends this
// warning when the driver is out of the group or membership cannot be
// verified. Best-effort and non-blocking: a membership lookup failure
// never undoes a bind or a proposal, and no private money is named.

export type ChatMemberState = "in" | "out" | "unknown";

/** Classify a Bot API getChatMember result. Only the status fields are
 * read; names and ids from the result are never rendered or logged. */
export function classifyChatMember(result: unknown): ChatMemberState {
  if (!result || typeof result !== "object") return "unknown";
  const status = (result as { status?: unknown }).status;
  if (status === "creator" || status === "administrator" || status === "member") {
    return "in";
  }
  if (status === "restricted") {
    return (result as { is_member?: unknown }).is_member === true ? "in" : "out";
  }
  if (status === "left" || status === "kicked") return "out";
  return "unknown";
}

/** Warning appended to the bind reply / load review card, or null when
 * the driver is confirmed in the group. */
export function membershipWarningText(state: ChatMemberState): string | null {
  if (state === "in") return null;
  if (state === "out") {
    return "⚠️ The driver mapped to this group is not in this Telegram group, so they will not see this here. Add the driver to the group, or send the load another way. The load still lands on their HaulTrackerPro board after Confirm.";
  }
  return "⚠️ Could not verify the mapped driver is in this Telegram group. Check the driver and safety staff are in the group before you rely on group alerts. Private money never posts to a group.";
}
