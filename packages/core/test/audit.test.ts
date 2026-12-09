/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AUDIT_ACTIONS, isAuditAction } from "../src/audit";

const MIGRATIONS = join(__dirname, "../../../supabase/migrations");

/**
 * Codes écrits par les migrations : premier argument de `app.audit(…)` (littéraux, y compris dans
 * un `case`) et action des `insert into public.audit_logs`.
 */
function migrationCodes(): Set<string> {
  const codes = new Set<string>();
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql"))) {
    const sql = readFileSync(join(MIGRATIONS, file), "utf8");
    for (const match of sql.matchAll(/app\.audit\(/g)) {
      const start = match.index + match[0].length;
      let depth = 0;
      let quoted = false;
      let end = start;
      for (; end < sql.length; end++) {
        const c = sql[end];
        if (c === "'") quoted = !quoted;
        else if (!quoted && c === "(") depth++;
        else if (!quoted && c === ")") {
          if (depth === 0) break;
          depth--;
        } else if (!quoted && c === "," && depth === 0) break;
      }
      for (const [, code] of sql.slice(start, end).matchAll(/'([a-z_]+\.[a-z_]+)'/g)) {
        if (code && !code.endsWith("_")) codes.add(code);
      }
    }
    for (const [, code] of sql.matchAll(
      /insert into public\.audit_logs[^;]*?values\s*\(\s*[^,]+,\s*'([a-z_.]+)'/g,
    )) {
      if (code) codes.add(code);
    }
  }
  return codes;
}

describe("journal d'audit (F-267)", () => {
  it("chaque code écrit par la base a un libellé dans le back-office", () => {
    const codes = migrationCodes();
    expect(codes.size).toBeGreaterThan(50);
    expect([...codes].filter((code) => !isAuditAction(code))).toEqual([]);
  });

  it("codes sans doublon", () => {
    expect(new Set(AUDIT_ACTIONS).size).toBe(AUDIT_ACTIONS.length);
  });
});
