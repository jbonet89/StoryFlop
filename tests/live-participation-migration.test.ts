import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20260803080000_live_participation_changes.sql", "utf8");
const nextRoundMigration = readFileSync("supabase/migrations/20261222120800_next_round_participation.sql", "utf8");

describe("live participation changes migration", () => {
  it("derives the member from auth", () => {
    expect(migration).toContain("create or replace function public.set_my_participation_mode");
    expect(migration).toContain("m.user_id = auth.uid()");
    expect(migration).not.toContain("p_member_id");
  });

  it("allows voter mode during voting and removes a vote when becoming observer", () => {
    expect(migration).toMatch(/v_round\.status = 'voting'[\s\S]*set participation_mode = 'voter'/);
    expect(migration).toMatch(/delete from public\.votes[\s\S]*set participation_mode = 'observer', has_voted = false/);
  });

  it("uses the requested mode when creating a missing round snapshot", () => {
    expect(migration).toMatch(/values \(\s*p_room_id, v_round\.id, v_member\.id, p_mode, false, null/);
  });
});

describe("next-round participation changes migration", () => {
  it("only updates the authenticated member's preference and preserves the current round", () => {
    expect(nextRoundMigration).toMatch(/update public\.room_members m\s+set default_participation_mode = p_mode/);
    expect(nextRoundMigration).toContain("m.user_id = auth.uid() and not m.is_kicked");
    expect(nextRoundMigration).not.toMatch(/(?:insert into|update|delete from) public\.(votes|round_participation)\b/i);
    expect(nextRoundMigration).toContain("v_participation.participation_mode, v_participation.has_voted");
  });
});
