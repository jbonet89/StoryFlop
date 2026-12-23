"use client";
import { Eye, Vote } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ParticipationMode, RoundStatus } from "@/lib/types";

export function ParticipationModeToggle({
  preference,
  currentMode,
  roundStatus,
  changing,
  onChange,
}: {
  preference: ParticipationMode;
  currentMode?: ParticipationMode;
  roundStatus?: RoundStatus;
  changing: boolean;
  onChange: (mode: ParticipationMode) => void;
}) {
  const t = useTranslations("Participation");
  const selectedMode = preference;
  const lockedRound = roundStatus === "voting" || roundStatus === "revealed";
  const pending = lockedRound && currentMode !== preference;
  const help = lockedRound
    ? t("lockedSummary", { mode: currentMode === "observer" ? t("observer") : t("voter") })
    : t("nextChange");

  return <section className="participation-control" aria-label={t("title")} aria-describedby="participation-help">
    <div className="participation-options" role="group" aria-label={lockedRound ? t("nextGroup") : t("modeGroup")}>
      <button type="button" className={selectedMode === "voter" ? "selected" : ""} aria-pressed={selectedMode === "voter"} aria-label={t("voter")} disabled={changing} onClick={() => onChange("voter")}><Vote size={15} aria-hidden="true" /><span>{t("voter")}</span></button>
      <button type="button" className={selectedMode === "observer" ? "selected" : ""} aria-pressed={selectedMode === "observer"} aria-label={t("observer")} disabled={changing} onClick={() => onChange("observer")}><Eye size={15} aria-hidden="true" /><span>{t("observer")}</span></button>
    </div>
    {pending && <p className="participation-pending" role="status">{t("nextChange")}</p>}
    <span id="participation-help" className="participation-tooltip" role="tooltip"><strong>{help}</strong>{t("observerHelp")}</span>
  </section>;
}
