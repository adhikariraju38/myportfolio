/**
 * Reads and edits profile content through the agent API.
 *
 *   npm run profile -- get                        print all content as JSON
 *   npm run profile -- linkedin                   list what to paste into LinkedIn
 *   npm run profile -- apply changes.json         dry run: show what would change
 *   npm run profile -- apply changes.json --save  save it
 *   npm run profile -- confirm-linkedin <key…|all>
 *
 * changes.json: { "operations": [{ "resource", "action", "id"?, "data" }] }
 * Uses AGENT_API_URL and AGENT_API_TOKEN from .env.local.
 */
import { readFileSync } from "node:fs";

type Row = Record<string, unknown>;
interface Card {
  key: string;
  group: string;
  title: string;
  state: string;
  changed: string[];
  fields: { label: string; value: string }[];
}
interface ApplyResult {
  results: { resource: string; action: string; id: string; before: Row | null; after: Row | null }[];
  linkedin: Card[];
}

const base = process.env.AGENT_API_URL?.replace(/\/$/, "");
const token = process.env.AGENT_API_TOKEN;

async function call<T>(body?: unknown): Promise<T> {
  if (!base || !token) throw new Error("Set AGENT_API_URL and AGENT_API_TOKEN in .env.local");
  const res = await fetch(`${base}/api/agent/profile`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const json = (await res.json().catch(() => null)) as
    | { success: true; data: T }
    | { success: false; error: string }
    | null;
  if (!json?.success) throw new Error(json?.error ?? `Request failed (${res.status})`);
  return json.data;
}

function printCards(cards: Card[]) {
  console.log(`\nLinkedIn: ${cards.length} item(s) to paste`);
  for (const c of cards) console.log(`  [${c.state}] ${c.group}: ${c.title}  (${c.key})`);
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  switch (command) {
    case "get": {
      const { content } = await call<{ content: Row }>();
      console.log(JSON.stringify(content, null, 2));
      return;
    }
    case "linkedin": {
      const { linkedin } = await call<{ linkedin: Card[] }>();
      for (const c of linkedin) {
        console.log(`\n## ${c.group}: ${c.title} [${c.state}] (${c.key})`);
        for (const f of c.fields) console.log(`${f.label}:\n${f.value}\n`);
      }
      return;
    }
    case "apply": {
      const save = args.includes("--save");
      const file = args.find((a) => !a.startsWith("--"));
      if (!file) throw new Error("Give a JSON file, e.g. apply changes.json");
      const { operations } = JSON.parse(readFileSync(file, "utf8")) as { operations: unknown[] };
      const out = await call<ApplyResult>({ operations, dryRun: !save });
      for (const r of out.results) {
        console.log(`\n${r.action} ${r.resource} ${r.id}`);
        for (const key of new Set([...Object.keys(r.before ?? {}), ...Object.keys(r.after ?? {})])) {
          const before = JSON.stringify(r.before?.[key]);
          const after = JSON.stringify(r.after?.[key]);
          if (before !== after) console.log(`  ${key}:\n    - ${before}\n    + ${after}`);
        }
      }
      console.log(save ? "\nSaved." : "\nDry run, nothing saved. Add --save to apply.");
      if (save) printCards(out.linkedin);
      return;
    }
    case "confirm-linkedin": {
      if (args.length === 0) throw new Error('Give card keys, or "all"');
      const out = await call<ApplyResult>({ confirmLinkedIn: args[0] === "all" ? "all" : args });
      printCards(out.linkedin);
      return;
    }
    default:
      throw new Error("Use: get | linkedin | apply <file> [--save] | confirm-linkedin <key…|all>");
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
