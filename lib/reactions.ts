export const MAX_REACTIONS_PER_OPEN = 5;
export const REACTION_SEND_INTERVAL_MS = 200;
export const REACTION_HOLD_THRESHOLD_MS = 400;
export const REACTION_MAX_HOLD_MS = 1500;
export const MAX_REACTION_SCALE = 3;

export type ReactionMotionKind = "sticky" | "airplane" | "hop" | "gallop" | "run" | "expression" | "bounce";

const STICKY_REACTIONS = new Set(["💩", "🧠", "🍌"]);
const EXPRESSION_REACTIONS = new Set(["😂", "🔥", "👏", "🤔"]);

export function reactionMotionKind(emoji: string): ReactionMotionKind {
  if (STICKY_REACTIONS.has(emoji)) return "sticky";
  if (EXPRESSION_REACTIONS.has(emoji)) return "expression";
  if (emoji === "✈️") return "airplane";
  if (emoji === "🐒" || emoji === "🐸") return "hop";
  if (emoji === "🫏" || emoji === "🦄") return "gallop";
  if (emoji === "🐔") return "run";
  return "bounce";
}

export function advanceReactionBurst(currentCount: number) {
  const count = Math.min(currentCount + 1, MAX_REACTIONS_PER_OPEN);
  return { count, shouldClose: count === MAX_REACTIONS_PER_OPEN };
}

export function reactionSendDelay(selectionIndex: number) {
  return Math.max(0, selectionIndex) * REACTION_SEND_INTERVAL_MS;
}

export function reactionScaleForHold(durationMs: number) {
  if (durationMs < REACTION_HOLD_THRESHOLD_MS) return 1;
  const progress = Math.min(Math.max(durationMs, 0), REACTION_MAX_HOLD_MS) / REACTION_MAX_HOLD_MS;
  return Math.min(MAX_REACTION_SCALE, 1 + progress * (MAX_REACTION_SCALE - 1));
}
