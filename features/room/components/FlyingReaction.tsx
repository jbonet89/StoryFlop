"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createPortal } from "react-dom";
import { reactionMotionKind } from "@/lib/reactions";

export interface ReactionAnimation {
  eventId: string;
  emoji: string;
  scale: number;
  senderMemberId: string;
  targetMemberId: string;
  senderName: string;
  targetName: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

const EMOJI_OFFSET = 17;

interface ReactionProps {
  animation: ReactionAnimation;
  scale: number;
  onComplete: (eventId: string) => void;
}

interface ReactionFrame {
  time: number;
  x: number;
  y: number;
  rotate: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
}

function FrameReaction({ animation, onComplete, frames, duration, className, facing }: Pick<ReactionProps, "animation" | "onComplete"> & {
  frames: ReactionFrame[];
  duration: number;
  className: string;
  facing?: 1 | -1;
}) {
  const { x, y, rotate, scaleX, scaleY, opacity } = frames[0];
  return <motion.span className={`flying-reaction ${className}`} data-emoji={animation.emoji}
    initial={{ x, y, rotate, scaleX, scaleY, opacity }}
    animate={{
      x: frames.map(frame => frame.x),
      y: frames.map(frame => frame.y),
      rotate: frames.map(frame => frame.rotate),
      scaleX: frames.map(frame => frame.scaleX),
      scaleY: frames.map(frame => frame.scaleY),
      opacity: frames.map(frame => frame.opacity),
    }}
    transition={{ duration, times: frames.map(frame => frame.time), ease: "linear" }}
    onAnimationComplete={() => onComplete(animation.eventId)}>
    {facing ? <span style={{ display: "inline-block", transform: `scaleX(${facing})` }}>{animation.emoji}</span> : animation.emoji}
  </motion.span>;
}

function StickyReaction({ animation, scale, onComplete }: ReactionProps) {
  const fromX = animation.from.x - EMOJI_OFFSET;
  const fromY = animation.from.y - EMOJI_OFFSET;
  const dx = animation.to.x - animation.from.x;
  const dy = animation.to.y - animation.from.y;
  const direction = dx < 0 ? -1 : 1;
  const height = Math.min(115, Math.max(36, Math.hypot(dx, dy) * .23));
  const toX = fromX + dx;
  const toY = fromY + dy;
  const frames: ReactionFrame[] = Array.from({ length: 19 }, (_, index) => {
    const t = index / 18;
    const lift = 4 * height * t * (1 - t);
    return {
      time: t * .57,
      x: fromX + dx * t,
      y: fromY + dy * t - lift,
      rotate: direction * (-18 * Math.sin(Math.PI * t) + 10 * t),
      scaleX: scale * (1 - .06 * Math.sin(Math.PI * t)),
      scaleY: scale * (1 + .12 * Math.sin(Math.PI * t)),
      opacity: 1,
    };
  });

  // Flatten on contact, stick briefly, then slide down.
  frames.push(
    { time: .63, x: toX, y: toY + 4, rotate: direction * 8, scaleX: scale * 1.24, scaleY: scale * .72, opacity: 1 },
    { time: .71, x: toX, y: toY + 5, rotate: direction * 3, scaleX: scale * 1.09, scaleY: scale * .9, opacity: 1 },
    { time: .84, x: toX + direction * 2, y: toY + 22, rotate: direction * 4, scaleX: scale * 1.02, scaleY: scale * .98, opacity: .94 },
    { time: 1, x: toX + direction * 4, y: toY + 96, rotate: direction * 9, scaleX: scale * .9, scaleY: scale * .95, opacity: 0 },
  );
  return <FrameReaction animation={animation} onComplete={onComplete} frames={frames} duration={2.05} className="sticky-reaction" />;
}

function AirplaneReaction({ animation, scale, onComplete }: ReactionProps) {
  const fromX = animation.from.x - EMOJI_OFFSET;
  const fromY = animation.from.y - EMOJI_OFFSET;
  const dx = animation.to.x - animation.from.x;
  const dy = animation.to.y - animation.from.y;
  const distance = Math.max(Math.hypot(dx, dy), 1);
  const arcSide = dx >= 0 ? -1 : 1;
  const normalX = -dy / distance * arcSide;
  const normalY = dx / distance * arcSide;
  const curve = Math.min(95, Math.max(24, distance * .19));
  const heading = Math.atan2(dy, dx) * 180 / Math.PI + 45;
  const toX = fromX + dx;
  const toY = fromY + dy;
  const reboundX = toX - dx / distance * 13;
  // Keep the nose aligned with the tangent of the flight path.
  const frames: ReactionFrame[] = Array.from({ length: 25 }, (_, index) => {
    const t = index / 24;
    const offset = 4 * curve * t * (1 - t);
    return {
      time: t * .62,
      x: fromX + dx * t + normalX * offset,
      y: fromY + dy * t + normalY * offset,
      rotate: heading + arcSide * Math.atan2(4 * curve * (1 - 2 * t), distance) * 180 / Math.PI,
      scaleX: scale * (1 + .06 * Math.sin(Math.PI * t)),
      scaleY: scale,
      opacity: 1,
    };
  });

  const impactHeading = frames[frames.length - 1].rotate;
  const fallingHeading = 135 + Math.round((impactHeading - 135) / 360) * 360;
  frames.push(
    { time: .66, x: toX, y: toY, rotate: impactHeading - 8, scaleX: scale * .82, scaleY: scale * 1.08, opacity: 1 },
    { time: .74, x: reboundX, y: toY - 17, rotate: impactHeading + (fallingHeading - impactHeading) * .45, scaleX: scale, scaleY: scale, opacity: 1 },
    { time: .86, x: reboundX - dx / distance * 4, y: toY + 28, rotate: fallingHeading - 8, scaleX: scale * .96, scaleY: scale * .96, opacity: .8 },
    { time: 1, x: reboundX - dx / distance * 8, y: toY + 94, rotate: fallingHeading, scaleX: scale * .84, scaleY: scale * .84, opacity: 0 },
  );
  return <FrameReaction animation={animation} onComplete={onComplete} frames={frames} duration={1.9} className="airplane-reaction" />;
}

function HoppingReaction({ animation, scale, onComplete }: ReactionProps) {
  const isFrog = animation.emoji === "🐸";
  const sway = isFrog ? .35 : 1;
  const squashWidth = isFrog ? 1.24 : 1.14;
  const squashHeight = isFrog ? .68 : .78;
  const fromX = animation.from.x - EMOJI_OFFSET;
  const fromY = animation.from.y - EMOJI_OFFSET;
  const dx = animation.to.x - animation.from.x;
  const dy = animation.to.y - animation.from.y;
  const distance = Math.hypot(dx, dy);
  const direction = dx < 0 ? -1 : 1;
  const firstHeight = Math.min(110, Math.max(34, distance * (isFrog ? .26 : .22)));

  // Three progressively shorter jumps, with a brief squash at each landing.
  const jumps = [
    { from: 0, to: .5, start: .06, end: .43, height: firstHeight },
    { from: .5, to: .78, start: .48, end: .68, height: firstHeight * .56 },
    { from: .78, to: 1, start: .72, end: .89, height: firstHeight * .38 },
  ];
  const frames: ReactionFrame[] = [
    { time: 0, x: fromX, y: fromY, rotate: 0, scaleX: scale, scaleY: scale, opacity: 1 },
    { time: .05, x: fromX, y: fromY + 3, rotate: -direction * 8 * sway, scaleX: scale * (squashWidth - .02), scaleY: scale * (squashHeight + .04), opacity: 1 },
  ];

  for (const jump of jumps) {
    // Sample a parabola to keep horizontal velocity continuous through the apex.
    for (let step = 0; step <= 8; step++) {
      const t = step / 8;
      const progress = jump.from + (jump.to - jump.from) * t;
      const lift = 4 * jump.height * t * (1 - t);
      const landing = step === 8;
      const stretch = Math.sin(Math.PI * t);
      frames.push({
        time: jump.start + (jump.end - jump.start) * t,
        x: fromX + dx * progress,
        y: fromY + dy * progress - lift,
        rotate: direction * sway * (landing ? 9 : -14 * Math.cos(Math.PI * t)),
        scaleX: scale * (landing ? squashWidth : 1 - (isFrog ? .13 : .08) * stretch),
        scaleY: scale * (landing ? squashHeight : 1 + (isFrog ? .21 : .12) * stretch),
        opacity: 1,
      });
    }
  }

  // The final landing is the collision; recoil slightly before fading.
  const toX = fromX + dx;
  const toY = fromY + dy;
  frames.push(
    { time: .95, x: toX - direction * 7, y: toY - 5, rotate: -direction * 12 * sway, scaleX: scale, scaleY: scale, opacity: 1 },
    { time: 1, x: toX - direction * 10, y: toY + 4, rotate: direction * 4 * sway, scaleX: scale * .85, scaleY: scale * .85, opacity: 0 },
  );

  return <FrameReaction animation={animation} onComplete={onComplete} frames={frames} duration={isFrog ? 1.55 : 1.75} className="hopping-reaction" />;
}

function RunningReaction({ animation, scale, onComplete }: ReactionProps) {
  const isChicken = animation.emoji === "🐔";
  const isUnicorn = animation.emoji === "🦄";
  const fromX = animation.from.x - EMOJI_OFFSET;
  const fromY = animation.from.y - EMOJI_OFFSET;
  const dx = animation.to.x - animation.from.x;
  const dy = animation.to.y - animation.from.y;
  const distance = Math.max(Math.hypot(dx, dy), 1);
  const direction = dx < 0 ? -1 : 1;
  const strideCount = isChicken
    ? Math.min(14, Math.max(6, Math.round(distance / 31)))
    : Math.min(8, Math.max(3, Math.round(distance / 75)));
  const strideHeight = isChicken
    ? Math.min(10, Math.max(4, distance * .035))
    : Math.min(isUnicorn ? 37 : 29, Math.max(10, distance * .07));
  const duration = Math.min(2.1, Math.max(1.05, .75 + distance / (isChicken ? 440 : 360)));
  const frames: ReactionFrame[] = [
    { time: 0, x: fromX, y: fromY, rotate: 0, scaleX: scale, scaleY: scale, opacity: 1 },
    { time: .055, x: fromX, y: fromY + 3, rotate: -direction * 6, scaleX: scale * 1.1, scaleY: scale * .85, opacity: 1 },
  ];

  // Each stride has a push, a suspended phase and a grounded landing.
  for (let index = 0; index <= strideCount * 8; index++) {
    const t = index / (strideCount * 8);
    const phase = (index % 8) / 8;
    const airborne = Math.sin(Math.PI * phase);
    const lift = strideHeight * Math.pow(airborne, isChicken ? 2 : 1.3);
    const progress = t - .08 * Math.sin(2 * Math.PI * t);
    const pitch = isChicken
      ? 8 + 5 * Math.sin(2 * Math.PI * phase) * (Math.floor(index / 8) % 2 === 0 ? 1 : -1)
      : 2 - 9 * Math.cos(2 * Math.PI * phase);
    frames.push({
      time: .06 + t * .81,
      x: fromX + dx * progress,
      y: fromY + dy * progress - lift,
      rotate: direction * pitch,
      scaleX: scale * (1.1 - (isChicken ? .12 : .2) * airborne),
      scaleY: scale * (1 - (isChicken ? .1 : .16) * Math.cos(2 * Math.PI * phase)),
      opacity: 1,
    });
  }

  const toX = fromX + dx;
  const toY = fromY + dy;
  frames.push(
    { time: .915, x: toX, y: toY + 3, rotate: direction * 13, scaleX: scale * 1.2, scaleY: scale * .75, opacity: 1 },
    { time: .965, x: toX - dx / distance * 10, y: toY - 5, rotate: -direction * 8, scaleX: scale, scaleY: scale, opacity: 1 },
    { time: 1, x: toX - dx / distance * 12, y: toY + 3, rotate: 0, scaleX: scale * .84, scaleY: scale * .84, opacity: 0 },
  );
  return <FrameReaction animation={animation} onComplete={onComplete} frames={frames} duration={duration} className={isChicken ? "running-reaction" : "galloping-reaction"} facing={dx > 0 ? -1 : 1} />;
}

function BouncingReaction({ animation, scale, onComplete }: ReactionProps) {
  const fromX = animation.from.x - EMOJI_OFFSET;
  const fromY = animation.from.y - EMOJI_OFFSET;
  const dx = animation.to.x - animation.from.x;
  const dy = animation.to.y - animation.from.y;
  const distance = Math.max(Math.hypot(dx, dy), 1);
  const direction = dx < 0 ? -1 : 1;
  const height = Math.min(108, Math.max(42, distance * .23));
  const toX = fromX + dx;
  const toY = fromY + dy;
  const frames: ReactionFrame[] = Array.from({ length: 19 }, (_, index) => {
    const t = index / 18;
    const stretch = Math.sin(Math.PI * t);
    return {
      time: t * .6,
      x: fromX + dx * t,
      y: fromY + dy * t - 4 * height * t * (1 - t),
      rotate: direction * (36 * t - 24 * stretch),
      scaleX: scale * (1 - .06 * stretch),
      scaleY: scale * (1 + .12 * stretch),
      opacity: 1,
    };
  });

  // Impact, then two smaller bounces along the direction of travel.
  frames.push(
    { time: .64, x: toX, y: toY + 2, rotate: direction * 28, scaleX: scale * 1.22, scaleY: scale * .74, opacity: 1 },
    { time: .73, x: toX + dx / distance * 11, y: toY - 35, rotate: direction * 12, scaleX: scale * .94, scaleY: scale * 1.03, opacity: .95 },
    { time: .82, x: toX + dx / distance * 19, y: toY, rotate: -direction * 12, scaleX: scale * 1.12, scaleY: scale * .8, opacity: .84 },
    { time: .91, x: toX + dx / distance * 25, y: toY - 14, rotate: direction * 6, scaleX: scale * .88, scaleY: scale * .9, opacity: .58 },
    { time: 1, x: toX + dx / distance * 29, y: toY + 4, rotate: 0, scaleX: scale * .7, scaleY: scale * .7, opacity: 0 },
  );
  return <FrameReaction animation={animation} onComplete={onComplete} frames={frames} duration={1.6} className="bouncing-reaction" />;
}

type ExpressionPose = {
  time: number;
  y: number;
  rotate: number;
  scaleX: number;
  scaleY: number;
};

const EXPRESSION_POSES: Record<string, { duration: number; poses: ExpressionPose[] }> = {
  "😂": {
    duration: 1.7,
    poses: [
      { time: .12, y: 0, rotate: -9, scaleX: 1.18, scaleY: .9 },
      { time: .23, y: -7, rotate: 12, scaleX: .94, scaleY: 1.15 },
      { time: .35, y: 0, rotate: -13, scaleX: 1.19, scaleY: .88 },
      { time: .47, y: -8, rotate: 11, scaleX: .93, scaleY: 1.14 },
      { time: .59, y: 0, rotate: -10, scaleX: 1.14, scaleY: .92 },
      { time: .71, y: -5, rotate: 7, scaleX: .99, scaleY: 1.07 },
      { time: .84, y: 0, rotate: 0, scaleX: 1.05, scaleY: 1 },
    ],
  },
  "🔥": {
    duration: 1.65,
    poses: [
      { time: .12, y: -7, rotate: -5, scaleX: .94, scaleY: 1.21 },
      { time: .24, y: 0, rotate: 4, scaleX: 1.12, scaleY: .91 },
      { time: .37, y: -12, rotate: -4, scaleX: .88, scaleY: 1.28 },
      { time: .49, y: -4, rotate: 5, scaleX: 1.07, scaleY: 1.02 },
      { time: .61, y: -10, rotate: -3, scaleX: .92, scaleY: 1.22 },
      { time: .74, y: -2, rotate: 3, scaleX: 1.08, scaleY: .98 },
      { time: .87, y: -9, rotate: 0, scaleX: .93, scaleY: 1.12 },
    ],
  },
  "👏": {
    duration: 1.6,
    poses: [
      { time: .13, y: -1, rotate: -10, scaleX: 1.2, scaleY: 1.12 },
      { time: .23, y: 3, rotate: 5, scaleX: .83, scaleY: 1.12 },
      { time: .34, y: -2, rotate: -7, scaleX: 1.17, scaleY: 1.06 },
      { time: .44, y: 3, rotate: 7, scaleX: .82, scaleY: 1.1 },
      { time: .55, y: -2, rotate: -6, scaleX: 1.15, scaleY: 1.06 },
      { time: .66, y: 2, rotate: 6, scaleX: .86, scaleY: 1.1 },
      { time: .83, y: -3, rotate: 0, scaleX: 1.06, scaleY: 1.02 },
    ],
  },
  "🤔": {
    duration: 1.9,
    poses: [
      { time: .16, y: 0, rotate: -12, scaleX: 1.04, scaleY: 1.1 },
      { time: .34, y: -4, rotate: -15, scaleX: 1, scaleY: 1.07 },
      { time: .53, y: -2, rotate: 8, scaleX: 1.07, scaleY: .98 },
      { time: .73, y: -4, rotate: 5, scaleX: 1.02, scaleY: 1.06 },
      { time: .85, y: 0, rotate: -2, scaleX: 1, scaleY: 1 },
    ],
  },
};

function ExpressionReaction({ animation, scale, onComplete }: ReactionProps) {
  const x = animation.to.x - EMOJI_OFFSET;
  const y = Math.max(12 + EMOJI_OFFSET * (scale - 1), animation.to.y - EMOJI_OFFSET - 40 * scale);
  const { duration, poses } = EXPRESSION_POSES[animation.emoji];
  const frames: ReactionFrame[] = [
    { time: 0, x, y: y + 6, rotate: 0, scaleX: scale * .68, scaleY: scale * .68, opacity: 0 },
    ...poses.map(pose => ({
      ...pose,
      x,
      y: y + pose.y * scale,
      scaleX: scale * pose.scaleX,
      scaleY: scale * pose.scaleY,
      opacity: 1,
    })),
    { time: 1, x, y: y - 10, rotate: 0, scaleX: scale * .8, scaleY: scale * .8, opacity: 0 },
  ];

  return <FrameReaction animation={animation} onComplete={onComplete} frames={frames} duration={duration} className="expression-reaction" />;
}

function ReactionEffect({ animation, scale, onComplete, reduced }: ReactionProps & { reduced: boolean | null }) {
  if (reduced) return <motion.span className="flying-reaction" data-emoji={animation.emoji}
    initial={{ x: animation.to.x - EMOJI_OFFSET, y: animation.to.y - EMOJI_OFFSET, opacity: 1, scale }}
    animate={{ opacity: [1, 1, 0], scale: [scale, scale * 1.12, scale] }} transition={{ duration: .45 }}
    onAnimationComplete={() => onComplete(animation.eventId)}>{animation.emoji}</motion.span>;
  const kind = reactionMotionKind(animation.emoji);
  if (kind === "expression") return <ExpressionReaction animation={animation} scale={scale} onComplete={onComplete} />;
  if (kind === "sticky") return <StickyReaction animation={animation} scale={scale} onComplete={onComplete} />;
  if (kind === "airplane") return <AirplaneReaction animation={animation} scale={scale} onComplete={onComplete} />;
  if (kind === "hop") return <HoppingReaction animation={animation} scale={scale} onComplete={onComplete} />;
  if (kind === "gallop" || kind === "run") return <RunningReaction animation={animation} scale={scale} onComplete={onComplete} />;
  return <BouncingReaction animation={animation} scale={scale} onComplete={onComplete} />;
}

export function FlyingReactions({ animations, onComplete }: { animations: ReactionAnimation[]; onComplete: (eventId: string) => void }) {
  const reduced = useReducedMotion();
  if (typeof document === "undefined") return null;
  return createPortal(<div className="reaction-flight-layer" aria-hidden="true"><AnimatePresence>{animations.map(animation => {
    const scale = Math.min(Math.max(animation.scale, 1), 3);
    return <div className="reaction-effect" key={animation.eventId} data-event-id={animation.eventId} data-sender-id={animation.senderMemberId} data-target-id={animation.targetMemberId} data-emoji={animation.emoji} data-scale={scale.toFixed(2)}>
      <ReactionEffect animation={animation} scale={scale} reduced={reduced} onComplete={onComplete} />
    </div>;
  })}</AnimatePresence></div>, document.body);
}
