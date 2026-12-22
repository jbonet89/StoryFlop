"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { RealtimeChannel, RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { Member, Participation, Vote } from "@/lib/types";
import { removeMember, removeParticipation, removeVote, upsertMember, upsertParticipation, upsertVote } from "@/lib/room-state";
import { isReactionBroadcastEvent, REACTION_BROADCAST_EVENT, type ReactionBroadcastEvent } from "@/lib/reaction-events";
import { fetchRoom, type RoomSnapshot } from "./api";
import { watchRoomRecovery } from "@/lib/room-recovery";

export type RealtimeStatus = "conectando" | "en_directo" | "reconectando" | "sin_conexion" | "error";

function debugStatus(channel: string, status: string) {
  if (process.env.NODE_ENV === "development") console.debug(`[realtime:${channel}]`, status);
}

export function useRoom(code: string) {
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ["room", code] as const, [code]);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>("conectando");
  const query = useQuery({
    queryKey,
    queryFn: () => fetchRoom(code),
    refetchOnWindowFocus: true,
    refetchInterval: query => query.state.data && realtimeStatus === "en_directo" ? 60_000 : 15_000,
    refetchIntervalInBackground: false,
  });
  const roomId = query.data?.room.id;

  useEffect(() => {
    if (!roomId) return;
    let active = true;
    const supabase = createClient();
    const markOffline = () => setRealtimeStatus("sin_conexion");
    window.addEventListener("offline", markOffline);
    const updateSnapshot = (updater: (current: RoomSnapshot) => RoomSnapshot) => {
      if (!active) return;
      queryClient.setQueryData<RoomSnapshot | null>(queryKey, current => current ? updater(current) : current);
    };
    const handleMember = (payload: RealtimePostgresChangesPayload<Member>) => {
      if (payload.eventType === "DELETE") updateSnapshot(current => ({ ...current, members: removeMember(current.members, (payload.old as Member).id), memberDirectory: removeMember(current.memberDirectory, (payload.old as Member).id) }));
      else updateSnapshot(current => {
        const incoming = payload.new as Member;
        if (current.me.id === incoming.id && incoming.is_kicked) return current;
        return {
          ...current,
          members: incoming.is_kicked ? removeMember(current.members, incoming.id) : upsertMember(current.members, incoming),
          memberDirectory: upsertMember(current.memberDirectory, incoming),
          me: current.me.id === incoming.id ? incoming : current.me,
        };
      });
      const incoming = payload.eventType === "DELETE" ? payload.old as Member : payload.new as Member;
      if (incoming.id === query.data?.me.id && (payload.eventType === "DELETE" || incoming.is_kicked)) refreshRoom();
    };
    const handleParticipation = (payload: RealtimePostgresChangesPayload<Participation>) => {
      if (payload.eventType === "DELETE") updateSnapshot(current => ({ ...current, participations: removeParticipation(current.participations, payload.old as Participation) }));
      else updateSnapshot(current => ({ ...current, participations: upsertParticipation(current.participations, payload.new as Participation) }));
    };
    const handleVote = (payload: RealtimePostgresChangesPayload<Vote>) => {
      if (payload.eventType === "DELETE") updateSnapshot(current => ({ ...current, votes: removeVote(current.votes, payload.old as Vote) }));
      else updateSnapshot(current => ({ ...current, votes: upsertVote(current.votes, payload.new as Vote) }));
    };
    const refreshRoom = () => { if (active) void queryClient.invalidateQueries({ queryKey, exact: true }); };
    const stopRecovery = watchRoomRecovery(() => {
      refreshRoom();
      if (!supabase.realtime.isConnected()) {
        setRealtimeStatus("reconectando");
        supabase.realtime.connect();
      } else if (channel.state === "joined") {
        setRealtimeStatus("en_directo");
      }
    });

    const channel = supabase.channel(`room-data:${roomId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "room_members", filter: `room_id=eq.${roomId}` }, handleMember)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `room_id=eq.${roomId}` }, refreshRoom)
      .on("postgres_changes", { event: "*", schema: "public", table: "rounds", filter: `room_id=eq.${roomId}` }, refreshRoom)
      .on("postgres_changes", { event: "*", schema: "public", table: "round_participation", filter: `room_id=eq.${roomId}` }, handleParticipation)
      .on("postgres_changes", { event: "*", schema: "public", table: "votes", filter: `room_id=eq.${roomId}` }, handleVote)
      .on("postgres_changes", { event: "*", schema: "public", table: "task_estimate_changes", filter: `room_id=eq.${roomId}` }, refreshRoom)
      .subscribe((status: string) => {
        debugStatus(`room-data:${roomId}`, status);
        if (!active) return;
        if (status === "SUBSCRIBED") { setRealtimeStatus("en_directo"); refreshRoom(); }
        else if (status === "TIMED_OUT") setRealtimeStatus("reconectando");
        else if (status === "CHANNEL_ERROR") setRealtimeStatus("error");
        else if (status === "CLOSED") setRealtimeStatus("sin_conexion");
      });

    return () => { active = false; stopRecovery(); window.removeEventListener("offline", markOffline); void supabase.removeChannel(channel); };
  }, [query.data?.me.id, queryClient, queryKey, roomId]);

  return { ...query, realtimeStatus };
}

export function usePresence(roomId: string | undefined, memberId: string | undefined) {
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<RealtimeStatus>("conectando");
  const [syncedRoomId, setSyncedRoomId] = useState<string>();
  useEffect(() => {
    if (!roomId || !memberId) return;
    let active = true;
    const supabase = createClient();
    const channelName = `presence:${roomId}`;
    const channel = supabase.channel(channelName, { config: { presence: { key: memberId } } });
    const trackPresence = async () => {
      const result = await channel.track({ member_id: memberId, online_at: new Date().toISOString() });
      if (active && result !== "ok") { setOnlineIds(new Set()); setStatus("reconectando"); setSyncedRoomId(undefined); }
    };
    const stopRecovery = watchRoomRecovery(() => {
      if (!supabase.realtime.isConnected()) supabase.realtime.connect();
      if (channel.state === "joined") void trackPresence();
    });
    const markOffline = () => { setOnlineIds(new Set()); setSyncedRoomId(undefined); setStatus("sin_conexion"); };
    window.addEventListener("offline", markOffline);
    const syncPresence = () => { if (active) { setOnlineIds(new Set(Object.keys(channel.presenceState()))); setSyncedRoomId(roomId); setStatus("en_directo"); } };
    channel
      .on("presence", { event: "sync" }, syncPresence)
      .on("presence", { event: "join" }, syncPresence)
      .on("presence", { event: "leave" }, syncPresence)
      .subscribe(async (state: string) => {
        debugStatus(channelName, state);
        if (!active) return;
        if (state === "SUBSCRIBED") { setStatus("en_directo"); await trackPresence(); }
        else if (state === "TIMED_OUT") setStatus("reconectando");
        else if (state === "CHANNEL_ERROR") setStatus("error");
        else if (state === "CLOSED") setStatus("sin_conexion");
        if (state !== "SUBSCRIBED") { setOnlineIds(new Set()); setSyncedRoomId(undefined); }
      });
    return () => { active = false; stopRecovery(); window.removeEventListener("offline", markOffline); void supabase.removeChannel(channel); };
  }, [memberId, roomId]);
  return useMemo(() => ({ onlineIds, status, synced: syncedRoomId === roomId }), [onlineIds, roomId, status, syncedRoomId]);
}

export function useReactionBroadcast(roomId: string | undefined, onReaction: (event: ReactionBroadcastEvent) => void) {
  const channelRef = useRef<RealtimeChannel | null>(null);
  const onReactionRef = useRef(onReaction);

  useEffect(() => { onReactionRef.current = onReaction; }, [onReaction]);

  useEffect(() => {
    if (!roomId) return;
    const supabase = createClient();
    const channel = supabase.channel(`room-reactions:${roomId}`, { config: { broadcast: { self: false, ack: true } } });
    channelRef.current = channel;
    channel
      .on("broadcast", { event: REACTION_BROADCAST_EVENT }, (message: { payload: unknown }) => {
        const event = message.payload;
        if (!isReactionBroadcastEvent(event) || event.roomId !== roomId) return;
        onReactionRef.current(event);
      })
      .subscribe((status: string) => debugStatus(`room-reactions:${roomId}`, status));

    return () => {
      if (channelRef.current === channel) channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [roomId]);

  const sendReaction = useCallback(async (event: ReactionBroadcastEvent) => {
    const channel = channelRef.current;
    if (!channel) throw new Error("NETWORK_ERROR");
    const status = await channel.send({ type: "broadcast", event: REACTION_BROADCAST_EVENT, payload: event });
    if (status !== "ok") throw new Error("NETWORK_ERROR");
  }, []);

  return { sendReaction };
}
