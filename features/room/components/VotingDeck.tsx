"use client";
import { useTranslations } from "next-intl";
import { DECK, type VoteValue } from "@/lib/constants";
export function VotingDeck({ selected, roundOpen, observer, onVote }: { selected?: string; roundOpen: boolean; observer: boolean; onVote: (value: VoteValue) => void }) {
  const t = useTranslations("Voting");
  const disabled = !roundOpen || observer;
  const message = observer && roundOpen
    ? t("observerMessage")
    : !roundOpen ? t("waitingRound") : selected ? null : t("privateVote");
  return <section className={`voting-dock ${observer && roundOpen ? "observer-deck" : ""}`} aria-label={t("deckLabel")}>
    <div className="deck-caption"><strong>{observer && roundOpen ? t("observerMode") : t("chooseCard")}</strong>{message && <span>{message}</span>}</div>
    <div className="deck-cards">{DECK.map(value => <button key={value} disabled={disabled} className={selected === value ? "selected" : ""} aria-pressed={selected === value} onClick={() => onVote(value)}>{value}</button>)}</div>
  </section>;
}
