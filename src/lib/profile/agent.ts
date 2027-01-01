import "server-only";
import { asc, eq } from "drizzle-orm";
import type { AnyZodObject } from "zod";
import { bumpTags } from "@/lib/api-crud";
import { CACHE_TAGS, type CacheTag } from "@/lib/cache-tags";
import { db } from "@/lib/db";
import * as t from "@/lib/db/schema";
import { serialize } from "@/lib/db/serialize";
import * as v from "@/lib/validations";
import { siteSettingsUpdateSchema } from "@/lib/validations/site-settings";
import { buildCards, compareCards } from "./linkedin";
import { loadProfile, ProfileIncompleteError } from "./load";
import { buildReadme } from "./readme";
import { getSyncState } from "./sync";

// Same loose table typing as lib/api-crud.ts; the Zod schemas guard what is written.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyTable = any;
type Row = Record<string, unknown>;

interface Resource {
  table: AnyTable;
  tags: CacheTag[];
  update: AnyZodObject;
  /** Missing for single-record resources, which can only be updated. */
  create?: AnyZodObject;
}

// Users, sessions, media and visitor messages are deliberately not reachable.
const RESOURCES: Record<string, Resource> = {
  settings: {
    table: t.siteSettings,
    tags: [CACHE_TAGS.settings, CACHE_TAGS.nav],
    update: siteSettingsUpdateSchema.pick({
      jobTitle: true,
      headline: true,
      yearsExperience: true,
      readmeFooter: true,
      siteTitle: true,
      siteDescription: true,
      brandFull: true,
      tagline: true,
      siteUrl: true,
      keywords: true,
      contactEmail: true,
      contactPhone: true,
      contactLocation: true,
      socials: true,
      ogTitle: true,
      ogSubtitle: true,
      ogChips: true,
      jsonLd: true,
    }),
  },
  hero: { table: t.heroContent, tags: [CACHE_TAGS.hero], update: v.heroUpdateSchema },
  about: { table: t.aboutContent, tags: [CACHE_TAGS.about], update: v.aboutUpdateSchema },
  education: { table: t.education, tags: [CACHE_TAGS.education], update: v.educationUpdateSchema },
  experience: {
    table: t.experiences,
    tags: [CACHE_TAGS.experiences],
    update: v.experienceUpdateSchema,
    create: v.experienceCreateSchema,
  },
  skillCategories: {
    table: t.skillCategories,
    tags: [CACHE_TAGS.skillCategories, CACHE_TAGS.skills],
    update: v.skillCategoryUpdateSchema,
    create: v.skillCategoryCreateSchema,
  },
  skills: {
    table: t.skills,
    tags: [CACHE_TAGS.skills],
    update: v.skillUpdateSchema,
    create: v.skillCreateSchema,
  },
  projects: {
    table: t.projects,
    tags: [CACHE_TAGS.projects],
    update: v.projectUpdateSchema,
    create: v.projectCreateSchema,
  },
  publications: {
    table: t.publications,
    tags: [CACHE_TAGS.publications, CACHE_TAGS.about],
    update: v.publicationUpdateSchema,
    create: v.publicationCreateSchema,
  },
  openSource: {
    table: t.openSourceContributions,
    tags: [CACHE_TAGS.openSource],
    update: v.openSourceUpdateSchema,
    create: v.openSourceCreateSchema,
  },
  awards: {
    table: t.awards,
    tags: [CACHE_TAGS.awards],
    update: v.awardUpdateSchema,
    create: v.awardCreateSchema,
  },
  certifications: {
    table: t.certifications,
    tags: [CACHE_TAGS.awards, CACHE_TAGS.certifications],
    update: v.certificationUpdateSchema,
    create: v.certificationCreateSchema,
  },
  community: {
    table: t.communityInvolvements,
    tags: [CACHE_TAGS.community],
    update: v.communityUpdateSchema,
    create: v.communityCreateSchema,
  },
  navigation: {
    table: t.navMenuItems,
    tags: [CACHE_TAGS.nav],
    update: v.navMenuItemUpdateSchema,
    create: v.navMenuItemCreateSchema,
  },
};

/** A problem with the request itself; the message is safe to return. */
export class AgentRequestError extends Error {}

/** Ends the transaction without saving, carrying the dry-run result out. */
class DryRunRollback extends Error {
  constructor(readonly outcome: ApplyOutcome) {
    super("dry run");
  }
}

interface ApplyOutcome {
  results: { resource: string; action: string; id: string; before: Row | null; after: Row | null }[];
  readme: string;
}

function editableKeys(r: Resource): string[] {
  return Object.keys(r.update.shape);
}

function pickEditable(r: Resource, row: Row): Row {
  const keys = new Set(["id", ...editableKeys(r)]);
  return serialize(Object.fromEntries(Object.entries(row).filter(([k]) => keys.has(k))));
}

/** Everything an agent may edit, exactly as stored (tokens such as {title} unresolved). */
export async function readEditableProfile() {
  const entries = await Promise.all(
    Object.entries(RESOURCES).map(async ([name, r]) => {
      if (!r.create) {
        const [row] = await db.select().from(r.table).where(eq(r.table.key, "default")).limit(1);
        return [name, row ? pickEditable(r, row as Row) : null] as const;
      }
      const rows = await db.select().from(r.table).orderBy(asc(r.table.orderIndex));
      return [name, (rows as Row[]).map((row) => pickEditable(r, row))] as const;
    }),
  );
  return Object.fromEntries(entries);
}

export async function pendingLinkedIn() {
  const [profile, state] = await Promise.all([loadProfile(), getSyncState("linkedin")]);
  return compareCards(buildCards(profile), state?.snapshot ?? {}).filter(
    (c) => c.state !== "current",
  );
}

type Operation = v.AgentRequest["operations"][number];

async function applyOne(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  op: Operation,
  label: string,
) {
  const r = RESOURCES[op.resource];
  if (!r) {
    throw new AgentRequestError(
      `${label}: unknown resource. Use one of ${Object.keys(RESOURCES).join(", ")}`,
    );
  }
  const validate = (schema: AnyZodObject): Row => {
    // strict() so a misspelled field is an error instead of being ignored
    const parsed = schema.strict().safeParse(op.data);
    if (parsed.success) return parsed.data;
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".");
    throw new AgentRequestError(`${label}: ${path ? `${path}: ` : ""}${issue?.message}`);
  };

  if (op.action === "create") {
    if (!r.create) throw new AgentRequestError(`${label}: only "update" is allowed here`);
    const data = validate(r.create);
    const [row] = await tx
      .insert(r.table)
      .values(op.id ? { ...data, id: op.id } : data)
      .returning();
    return { before: null, after: pickEditable(r, row as Row) };
  }

  if (r.create && !op.id) throw new AgentRequestError(`${label}: "id" is required`);
  const where = r.create ? eq(r.table.id, op.id) : eq(r.table.key, "default");
  const [before] = await tx.select().from(r.table).where(where).limit(1);
  if (!before) throw new AgentRequestError(`${label}: not found`);

  if (op.action === "delete") {
    if (!r.create) throw new AgentRequestError(`${label}: only "update" is allowed here`);
    await tx.delete(r.table).where(where);
    return { before: pickEditable(r, before as Row), after: null };
  }

  const data = validate(r.update);
  if (Object.keys(data).length === 0) throw new AgentRequestError(`${label}: no fields to change`);
  const [after] = await tx.update(r.table).set(data).where(where).returning();
  return { before: pickEditable(r, before as Row), after: pickEditable(r, after as Row) };
}

/** Applies every operation or none of them. A dry run does the same work, then undoes it. */
export async function applyOperations(
  operations: Operation[],
  dryRun: boolean,
): Promise<ApplyOutcome> {
  let outcome: ApplyOutcome;
  try {
    outcome = await db.transaction(async (tx) => {
      const results: ApplyOutcome["results"] = [];
      for (const [i, op] of operations.entries()) {
        const label = `Operation ${i + 1} (${op.action} ${op.resource})`;
        const { before, after } = await applyOne(tx, op, label);
        results.push({
          resource: op.resource,
          action: op.action,
          id: String((after ?? before)?.id ?? ""),
          before,
          after,
        });
      }
      // Also proves the CV and README can still be built before anything is saved.
      const done = { results, readme: buildReadme(await loadProfile(tx)) };
      if (dryRun) throw new DryRunRollback(done);
      return done;
    });
  } catch (err) {
    if (err instanceof DryRunRollback) return err.outcome;
    if (err instanceof ProfileIncompleteError) throw new AgentRequestError(err.message);
    throw err;
  }

  const tags = new Set(operations.flatMap((op) => RESOURCES[op.resource]?.tags ?? []));
  if (tags.size > 0) bumpTags([...tags]);
  return outcome;
}
