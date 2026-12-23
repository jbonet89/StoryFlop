"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ListTodo, MoreHorizontal, Plus, Vote, X } from "lucide-react";
import { Brand, BrandStamp } from "@/components/Brand";
import { LanguageSelector } from "@/components/LanguageSelector";
import type { VoteValue } from "@/lib/constants";
import type { ParticipationMode } from "@/lib/types";
import type { ValidatedTaskDraft } from "@/lib/task-management";
import { calculateSeatPositions, sortMembersStable } from "@/lib/seats";
import { calculateVotingProgress, canRevealRound, getEligibleRoundVotes, getMemberRoundMode, hasUnanimousRound } from "@/lib/participation";
import { suggestFinalEstimate } from "@/lib/statistics";
import { removeReactionAnimation } from "@/lib/room-state";
import type { ReactionBroadcastEvent } from "@/lib/reaction-events";
import { getErrorCode } from "@/lib/errors";
import { canFacilitateRoom } from "@/lib/members";
import type { RoomSnapshot } from "../api";
import { roomApi } from "../api";
import { usePresence, useReactionBroadcast, type RealtimeStatus } from "../hooks";
import { InviteButton } from "@/features/room/components/InviteButton";
import { ConnectionIndicator } from "@/features/room/components/ConnectionIndicator";
import { PlayerSeat } from "@/features/room/components/PlayerSeat";
import { ConsensusConfetti } from "@/features/room/components/ConsensusConfetti";
import { VotingDeck } from "@/features/room/components/VotingDeck";
import { TaskList } from "@/features/room/components/TaskList";
import { RoundResults } from "@/features/room/components/RoundResults";
import { HostControls } from "@/features/room/components/HostControls";
import { FlyingReactions, type ReactionAnimation } from "@/features/room/components/FlyingReaction";
import { ParticipationModeToggle } from "@/features/room/components/ParticipationModeToggle";
import { RoundHistory } from "@/features/room/components/RoundHistory";
import { LinkedText } from "@/features/room/components/LinkedText";
import { TaskDetailDrawer, type TaskDetailMode } from "@/features/room/components/TaskDetailDrawer";
import { MemberProfileDialog } from "@/features/room/components/MemberProfileDialog";
import { ParticipantManagementDialog } from "@/features/room/components/ParticipantManagementDialog";
import { FeedbackMenuLink } from "@/components/FeedbackMenuLink";
import { FeltVoteProgress, FELT_CARD_LIMIT } from "@/features/room/components/FeltVoteProgress";

export function PokerRoom({ snapshot, code, realtimeStatus }: { snapshot: RoomSnapshot; code: string; realtimeStatus: RealtimeStatus }) {
  const t = useTranslations("Room");
  const locale = useLocale();
  const tErrors = useTranslations("Errors");
  const queryClient = useQueryClient();
  const tableRef = useRef<HTMLDivElement>(null);
  const roomLayoutRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const presence = usePresence(snapshot.room.id, snapshot.me.id);
  const isHost = snapshot.me.role === "host";
  const canFacilitate = canFacilitateRoom(snapshot.me.role);
  const activeRound = snapshot.rounds.find(round => round.status === "voting" || round.status === "revealed");
  const activeRoundId = activeRound?.id;
  const activeTask = snapshot.tasks.find(task => task.id === activeRound?.task_id) ?? snapshot.tasks.find(task => task.status === "voting" || task.status === "revealed");
  const currentVotes = snapshot.votes.filter(vote => vote.round_id === activeRound?.id);
  const currentParticipation = snapshot.participations.filter(item => item.round_id === activeRound?.id);
  const suggestedFinalEstimate = suggestFinalEstimate(getEligibleRoundVotes(currentVotes, currentParticipation).map(vote => vote.value));
  const myParticipation = currentParticipation.find(item => item.member_id === snapshot.me.id);
  const myVote = currentVotes.find(vote => vote.member_id === snapshot.me.id);
  const myCurrentMode = getMemberRoundMode(snapshot.me, myParticipation);
  const votingProgress = calculateVotingProgress(currentParticipation);
  const canReveal = canRevealRound(currentParticipation);
  const nextRoundHasVoters = snapshot.members.some(member => !member.is_kicked && member.default_participation_mode === "voter");
  const members = useMemo(() => sortMembersStable(snapshot.members), [snapshot.members]);
  const positions = useMemo(() => calculateSeatPositions(members.length), [members.length]);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileBacklogOpen, setMobileBacklogOpen] = useState(false);
  const [addingTask, setAddingTask] = useState(false);
  const [taskFlight, setTaskFlight] = useState<{ x: number; y: number; targetX: number; targetY: number; travelX: number; travelY: number; mobile: boolean } | null>(null);
  const [taskSplash, setTaskSplash] = useState<{ x: number; y: number } | null>(null);
  const [firstTaskOpened, setFirstTaskOpened] = useState(false);
  const addTaskButtonRef = useRef<HTMLButtonElement>(null);
  const mobileBacklogButtonRef = useRef<HTMLButtonElement>(null);
  const [changingMode, setChangingMode] = useState(false);
  const [inspectedTaskId, setInspectedTaskId] = useState<string | null>(null);
  const [taskDetailMode, setTaskDetailMode] = useState<TaskDetailMode>("view");
  const [profileOpen, setProfileOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [animations, setAnimations] = useState<ReactionAnimation[]>([]);
  const inspectionOpenerRef = useRef<HTMLElement | null>(null);
  const processedReactionIds = useRef(new Set<string>());
  const connectionStatus = realtimeStatus === "en_directo" ? presence.status : realtimeStatus;

  const playReaction = useCallback((reaction: ReactionBroadcastEvent) => {
    if (processedReactionIds.current.has(reaction.eventId)) return;
    processedReactionIds.current.add(reaction.eventId);
    if (processedReactionIds.current.size > 100) processedReactionIds.current = new Set([...processedReactionIds.current].slice(-50));
    const sender = members.find(member => member.id === reaction.senderMemberId);
    const targetMember = members.find(member => member.id === reaction.targetMemberId);
    if (!sender || !targetMember || sender.id === targetMember.id) return;
    const sourceElement = document.querySelector<HTMLElement>(`[data-player-id="${reaction.senderMemberId}"]`);
    const targetElement = document.querySelector<HTMLElement>(`[data-player-id="${reaction.targetMemberId}"]`);
    if (!sourceElement || !targetElement) return;
    const sourceRect = sourceElement.getBoundingClientRect();
    const targetRect = targetElement.getBoundingClientRect();
    const animation: ReactionAnimation = {
      eventId: reaction.eventId, emoji: reaction.emoji, scale: reaction.scale,
      senderMemberId: sender.id, targetMemberId: targetMember.id,
      senderName: sender.display_name, targetName: targetMember.display_name,
      from: { x: sourceRect.left + sourceRect.width / 2, y: sourceRect.top + sourceRect.height / 2 },
      to: { x: targetRect.left + targetRect.width / 2, y: targetRect.top + targetRect.height / 2 },
    };
    setAnimations(current => [...current, animation].slice(-20));
    setAnnouncement(t("reactionAnnouncement", { sender: sender.display_name, emoji: reaction.emoji, target: targetMember.display_name }));
  }, [members, t]);
  const { sendReaction } = useReactionBroadcast(snapshot.room.id, playReaction);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 6_000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const closeMobileBacklog = useCallback(() => {
    setMobileBacklogOpen(false);
    if (snapshot.tasks.length === 0) setAddingTask(false);
  }, [snapshot.tasks.length, setMobileBacklogOpen, setAddingTask]);

  useEffect(() => {
    if (!mobileBacklogOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") closeMobileBacklog(); };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileBacklogOpen, closeMobileBacklog]);

  useEffect(() => {
    if (activeRoundId && window.matchMedia("(max-width: 760px)").matches) {
      roomLayoutRef.current?.scrollTo({ top: 0 });
    }
  }, [activeRoundId]);

  const invalidate = useCallback(() => queryClient.invalidateQueries({ queryKey: ["room", code], exact: true }), [code, queryClient]);
  const showError = useCallback((message: string) => setToast({ id: Date.now(), message }), [setToast]);
  async function action(run: () => Promise<unknown>) { try { await run(); await invalidate(); return true; } catch (cause) { if (process.env.NODE_ENV === "development") console.error(cause); showError(tErrors(getErrorCode(cause))); return false; } }
  async function react(targetId: string, emoji: string, scale = 1) {
    const event: ReactionBroadcastEvent = {
      eventId: crypto.randomUUID(), roomId: snapshot.room.id,
      senderMemberId: snapshot.me.id, targetMemberId: targetId,
      emoji, scale: Math.min(Math.max(scale, 1), 3), sentAt: new Date().getTime(),
    };
    playReaction(event);
    try { await sendReaction(event); }
    catch (cause) { if (process.env.NODE_ENV === "development") console.error(cause); showError(tErrors(getErrorCode(cause))); }
  }
  function changeAddingTask(adding: boolean) {
    setAddingTask(adding);
    if (adding && snapshot.tasks.length === 0) setFirstTaskOpened(true);
  }
  function cancelAddingTask() {
    setAddingTask(false);
    if (snapshot.tasks.length === 0) setMobileBacklogOpen(false);
  }
  function openFirstTask(mobile: boolean) {
    if (mobile) setMobileBacklogOpen(true);
    changeAddingTask(true);
    setTaskFlight(null);
  }
  function flyToAddTask(button: HTMLButtonElement) {
    const mobile = window.matchMedia("(max-width: 760px)").matches;
    const target = mobile ? mobileBacklogButtonRef.current : addTaskButtonRef.current;
    if (reducedMotion || !target || addingTask) {
      openFirstTask(mobile);
      return;
    }
    const start = button.getBoundingClientRect();
    const end = target.getBoundingClientRect();
    const x = start.left + start.width / 2;
    const y = start.top + start.height / 2;
    const targetX = end.left + end.width / 2;
    const targetY = end.top + end.height / 2;
    const dx = targetX - x;
    const dy = targetY - y;
    const distance = Math.hypot(dx, dy);
    const travel = Math.max(0, distance - Math.max(end.width, end.height) / 2) / Math.max(distance, 1);
    setTaskFlight({ x, y, targetX, targetY, travelX: dx * travel, travelY: dy * travel, mobile });
  }
  function finishTaskFlight() {
    if (!taskFlight) return;
    setTaskSplash({ x: taskFlight.targetX, y: taskFlight.targetY });
    openFirstTask(taskFlight.mobile);
  }
  function startTaskRound(taskId: string) {
    if (activeRound) {
      showError(tErrors("ACTIVE_ROUND_EXISTS"));
      return;
    }
    if (!nextRoundHasVoters) {
      showError(tErrors("NO_ELIGIBLE_VOTERS"));
      return;
    }
    void action(() => roomApi.startRound(taskId));
  }
  async function changeParticipationMode(mode: ParticipationMode) {
    if (changingMode || mode === snapshot.me.default_participation_mode) return;
    setChangingMode(true);
    try {
      const result = await roomApi.setParticipationMode(snapshot.room.id, mode, activeRound?.id);
      await invalidate();
      setAnnouncement(result.round_id && result.participation_mode !== mode
        ? t("nextParticipationMode")
        : mode === "observer" ? t("nowObserver") : t("nowVoter"));
    } catch (cause) {
      if (process.env.NODE_ENV === "development") console.error(cause);
      const code = getErrorCode(cause);
      showError(tErrors(code === "UNKNOWN_ERROR" ? "PARTICIPATION_CHANGE_FAILED" : code));
    } finally {
      setChangingMode(false);
    }
  }
  function inspectTask(taskId: string, mode: TaskDetailMode = "view") {
    inspectionOpenerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setTaskDetailMode(mode);
    setInspectedTaskId(taskId);
  }
  const closeTaskDetail = useCallback(() => {
    setInspectedTaskId(null);
    requestAnimationFrame(() => inspectionOpenerRef.current?.focus());
  }, []);
  const removeAnimation = useCallback((eventId: string) => setAnimations(current => removeReactionAnimation(current, eventId)), []);
  const showFirstTask = canFacilitate && snapshot.tasks.length === 0 && !activeRound;
  const showNoVoters = canFacilitate && !activeRound && !nextRoundHasVoters && snapshot.tasks.some(task => task.status === "pending");
  const emptyActiveRound = canFacilitate && activeRound?.status === "voting" && !votingProgress.hasVoters;
  const statusText = activeRound?.status === "voting" ? (votingProgress.hasVoters ? t("progress", { voted: votingProgress.votedCount, total: votingProgress.voterCount }) : t("noVoters")) : activeRound?.status === "revealed" ? t("cardsRevealed") : t("chooseTask");
  const showCounterAsStatus = members.length > FELT_CARD_LIMIT && activeRound?.status === "voting" && votingProgress.hasVoters;
  const inspectedTask = snapshot.tasks.find(task => task.id === inspectedTaskId);
  async function deleteTask(taskId: string) {
    if (!confirm(t("deleteTaskConfirm"))) return;
    const deleted = await action(() => roomApi.deleteTask(taskId));
    if (deleted && inspectedTaskId === taskId) closeTaskDetail();
  }
  function clearBacklog() {
    if (!confirm(t("clearBacklogConfirm", { count: snapshot.tasks.length }))) return;
    void action(() => roomApi.clearBacklog(snapshot.room.id));
  }
  function cancelActiveRound() {
    if (activeRound && confirm(t("cancelRoundConfirm"))) void action(() => roomApi.cancelRound(activeRound.id));
  }
  const hostControls = canFacilitate && activeTask && activeRound ? <HostControls key={`${activeRound.id}-${activeRound.status}`} task={activeTask} round={activeRound} canReveal={canReveal} allVoted={votingProgress.pendingCount === 0} canRestart={nextRoundHasVoters} suggestedEstimate={suggestedFinalEstimate} onReveal={() => void action(() => roomApi.revealRound(activeRound.id))} onRestart={() => { if (nextRoundHasVoters) void action(() => roomApi.restartRound(activeRound.id)); else showError(tErrors("NO_ELIGIBLE_VOTERS")); }} onCancel={cancelActiveRound} onFinalize={value => void action(() => roomApi.finalizeTask(activeTask.id, value))} /> : undefined;

  const facilitatorResults = canFacilitate && activeRound?.status === "revealed";

  return <main className={`room-app${facilitatorResults ? " facilitator-results" : ""}`}>
    <header className="room-header"><div className="room-title"><Link href={`/${locale}`} aria-label={t("home")}><ChevronLeft /></Link><Brand /><span className="header-divider" /><div className="room-context"><strong>{snapshot.room.name}</strong><small>{t("code", { code })}</small></div></div><div className="room-actions"><button type="button" ref={mobileBacklogButtonRef} className="icon-button mobile-backlog-toggle" aria-label={t("openBacklog")} aria-expanded={mobileBacklogOpen} onClick={() => setMobileBacklogOpen(true)}><ListTodo /></button><ConnectionIndicator status={connectionStatus} /><InviteButton /><div className="room-menu-wrap"><button className="icon-button" aria-label={t("moreOptions")} aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}><MoreHorizontal /></button>{menuOpen && <div className="room-menu"><LanguageSelector compact /><hr /><FeedbackMenuLink locale={locale} label={t("proposeImprovement")} newTabLabel={t("opensNewTab")} onClick={() => setMenuOpen(false)} /><hr />{canFacilitate && <button onClick={() => { setMenuOpen(false); setParticipantsOpen(true); }}>{t("manageParticipants")}</button>}{isHost && <><strong>{t("transferHost")}</strong>{members.filter(member => member.id !== snapshot.me.id).map(member => <button key={member.id} onClick={() => { setMenuOpen(false); void action(() => roomApi.transferHost(snapshot.room.id, member.id)); }}>{member.avatar_key} {member.display_name}</button>)}<hr /><button className="danger" onClick={() => { if (confirm(t("closeConfirm"))) void action(async () => { await roomApi.closeRoom(snapshot.room.id); location.href = `/${locale}`; }); }}>{t("closeRoom")}</button></>}{!isHost && <button onClick={() => { if (confirm(t("leaveConfirm"))) void action(async () => { await roomApi.leaveRoom(snapshot.room.id); location.href = `/${locale}`; }); }}>{t("leaveRoom")}</button>}</div>}</div></div></header>
    {mobileBacklogOpen && <button type="button" className="mobile-backlog-backdrop" aria-label={t("closeBacklog")} onClick={closeMobileBacklog} />}
    <div ref={roomLayoutRef} className={`room-layout ${mobileBacklogOpen ? "backlog-open" : ""}`}><TaskList canStartRound={nextRoundHasVoters} adding={addingTask} onAddingChange={changeAddingTask} onCancelAdding={cancelAddingTask} addButtonRef={addTaskButtonRef} tasks={snapshot.tasks} activeTaskId={activeTask?.id} isHost={canFacilitate} onCreate={(draft: ValidatedTaskDraft) => action(() => roomApi.createTask(snapshot.room.id, draft.title, draft.description, draft.taskUrl))} onDelete={id => void deleteTask(id)} onClear={clearBacklog} onStart={taskId => { setMobileBacklogOpen(false); startTaskRound(taskId); }} onInspect={(task, mode) => { setMobileBacklogOpen(false); inspectTask(task.id, mode); }} onReorder={taskIds => action(() => roomApi.reorderTasks(snapshot.room.id, taskIds))} onClose={closeMobileBacklog} />
      <section className={`table-stage${hostControls ? " facilitator-stage" : ""}`}><div className="round-heading"><span>{activeRound ? t("round", { number: activeRound.round_number }) : t("tableReady")}</span><h1>{activeTask?.title ?? t("whatEstimate")}</h1>{activeTask?.description && <p><LinkedText text={activeTask.description} /></p>}
        <ParticipationModeToggle preference={snapshot.me.default_participation_mode} currentMode={activeRound ? myCurrentMode : undefined} roundStatus={activeRound?.status} changing={changingMode} onChange={mode => void changeParticipationMode(mode)} /></div>
        <AnimatePresence initial={false}>
          {activeRound?.status === "revealed" && <motion.div key={activeRound.id} className="round-results-reveal" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .5, ease: [.22, 1, .36, 1] }}>
            <RoundResults votes={currentVotes} participations={currentParticipation} />
          </motion.div>}
        </AnimatePresence>
        <div ref={tableRef} className={`poker-table player-count-${Math.min(members.length, 12)} ${activeRound?.status === "revealed" ? "has-round-results" : ""}${hostControls ? " has-host-controls" : ""}`}><div className="felt"><div className="felt-ring">{activeRound ? <span>{activeRound.status === "revealed" ? t("results") : t("votingInProgress")}</span> : <BrandStamp />}{!showCounterAsStatus && <strong>{showFirstTask ? t("firstTaskPrompt") : showNoVoters ? t("noEligibleVotersTitle") : statusText}</strong>}{showFirstTask && <div className="first-task-actions">{!addingTask && !taskFlight && <button type="button" className={`first-task-button${firstTaskOpened ? " first-task-return" : ""}`} onClick={event => flyToAddTask(event.currentTarget)}><Plus size={17} />{t("addFirstTask")}</button>}<InviteButton /></div>}{showNoVoters && <div className="felt-recovery"><p>{t("noEligibleVotersHelp")}</p><button type="button" className="first-task-button" disabled={changingMode} onClick={() => void changeParticipationMode("voter")}><Vote size={16} />{t("becomeVoter")}</button></div>}{emptyActiveRound && <div className="felt-recovery"><p>{t("emptyRoundRecovery")}</p><button type="button" className="first-task-button" onClick={cancelActiveRound}><X size={16} />{t("cancelEmptyRound")}</button></div>}{!showFirstTask && !showNoVoters && !emptyActiveRound && !(hostControls && activeRound?.status === "revealed") && <FeltVoteProgress members={members} participations={currentParticipation} progress={votingProgress} roundActive={Boolean(activeRound)} />}{!emptyActiveRound && hostControls}</div></div>
          <div className="seat-grid">{members.slice(0, 12).map((member, index) => { const participation = currentParticipation.find(item => item.member_id === member.id); return <PlayerSeat key={member.id} member={member} position={positions[index]} compact={members.length > 8} isMe={member.id === snapshot.me.id} online={member.id === snapshot.me.id || presence.onlineIds.has(member.id)} participationMode={getMemberRoundMode(member, participation)} roundActive={Boolean(activeRound)} voted={participation?.has_voted ?? false} vote={currentVotes.find(vote => vote.member_id === member.id)} revealed={activeRound?.status === "revealed"} onReact={(emoji, scale) => void react(member.id, emoji, scale)} onEditProfile={() => setProfileOpen(true)} />; })}</div>
        </div>
        <RoundHistory rounds={snapshot.rounds} tasks={snapshot.tasks} members={snapshot.memberDirectory} participations={snapshot.participations} votes={snapshot.votes} />
      </section>
    </div>
    {!facilitatorResults && <VotingDeck key={`${activeRound?.id}-${activeRound?.status}-${myCurrentMode}`} selected={myVote?.value} roundOpen={activeRound?.status === "voting"} observer={myCurrentMode === "observer"} onVote={(value: VoteValue) => activeRound?.status === "voting" && myCurrentMode === "voter" ? action(() => roomApi.castVote(activeRound.id, value)) : Promise.resolve(false)} />}
    {taskFlight && <motion.div aria-hidden="true" className="first-task-flight" style={{ left: taskFlight.x - 22, top: taskFlight.y - 22 }} initial={{ x: 0, y: 0, scale: 1, opacity: 1 }} animate={{ x: taskFlight.travelX, y: taskFlight.travelY, scale: [1, .84, .12], opacity: [1, 1, 0] }} transition={{ duration: .52, ease: [.45, .05, .72, .9], scale: { times: [0, .72, 1], duration: .52 }, opacity: { times: [0, .76, 1], duration: .52 } }} onAnimationComplete={finishTaskFlight}><Plus size={22} /></motion.div>}
    {taskSplash && <motion.div aria-hidden="true" className="first-task-splash" style={{ left: taskSplash.x, top: taskSplash.y }} initial={{ opacity: 1 }} animate={{ opacity: [1, 1, 0] }} transition={{ duration: .48, times: [0, .5, 1] }} onAnimationComplete={() => setTaskSplash(null)}>
      {Array.from({ length: 8 }, (_, index) => {
        const angle = index * Math.PI / 4;
        const radius = index % 2 === 0 ? 32 : 39;
        return <motion.i key={index} initial={{ x: Math.cos(angle) * 20, y: Math.sin(angle) * 20, scale: .8 }} animate={{ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, scale: 0 }} transition={{ duration: .46, ease: [.2, .75, .3, 1] }} style={{ rotate: angle * 180 / Math.PI }} />;
      })}
    </motion.div>}
    <FlyingReactions animations={animations} onComplete={removeAnimation} />
    <ConsensusConfetti originRef={tableRef} roundId={activeRound?.id} status={activeRound?.status} unanimous={hasUnanimousRound(currentVotes, currentParticipation)} />
    <span className="sr-only" aria-live="polite">{announcement}</span>
    {inspectedTask && <TaskDetailDrawer key={`${inspectedTask.id}-${taskDetailMode}`} task={inspectedTask} rounds={snapshot.rounds} participations={snapshot.participations} votes={snapshot.votes} estimateChanges={snapshot.estimateChanges} isHost={canFacilitate} initialMode={taskDetailMode} onClose={closeTaskDetail} onSave={draft => action(() => roomApi.updateTask(inspectedTask.id, draft.title, draft.description, draft.taskUrl))} onUpdateEstimate={estimate => action(() => roomApi.updateFinalEstimate(inspectedTask.id, estimate))} onDelete={() => void deleteTask(inspectedTask.id)} />}
    {profileOpen && <MemberProfileDialog member={snapshot.me} onClose={() => setProfileOpen(false)} onSave={(displayName, avatar) => action(() => roomApi.updateMyProfile(snapshot.room.id, displayName, avatar))} />}
    {participantsOpen && <ParticipantManagementDialog members={members} meId={snapshot.me.id} isHost={isHost} onlineIds={presence.onlineIds} presenceReady={presence.status === "en_directo" && presence.synced} onClose={() => setParticipantsOpen(false)} onRemove={memberIds => action(() => roomApi.removeRoomMembers(snapshot.room.id, memberIds))} onRoleChange={(memberId, role) => action(() => roomApi.setMemberRole(snapshot.room.id, memberId, role))} />}
    {toast && <div key={toast.id} className="toast error-toast" role="alert"><span>{toast.message}</span><button type="button" aria-label={t("closeError")} onClick={() => setToast(null)}><X size={16} /></button></div>}
  </main>;
}
