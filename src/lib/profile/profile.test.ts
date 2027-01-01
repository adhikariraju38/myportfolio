import assert from "node:assert/strict";
import { test } from "node:test";
import { renderCv } from "./cv";
import { makeProfile } from "./fixture";
import { formatPeriod, plainDashes, resolveTokens } from "./format";
import { commitReadme, GitHubError } from "./github";
import { buildCards, compareCards, confirmCards } from "./linkedin";
import { buildReadme } from "./readme";

test("periods come from dates, with free text as the fallback", () => {
  assert.equal(formatPeriod({ startDate: "2026-11", endDate: "" }), "Nov 2026 - Present");
  assert.equal(formatPeriod({ startDate: "2025-08", endDate: "2026-08" }), "Aug 2025 - Aug 2026");
  assert.equal(formatPeriod({ startDate: "", period: "2022 - 2023" }), "2022 - 2023");
});

test("long dashes become plain punctuation", () => {
  assert.equal(plainDashes("2022 — 2023"), "2022-2023");
  assert.equal(plainDashes("up 5–7% — measured"), "up 5-7%, measured");
});

test("tokens resolve in nested values and stay visible when unset", () => {
  const tokens = { title: "Engineer", headline: "", years: "2+" };
  assert.deepEqual(resolveTokens({ a: ["{title}, {years} years"], b: "{headline}", n: 1 }, tokens), {
    a: ["Engineer, 2+ years"],
    b: "{headline}",
    n: 1,
  });
});

test("README is stable, escapes tables, and badges unknown skills", () => {
  const readme = buildReadme(makeProfile());
  assert.equal(readme, buildReadme(makeProfile()));
  assert.match(readme, /\| Engineer \| \*\*Acme\*\* \| Nov 2026 - Present \|/);
  assert.match(readme, /badge\/Brand--New__Tool-555555/);
  assert.ok(!readme.includes("undefined"));
});

test("LinkedIn cards list only what changed since the last confirmation", () => {
  const before = buildCards(makeProfile());
  assert.ok(compareCards(before, {}).every((c) => c.state === "new"));

  const confirmed = confirmCards(
    before,
    {},
    before.map((c) => c.key),
  );
  assert.ok(compareCards(before, confirmed).every((c) => c.state === "current"));

  const after = buildCards(makeProfile({ headline: "New headline", experiences: [] }));
  const states = new Map(compareCards(after, confirmed).map((c) => [c.key, c]));
  assert.deepEqual(states.get("intro")?.changed, ["Headline"]);
  assert.equal(states.get("about")?.state, "current");
  assert.equal(states.get("experience:job-1")?.state, "removed");
  assert.ok(!("experience:job-1" in confirmCards(after, confirmed, ["experience:job-1"])));
});

test("the CV renders as a PDF", async () => {
  const pdf = await renderCv(makeProfile());
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});

/** An in-memory GitHub that rejects writes made against an old version, like the real one. */
function fakeGitHub(initial: string | null) {
  let content = initial;
  let version = 1;
  const api = {
    writes: 0,
    get content() {
      return content;
    },
    edit(text: string) {
      content = text;
      version++;
    },
    fetchImpl: (async (_url: unknown, init?: RequestInit) => {
      if (init?.method !== "PUT") {
        if (content === null) return new Response("{}", { status: 404 });
        return Response.json({
          sha: `v${version}`,
          content: Buffer.from(content).toString("base64"),
        });
      }
      const body = JSON.parse(String(init.body)) as { sha?: string; content: string };
      if (content !== null && body.sha !== `v${version}`) return new Response("{}", { status: 409 });
      api.writes++;
      api.edit(Buffer.from(body.content, "base64").toString("utf8"));
      return Response.json({});
    }) as typeof fetch,
  };
  return api;
}

const target = (fetchImpl: typeof fetch) => ({ token: "t", repo: "o/r", fetchImpl });

test("an unchanged README makes no commit", async () => {
  const gh = fakeGitHub("same ✓");
  assert.equal(await commitReadme(target(gh.fetchImpl), async () => "same ✓"), "unchanged");
  assert.equal(gh.writes, 0);
});

test("a missing README is created", async () => {
  const gh = fakeGitHub(null);
  assert.equal(await commitReadme(target(gh.fetchImpl), async () => "new"), "committed");
  assert.equal(gh.content, "new");
});

test("overlapping saves end with the newest data", async () => {
  const gh = fakeGitHub("old");
  let calls = 0;
  const result = await commitReadme(target(gh.fetchImpl), async () => {
    // A newer save commits while this one is still building from older data.
    if (++calls === 1) {
      gh.edit("newest");
      return "stale";
    }
    return "newest";
  });
  assert.equal(result, "unchanged");
  assert.equal(gh.content, "newest");
});

test("a rejected token is reported in plain words", async () => {
  const denied = (async () => new Response("{}", { status: 401 })) as typeof fetch;
  await assert.rejects(
    commitReadme(target(denied), async () => "x"),
    (e: unknown) => e instanceof GitHubError && /token/i.test(e.hint),
  );
});
