"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { FlyingReactions, type ReactionAnimation } from "@/features/room/components/FlyingReaction";

const participants = [
  { character: "panda", avatar: "🐼", name: "Ana", voted: true },
  { character: "octopus", avatar: "🐙", name: "Marc", voted: true },
  { character: "lion", avatar: "🦁", name: "Leo", voted: false },
  { character: "frog", avatar: "🐸", name: "Sofía", voted: false },
  { character: "fox", avatar: "🦊", name: "", voted: true },
];

export function LandingTable() {
  const t = useTranslations("Room");
  const members = useTranslations("Members");
  const tableRef = useRef<HTMLDivElement>(null);
  const [animations, setAnimations] = useState<ReactionAnimation[]>([]);
  const votedCount = participants.filter(participant => participant.voted).length;
  const removeAnimation = useCallback((eventId: string) => {
    setAnimations(current => current.filter(animation => animation.eventId !== eventId));
  }, []);

  useEffect(() => {
    function launch(emoji: string, sender: string, target: string) {
      if (document.hidden) return;
      const table = tableRef.current;
      const from = table?.querySelector(`[data-character="${sender}"]`)?.getBoundingClientRect();
      const to = table?.querySelector(`[data-character="${target}"]`)?.getBoundingClientRect();
      if (!from || !to || !from.width || !to.width) return;
      if (from.bottom < 0 || from.top > window.innerHeight || to.bottom < 0 || to.top > window.innerHeight) return;
      setAnimations(current => [...current, {
        eventId: `landing-${sender}-${Date.now()}`,
        emoji, scale: 1,
        senderMemberId: sender, targetMemberId: target,
        senderName: sender, targetName: target,
        from: { x: from.left + from.width / 2, y: from.top + from.height / 2 },
        to: { x: to.left + to.width / 2, y: to.top + to.height / 2 },
      }]);
    }

    let bananaInterval: number | undefined;
    let airplaneInterval: number | undefined;
    const firstBanana = window.setTimeout(() => {
      launch("🍌", "lion", "frog");
      bananaInterval = window.setInterval(() => launch("🍌", "lion", "frog"), 15_000);
    }, 1_200);
    const firstAirplane = window.setTimeout(() => {
      launch("✈️", "panda", "fox");
      airplaneInterval = window.setInterval(() => launch("✈️", "panda", "fox"), 15_000);
    }, 4_200);
    const clearAnimations = () => setAnimations([]);
    window.addEventListener("scroll", clearAnimations, true);
    window.addEventListener("resize", clearAnimations);
    document.addEventListener("visibilitychange", clearAnimations);
    return () => {
      window.clearTimeout(firstBanana);
      window.clearTimeout(firstAirplane);
      window.clearInterval(bananaInterval);
      window.clearInterval(airplaneInterval);
      window.removeEventListener("scroll", clearAnimations, true);
      window.removeEventListener("resize", clearAnimations);
      document.removeEventListener("visibilitychange", clearAnimations);
    };
  }, []);

  return <>
    <div ref={tableRef} className="mini-table" aria-hidden="true">
      <div className="mini-felt">
        <span>{t("votingInProgress")}</span>
        <strong title={t("progress", { voted: votedCount, total: participants.length })}>{votedCount} / {participants.length}</strong>
        <div className="felt-cards">
          {participants.map((participant, index) => <span key={participant.character} className={`felt-card${index < votedCount ? " done" : ""}`} />)}
        </div>
      </div>
      {participants.map((participant, index) => <div key={participant.character} className={`mini-seat mini-seat-${index + 1}${participant.character === "fox" ? " me" : ""}`}>
        <span className="mini-avatar" data-character={participant.character}>
          <span>{participant.avatar}</span><i />
        </span>
        <strong>{participant.name || members("you")}</strong>
        <span className={participant.voted ? "vote-card mini-vote" : "mini-vote-pending"}>{participant.voted ? "✦" : "···"}</span>
      </div>)}
    </div>
    {animations.length > 0 && <FlyingReactions animations={animations} onComplete={removeAnimation} />}
  </>;
}
