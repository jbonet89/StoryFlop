"use client";
import { useRef, useState, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import { DECK, type VoteValue } from "@/lib/constants";
export function VotingDeck({ selected, roundOpen, observer, onVote }: { selected?: string; roundOpen: boolean; observer: boolean; onVote: (value: VoteValue) => Promise<boolean> }) {
  const t = useTranslations("Voting");
  const disabled = !roundOpen || observer;
  const [pendingVote, setPendingVote] = useState<VoteValue>();
  const latestRequest = useRef(0);
  const voteQueue = useRef(Promise.resolve());
  const displayedVote = pendingVote ?? selected;

  function selectCard(value: VoteValue) {
    if (disabled || value === displayedVote) return;
    setPendingVote(value);
    const request = ++latestRequest.current;

    voteQueue.current = voteQueue.current.then(async () => {
      if (request !== latestRequest.current) return;
      try {
        await onVote(value);
      } finally {
        if (request === latestRequest.current) setPendingVote(undefined);
      }
    });
  }
  const message = observer && roundOpen
    ? t("observerMessage")
    : !roundOpen ? t("waitingRound") : displayedVote ? null : t("privateVote");
  return <section className={`voting-dock ${observer && roundOpen ? "observer-deck" : ""}`} aria-label={t("deckLabel")}>
    <div className="deck-caption"><strong>{observer && roundOpen ? t("observerMode") : t("chooseCard")}</strong>{message && <span>{message}</span>}</div>
    <div className="deck-cards">{DECK.map((value, index) => {
      const position = (index / (DECK.length - 1)) * 2 - 1;
      const fanStyle = {
        "--card-angle": `${position * 9}deg`,
        "--card-offset": `${position ** 2 * 12}px`,
      } as CSSProperties;
      return <div key={value} className="deck-card-slot" style={fanStyle}>
        <button disabled={disabled} className={displayedVote === value ? "selected" : ""} aria-pressed={displayedVote === value} onClick={() => selectCard(value)}>{value}</button>
      </div>;
    })}</div>
  </section>;
}
