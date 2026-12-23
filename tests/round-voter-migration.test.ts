import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20261223120000_require_round_voters.sql", "utf8");

describe("round voter requirements", () => {
  it.each(["start_round", "restart_round"])("validates the actual participation snapshot in %s", name => {
    const rpc = migration.match(new RegExp(`create or replace function public\\.${name}[\\s\\S]*?end \\$\\$;`))?.[0] ?? "";
    expect(rpc).toContain("m.default_participation_mode,false,null");
    expect(rpc).toContain("and not m.is_kicked");
    expect(rpc).toMatch(/insert into public\.round_participation[\s\S]*where round_id=v_id and participation_mode='voter'\) then\s+raise exception 'NO_ELIGIBLE_VOTERS';[\s\S]*update public\.tasks/);
  });
});
