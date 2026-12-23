"use client";
import { useState } from "react";
import { Eye, RotateCcw, Sparkles, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { DECK, type VoteValue } from "@/lib/constants";
import type { PokerTask, Round } from "@/lib/types";

export function HostControls({ task, round, canReveal, canRestart, suggestedEstimate, onReveal, onRestart, onCancel, onFinalize }: { task?: PokerTask; round?: Round; canReveal: boolean; canRestart: boolean; suggestedEstimate: VoteValue | null; onReveal: () => void; onRestart: () => void; onCancel: () => void; onFinalize: (estimate: string) => void }) {
  const t = useTranslations("Voting");
  const tCommon = useTranslations("Common");
  const tErrors = useTranslations("Errors");
  const [estimate, setEstimate] = useState(suggestedEstimate ?? "");
  if (!task || !round) return null;
  if (round.status === "voting") return <div className="host-controls"><button className="reveal-button" disabled={!canReveal} onClick={onReveal}><Eye size={17} />{t("reveal")}</button><button className="soft-button" onClick={onCancel}><X size={16} />{t("cancelRound")}</button><span>{canReveal ? t("canReveal") : t("needVote")}</span></div>;
  if (round.status === "revealed") return <div className="host-controls final"><button className="soft-button" disabled={!canRestart} onClick={onRestart}><RotateCcw size={16} />{t("newRound")}</button>{!canRestart && <span role="status">{tErrors("NO_ELIGIBLE_VOTERS")}</span>}<label>{t("finalEstimate")}<select value={estimate} onChange={e => setEstimate(e.target.value)}><option value="">{tCommon("choose")}</option>{DECK.map(value => <option key={value}>{value}</option>)}</select></label><button className="reveal-button" disabled={!estimate} onClick={() => onFinalize(estimate)}><Sparkles size={16} />{t("finishTask")}</button></div>;
  return null;
}
