"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { getMemberRoundMode, type VotingProgress } from "@/lib/participation";
import type { Member, Participation } from "@/lib/types";

export const FELT_CARD_LIMIT = 8;

interface FeltVoteProgressProps {
  members: Member[];
  participations: Participation[];
  progress: VotingProgress;
  roundActive: boolean;
}

export function FeltVoteProgress({ members, participations, progress, roundActive }: FeltVoteProgressProps) {
  const t = useTranslations("Room");
  const reducedMotion = useReducedMotion();

  if (members.length <= FELT_CARD_LIMIT) {
    return (
      <div className="felt-cards" aria-hidden="true">
        {members.map(member => {
          const participation = participations.find(item => item.member_id === member.id);
          const observer = getMemberRoundMode(member, participation) === "observer";
          return <span
            key={member.id}
            className={observer ? "felt-card observer" : participation?.has_voted ? "felt-card done" : "felt-card"}
            title={observer ? t("observerDot", { name: member.display_name }) : member.display_name}
          />;
        })}
      </div>
    );
  }

  if (!roundActive) {
    return <p className="felt-member-count">{t("participantCount", { count: members.length })}</p>;
  }

  if (!progress.hasVoters) return null;

  const { votedCount, voterCount } = progress;
  const label = t("progress", { voted: votedCount, total: voterCount });

  return (
    <div className="felt-counter" data-voted={votedCount} data-total={voterCount}>
      <span className="sr-only" aria-live="polite">{label}</span>
      <div className="felt-counter-numbers" aria-hidden="true">
        <span className="felt-counter-window" style={{ width: `${String(voterCount).length}ch` }}>
          {reducedMotion ? (
            <span className="felt-counter-value">{votedCount}</span>
          ) : (
            <AnimatePresence initial={false}>
              <motion.span
                className="felt-counter-value"
                key={votedCount}
                initial={{ y: 8, opacity: 0, filter: "blur(2px)" }}
                animate={{ y: 0, opacity: 1, filter: "blur(0px)", transition: { duration: .23, delay: .07, ease: [.22, 1, .36, 1] } }}
                exit={{ y: -8, opacity: 0, filter: "blur(2px)", transition: { duration: .16, ease: "easeIn" } }}
              >
                {votedCount}
              </motion.span>
            </AnimatePresence>
          )}
        </span>
        <span className="felt-counter-divider">/</span>
        <span className="felt-counter-total">{voterCount}</span>
      </div>
      <div className="felt-counter-track" aria-hidden="true">
        <motion.span
          initial={false}
          animate={{ scaleX: votedCount / voterCount }}
          transition={{ duration: reducedMotion ? 0 : .28, ease: [.22, 1, .36, 1] }}
        />
      </div>
    </div>
  );
}
