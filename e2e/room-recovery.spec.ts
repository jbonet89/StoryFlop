import { expect, test, type Page } from "@playwright/test";

// All Auth, REST and WebSocket traffic is intercepted: no production writes.
async function mockRoom(page: Page, realtime = false, memberCount = 3) {
  const now = new Date().toISOString();
  const room = { id: "room-test", code: "ABCDEFGH", name: "Recovery test", status: "open", owner_user_id: "user-a", deck: ["1", "3", "5", "8"], created_at: now, updated_at: now, last_activity_at: now };
  const members = Array.from({ length: memberCount }, (_, index) => {
    const id = String.fromCharCode(97 + index);
    return { id, room_id: room.id, user_id: `user-${id}`, display_name: ["Ana", "Berto", memberCount === 3 ? "GlamingObserver" : "Carla"][index] ?? `Jugador ${index + 1}`, avatar_key: "🦩", role: index ? "participant" : "host", default_participation_mode: memberCount === 3 && index === 2 ? "observer" : "voter", joined_at: now, is_kicked: false };
  });
  const task = { id: "task-test", room_id: room.id, title: "Test story", description: null, task_url: null, status: "voting", sort_order: 1, created_at: now, updated_at: now };
  const round = { id: "round-test", room_id: room.id, task_id: task.id, status: "voting", round_number: 1, created_at: now, revealed_at: null };
  const participations = members.map(member => ({ room_id: room.id, round_id: round.id, member_id: member.id, participation_mode: member.default_participation_mode, has_voted: member.id === "a" || member.id === "b", voted_at: now, created_at: now, updated_at: now }));
  const votes = members.slice(0, 2).map(member => ({ id: `vote-${member.id}`, room_id: room.id, round_id: round.id, member_id: member.id, value: "5", created_at: now, updated_at: now }));
  const user = { id: "user-a", aud: "authenticated", role: "authenticated", email: "", app_metadata: {}, user_metadata: {}, identities: [], created_at: now, is_anonymous: true };
  const token = `${Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.test`;
  let userRequests = 0;
  let roomRequests = 0;
  await page.route("**/auth/v1/**", route => {
    if (route.request().url().includes("/user")) userRequests++;
    return route.fulfill({ json: route.request().url().includes("/user") ? user : { access_token: token, refresh_token: "test-refresh", token_type: "bearer", expires_in: 3600, user } });
  });
  await page.route("**/rest/v1/**", route => {
    const path = new URL(route.request().url()).pathname.split("/rest/v1/")[1];
    if (path === "rooms") roomRequests++;
    if (path === "rpc/reveal_round") { round.status = "revealed"; task.status = "revealed"; }
    const tables: Record<string, unknown> = { rooms: room, room_members: members.filter(member => !member.is_kicked), tasks: [task], rounds: [round], round_participation: participations, votes: round.status === "revealed" ? votes : votes.slice(0, 1), task_estimate_changes: [] };
    return route.fulfill({ json: tables[path] ?? null });
  });
  let tracks = 0;
  let roomRealtimeAvailable = true;
  let failRoomRealtime = () => {};
  let setPresence: (ids: string[]) => void = () => {};
  let emitParticipation: (record: typeof participations[number]) => void = () => {};
  await page.routeWebSocket("**/realtime/**", socket => {
    socket.onMessage(message => {
      if (!realtime || typeof message !== "string") return;
      const [joinRef, ref, topic, event, payload] = JSON.parse(message);
      const send = (event: string, payload: unknown, responseRef: string | null = null) => socket.send(JSON.stringify([joinRef, responseRef, topic, event, payload]));
      if (event === "phx_join") {
        if (topic.includes("room-data:") && !roomRealtimeAvailable) return;
        const changes = (payload.config?.postgres_changes ?? []).map((change: object, id: number) => ({ ...change, id }));
        send("phx_reply", { status: "ok", response: { postgres_changes: changes } }, ref);
        if (topic.includes("presence:")) {
          setPresence = ids => send("presence_state", Object.fromEntries(ids.map(id => [id, { metas: [{ phx_ref: `ref-${id}`, member_id: id }] }])));
          setPresence(members.map(member => member.id));
        }
        if (topic.includes("room-data:")) {
          emitParticipation = record => send("postgres_changes", { ids: [3], data: { schema: "public", table: "round_participation", type: "UPDATE", record, old_record: {}, columns: [], commit_timestamp: now } });
          failRoomRealtime = () => { roomRealtimeAvailable = false; send("phx_error", {}); };
        }
      } else if (event === "presence") {
        tracks++;
        send("phx_reply", { status: "ok", response: {} }, ref);
      } else if (event === "heartbeat" || event === "phx_leave" || event === "broadcast") send("phx_reply", { status: "ok", response: {} }, ref);
    });
  });
  await page.goto("/sala/ABCDEFGH");
  await expect(page.locator("[data-player-id]")).toHaveCount(Math.min(memberCount, 12));
  return { members, participations, votes, round, get tracks() { return tracks; }, get userRequests() { return userRequests; }, get roomRequests() { return roomRequests; }, failRoomRealtime: () => failRoomRealtime(), restoreRoomRealtime: () => { roomRealtimeAvailable = true; }, setPresence: (ids: string[]) => setPresence(ids), emitParticipation: (record: typeof participations[number]) => emitParticipation(record) };
}

async function resume(page: Page, event = "pageshow") {
  await page.evaluate(event => window.dispatchEvent(new Event(event)), event);
}

async function reveal(page: Page) {
  const backlog = page.getByRole("button", { name: "Abrir backlog" });
  if (await backlog.isVisible()) await backlog.click();
  await page.locator(".reveal-button").click();
}

test("observer has a violet avatar badge and keeps the name area free", async ({ page }) => {
  const state = await mockRoom(page, true);
  const observer = page.locator('[data-player-id="c"]');
  await expect(observer.locator(".observer-card")).toHaveCount(0);
  await expect(observer.locator(".participation-badge.observer")).toHaveCount(1);
  await expect(observer.locator(".observer-avatar-badge")).toBeVisible();
  await expect(observer.locator(".observer-avatar-badge")).toHaveAttribute("title", "Observador");
  await expect(observer.locator(".player-meta strong")).toHaveText("GlamingObserver");
  await expect(observer.locator(".player-avatar i")).toHaveClass("online");
  state.setPresence(["a", "b"]);
  await expect(observer.locator(".player-avatar i")).toHaveClass("offline");
  await expect(observer.locator(".observer-avatar-badge")).toBeVisible();
  await expect(observer).toHaveClass(/disconnected/);
  const eye = await observer.locator(".observer-avatar-badge").boundingBox();
  const wifi = await observer.locator(".player-avatar i.offline").boundingBox();
  expect(wifi!.y).toBeGreaterThan(eye!.y + eye!.height);
  state.setPresence(["a", "b", "c"]);
  await expect(observer.locator(".player-avatar i")).toHaveClass("online");
});

for (const event of ["pageshow", "focus", "online", "visibilitychange", "poll"]) {
  test(`recovers missed participant changes via ${event}`, async ({ page }) => {
    const state = await mockRoom(page);
    state.members[1].display_name = "Berto actualizado";
    state.members[1].default_participation_mode = "observer";
    state.participations[1].participation_mode = "observer";
    state.participations[1].has_voted = false;
    if (event === "visibilitychange") await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    else if (event !== "poll") await resume(page, event);
    await expect(page.locator('[data-player-id="b"]')).toHaveAttribute("data-participation-mode", "observer", { timeout: 22_000 });
    await expect(page.locator('[data-player-id="b"] .player-meta strong')).toHaveText("Berto actualizado");
    state.members[1].is_kicked = true;
    await resume(page);
    await expect(page.locator("[data-player-id]")).toHaveCount(2);
  });
}

test("celebrates unanimous reveal once, then clears and does not replay on reload", async ({ page }) => {
  await mockRoom(page);
  await expect(page.locator(".consensus-confetti.is-firing")).toHaveCount(0);
  await reveal(page);
  await expect(page.locator(".consensus-confetti.is-firing")).toHaveCount(1);
  const origin = await page.locator(".consensus-confetti").evaluate(element => {
    const table = document.querySelector(".poker-table .felt")!.getBoundingClientRect();
    const style = getComputedStyle(element);
    return { x: parseFloat(style.getPropertyValue("--origin-x")), y: parseFloat(style.getPropertyValue("--origin-y")), expectedX: table.left + table.width / 2, expectedY: table.top + table.height / 2 };
  });
  expect(origin.x).toBeCloseTo(origin.expectedX, 1);
  expect(origin.y).toBeCloseTo(origin.expectedY, 1);
  if (test.info().project.name === "webkit") {
    await expect.poll(() => page.locator(".consensus-confetti i").first().evaluate(element => Number(getComputedStyle(element).opacity))).toBeGreaterThan(0);
    await page.screenshot({ path: "outputs/consensus-webkit.png" });
  }
  await expect(page.locator(".consensus-confetti.is-firing")).toHaveCount(0, { timeout: 4000 });
  await resume(page);
  await expect(page.locator(".consensus-confetti.is-firing")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".round-results")).toBeVisible();
  await expect(page.locator(".consensus-confetti.is-firing")).toHaveCount(0);
});

for (const scenario of ["different", "pending", "reduced-motion"]) {
  test(`does not celebrate ${scenario}`, async ({ page }) => {
    const state = await mockRoom(page);
    if (scenario === "different") state.votes[1].value = "8";
    if (scenario === "pending") state.participations[1].has_voted = false;
    if (scenario === "reduced-motion") await page.emulateMedia({ reducedMotion: "reduce" });
    await reveal(page);
    await expect(page.locator(".round-results")).toBeVisible();
    await expect(page.locator(".consensus-confetti.is-firing")).toHaveCount(0);
  });
}

test("presence syncs leave/rejoin and reannounces after resume; votes update over WebSocket", async ({ page }) => {
  const state = await mockRoom(page, true);
  const participant = page.locator('[data-player-id="b"]');
  const connected = participant.locator(".player-avatar i");
  const host = page.locator('[data-player-id="a"]');
  const crown = host.locator(".seat-role-badge.host");
  await expect(crown).toBeVisible();
  await expect(crown).toHaveAttribute("title", "Organizador");
  await expect(host.locator(".player-meta em")).toHaveText("Conectado");
  const cardBox = await host.locator(".seat-main").boundingBox();
  const crownBox = await crown.boundingBox();
  expect(cardBox).toBeTruthy();
  expect(crownBox).toBeTruthy();
  expect(Math.abs(crownBox!.x + crownBox!.width / 2 - cardBox!.x)).toBeLessThan(2);
  expect(Math.abs(crownBox!.y + crownBox!.height / 2 - cardBox!.y)).toBeLessThan(2);
  await expect(connected).toHaveClass("online");
  await expect.poll(() => state.tracks).toBeGreaterThan(0);
  state.setPresence(["a", "c"]);
  await expect(connected).toHaveClass("offline");
  await expect(connected.locator("svg")).toHaveCount(1);
  await expect(participant).toHaveClass(/disconnected/);
  await expect(participant.locator(".player-meta em")).toHaveText("Desconectado");
  state.setPresence(["a", "b", "c"]);
  await expect(connected).toHaveClass("online");
  await expect(connected.locator("svg")).toHaveCount(0);
  await expect(participant).not.toHaveClass(/disconnected/);
  const before = state.tracks;
  await resume(page);
  await expect.poll(() => state.tracks).toBeGreaterThan(before);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(connected).toHaveClass("offline");
  await resume(page, "online");
  await expect.poll(() => state.tracks).toBeGreaterThan(before + 1);
  state.setPresence(["a", "b", "c"]);
  await expect(connected).toHaveClass("online");
  state.emitParticipation({ ...state.participations[1], has_voted: false });
  await expect(page.locator('[data-player-id="b"] .vote-card')).toHaveCount(0);
  state.emitParticipation({ ...state.participations[1], has_voted: true });
  await expect(page.locator('[data-player-id="b"] .vote-card')).toHaveCount(1);
});

test("polls healthy Realtime rooms every minute and uses the existing session", async ({ page }) => {
  await page.clock.install();
  const state = await mockRoom(page, true);
  await expect(page.locator('[data-player-id="b"] .player-avatar i')).toHaveClass("online");
  await page.clock.runFor(500);
  const initialRoomRequests = state.roomRequests;
  await page.clock.runFor(16_000);
  expect(state.roomRequests).toBe(initialRoomRequests);
  await page.clock.runFor(45_000);
  await expect.poll(() => state.roomRequests).toBeGreaterThan(initialRoomRequests);
  expect(state.userRequests).toBe(0);

  const beforeFailure = state.roomRequests;
  state.failRoomRealtime();
  await page.clock.runFor(18_000);
  await expect.poll(() => state.roomRequests).toBeGreaterThan(beforeFailure);
  const beforeRecovery = state.roomRequests;
  state.restoreRoomRealtime();
  await resume(page, "online");
  await page.clock.runFor(500);
  await expect.poll(() => state.roomRequests).toBeGreaterThan(beforeRecovery);
  expect(state.userRequests).toBe(0);
});

for (const [emoji, label, motionClass] of [
  ["🐒", "mono", "hopping-reaction"],
  ["🐸", "rana", "hopping-reaction"],
  ["🫏", "burro", "galloping-reaction"],
  ["🦄", "unicornio", "galloping-reaction"],
  ["🐔", "gallina", "running-reaction"],
  ["💩", "caca", "sticky-reaction"],
  ["✈️", "avión de papel", "airplane-reaction"],
  ["🎯", "diana", "bouncing-reaction"],
  ["😂", "risa", "expression-reaction"],
  ["🔥", "fuego", "expression-reaction"],
  ["👏", "aplausos", "expression-reaction"],
  ["🤔", "pensando", "expression-reaction"],
]) {
  test(`launches the ${label} reaction and completes its animation`, async ({ page }) => {
    await mockRoom(page, true);
    await expect(page.locator(".connection.en_directo")).toHaveCount(1);
    await page.locator('[data-player-id="b"] .seat-main').click();
    await page.getByRole("gridcell", { name: `Enviar ${label} a Berto` }).click();
    const reaction = page.locator(`.reaction-effect[data-sender-id="a"][data-target-id="b"] .${motionClass}[data-emoji="${emoji}"]`);
    await expect(reaction).toHaveText(emoji);
    if (motionClass === "expression-reaction") {
      const target = await page.locator('[data-player-id="b"]').boundingBox();
      const effect = await reaction.boundingBox();
      expect(target).toBeTruthy();
      expect(effect).toBeTruthy();
      expect(Math.abs(effect!.x + effect!.width / 2 - (target!.x + target!.width / 2))).toBeLessThan(12);
    }
    await expect(reaction).toHaveCount(0, { timeout: 3500 });
  });
}

test("charges a reaction to its maximum size in 1.5 seconds", async ({ page }) => {
  await mockRoom(page, true);
  await page.locator('[data-player-id="b"] .seat-main').click();
  const emoji = page.getByRole("gridcell", { name: "Enviar mono a Berto" });
  const button = await emoji.boundingBox();
  expect(button).toBeTruthy();
  await page.mouse.move(button!.x + button!.width / 2, button!.y + button!.height / 2);
  await page.mouse.down();
  await expect(emoji).toHaveCSS("animation-duration", "1.5s");
  await expect.poll(() => emoji.evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m11), { timeout: 2000 }).toBe(3);
  await page.mouse.up();
  const charged = page.locator('.reaction-effect[data-emoji="🐒"][data-scale="3.00"]');
  await expect(charged).toHaveCount(1);
});

test("shows small playing cards for small tables", async ({ page }, testInfo) => {
  const state = await mockRoom(page, true);
  await expect(page.locator(".connection.en_directo")).toHaveCount(1);
  await expect(page.locator(".felt-card")).toHaveCount(3);
  await expect(page.locator(".felt-card.done")).toHaveCount(2);
  await expect(page.locator(".felt-card.observer")).toHaveCount(1);
  await page.locator(".felt").screenshot({ path: `outputs/voting-cards-3-${testInfo.project.name}.png` });
  state.emitParticipation({ ...state.participations[1], has_voted: false });
  await expect(page.locator(".felt-card.done")).toHaveCount(1);
});

test("keeps eight cards as the compact limit", async ({ page }, testInfo) => {
  await mockRoom(page, true, 8);
  await expect(page.locator(".felt-card")).toHaveCount(8);
  await expect(page.locator(".felt-card.done")).toHaveCount(2);
  await expect(page.locator(".felt-counter")).toHaveCount(0);
  await page.locator(".felt").screenshot({ path: `outputs/voting-cards-8-${testInfo.project.name}.png` });
});

test("rolls the voting count for 15 players and excludes observers", async ({ page }, testInfo) => {
  const state = await mockRoom(page, true, 15);
  await expect(page.locator(".connection.en_directo")).toHaveCount(1);
  const indicator = page.locator(".felt-counter");
  await expect(indicator).toHaveAttribute("data-voted", "2");
  await expect(indicator).toHaveAttribute("data-total", "15");
  await expect(page.locator(".felt-card")).toHaveCount(0);
  await page.locator(".felt").screenshot({ path: `outputs/voting-counter-15-${testInfo.project.name}.png` });
  state.participations[2].has_voted = true;
  state.emitParticipation(state.participations[2]);
  await expect(indicator).toHaveAttribute("data-voted", "3");
  await expect(indicator.locator(".felt-counter-value")).toHaveCount(1);
  await expect(indicator.locator(".felt-counter-value")).toHaveText("3");
  state.participations[14].participation_mode = "observer";
  state.emitParticipation(state.participations[14]);
  await expect(indicator).toHaveAttribute("data-total", "14");
  await expect(indicator.locator(".felt-counter-total")).toHaveText("14");
  await reveal(page);
  await expect(page.locator(".felt-ring").getByText("Cartas reveladas", { exact: true })).toBeVisible();
  await expect(indicator).toHaveAttribute("data-total", "14");
});

test("keeps the count readable with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const state = await mockRoom(page, true, 15);
  await expect(page.locator(".connection.en_directo")).toHaveCount(1);
  state.emitParticipation({ ...state.participations[2], has_voted: true });
  await expect(page.locator(".felt-counter-value")).toHaveText("3");
  await expect(page.locator(".felt-counter-value")).toHaveCount(1);
});
