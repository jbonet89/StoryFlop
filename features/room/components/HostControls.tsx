"use client";
import { useState } from "react";
import { Eye, RotateCcw, Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { DECK, type VoteValue } from "@/lib/constants";
import type { PokerTask, Round } from "@/lib/types";

export function HostControls({ task, round, canReveal, allVoted, canRestart, suggestedEstimate, onReveal, onRestart, onCancel, onFinalize }: {
  task?: PokerTask;
  round?: Round;
  canReveal: boolean;
  allVoted: boolean;
  canRestart: boolean;
  suggestedEstimate: VoteValue | null;
  onReveal: () => void;
  onRestart: () => void;
  onCancel: () => void;
  onFinalize: (estimate: string) => void;
}) {
  const t = useTranslations("Voting");
  const tCommon = useTranslations("Common");
  const tErrors = useTranslations("Errors");
  const [estimate, setEstimate] = useState(suggestedEstimate ?? "");
  if (!task || !round) return null;

  if (round.status === "voting") return (
    <div className="table-host-controls host-controls">
      <button type="button" className="first-task-button table-round-primary" disabled={!canReveal} onClick={onReveal}><Eye size={18} />{t("reveal")}</button>
      {!allVoted && <span className="table-round-help" role="status">{canReveal ? t("canReveal") : t("needVote")}</span>}
      <button type="button" className="table-round-secondary" onClick={onCancel}><X size={15} />{t("cancelRound")}</button>
    </div>
  );
  if (round.status === "revealed") return (
    <div className="table-host-controls host-controls final">
      <label className="table-estimate-label">{t("finalEstimate")}
        <select value={estimate} onChange={event => setEstimate(event.target.value)}>
          <option value="">{tCommon("choose")}</option>
          {DECK.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <button type="button" className="first-task-button table-round-primary" disabled={!estimate} onClick={() => onFinalize(estimate)}><Check size={18} />{t("confirmEstimate")}</button>
      <button type="button" className="table-round-secondary" disabled={!canRestart} onClick={onRestart}><RotateCcw size={15} />{t("newRound")}</button>
      {!canRestart && <span className="table-round-help" role="status">{tErrors("NO_ELIGIBLE_VOTERS")}</span>}
    </div>
  );
  return null;
}
