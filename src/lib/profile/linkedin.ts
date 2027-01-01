import type { SyncSnapshot } from "@/lib/db/schema";
import { rankLabel } from "./format";
import type { Profile } from "./types";

export interface CardField {
  label: string;
  value: string;
  /** Maximum characters the site accepts, where known. */
  limit?: number;
}

export interface ProfileCard {
  key: string;
  group: string;
  title: string;
  fields: CardField[];
}

export interface CardStatus extends ProfileCard {
  state: "new" | "changed" | "current" | "removed";
  /** Labels of the fields that differ from what was last confirmed. */
  changed: string[];
}

const LIMITS = { headline: 220, about: 2600, title: 100, description: 2000, githubBio: 160 };

/** LinkedIn has no edit access for personal apps, so these are copied over by hand. */
export function buildCards(p: Profile): ProfileCard[] {
  const cards: ProfileCard[] = [
    {
      key: "intro",
      group: "Intro",
      title: "Headline and location",
      fields: [
        { label: "Headline", value: p.headline, limit: LIMITS.headline },
        { label: "Location", value: p.location },
        { label: "Website", value: p.siteUrl },
      ],
    },
    {
      key: "about",
      group: "Intro",
      title: "About",
      fields: [{ label: "About", value: p.summary, limit: LIMITS.about }],
    },
    ...p.experiences.map((e) => ({
      key: `experience:${e.id}`,
      group: "Experience",
      title: `${e.role}, ${e.company}`,
      fields: [
        { label: "Title", value: e.role, limit: LIMITS.title },
        { label: "Company", value: e.company },
        { label: "Dates", value: e.period },
        { label: "Location", value: e.location },
        {
          label: "Description",
          value: e.bullets.map((b) => `• ${b}`).join("\n"),
          limit: LIMITS.description,
        },
      ],
    })),
  ];

  if (p.education) {
    const e = p.education;
    cards.push({
      key: "education",
      group: "Education",
      title: e.school,
      fields: [
        { label: "School", value: e.school },
        { label: "Degree", value: e.degree },
        { label: "Grade", value: e.grade },
        { label: "Dates", value: e.period },
      ],
    });
  }

  for (const g of p.skillGroups) {
    cards.push({
      key: `skills:${g.name}`,
      group: "Skills",
      title: g.name,
      fields: g.skills.map((s) => ({ label: s, value: s })),
    });
  }

  for (const x of p.publications) {
    cards.push({
      key: `publication:${x.id}`,
      group: "Publications",
      title: x.title,
      fields: [
        { label: "Title", value: x.title },
        { label: "Publisher", value: x.venue },
        { label: "Year", value: x.year },
        { label: "Status", value: x.status },
        { label: "Authors", value: x.authors },
        { label: "URL", value: x.doi ? `https://doi.org/${x.doi}` : "" },
        { label: "Description", value: x.description, limit: LIMITS.description },
      ],
    });
  }

  for (const x of p.projects) {
    cards.push({
      key: `project:${x.id}`,
      group: "Projects",
      title: x.title,
      fields: [
        { label: "Name", value: x.title },
        { label: "Description", value: x.description, limit: LIMITS.description },
        { label: "URL", value: x.link || x.github },
      ],
    });
  }

  for (const o of p.openSource) {
    cards.push({
      key: `open-source:${o.id}`,
      group: "Volunteering / open source",
      title: o.project,
      fields: [
        { label: "Organization", value: o.organization },
        {
          label: "Description",
          value: [o.description, ...o.contributions.map((c) => `• ${c.title}`)].join("\n"),
          limit: LIMITS.description,
        },
        { label: "URL", value: o.repoUrl },
      ],
    });
  }
  for (const c of p.community) {
    cards.push({
      key: `community:${c.id}`,
      group: "Volunteering / open source",
      title: `${c.role}, ${c.org}`,
      fields: [
        { label: "Role", value: c.role },
        { label: "Organization", value: c.org },
        { label: "Year", value: c.year },
        { label: "Description", value: c.description, limit: LIMITS.description },
      ],
    });
  }

  for (const c of p.certifications) {
    cards.push({
      key: `certification:${c.id}`,
      group: "Licenses & certifications",
      title: c.title,
      fields: [
        { label: "Name", value: c.title },
        { label: "Issuer", value: c.issuer },
        { label: "URL", value: c.link },
      ],
    });
  }
  for (const a of p.awards) {
    cards.push({
      key: `award:${a.id}`,
      group: "Honors & awards",
      title: a.title,
      fields: [
        { label: "Title", value: `${rankLabel(a.rank)}, ${a.title}` },
        { label: "Issuer", value: a.event },
      ],
    });
  }

  cards.push({
    key: "github-profile",
    group: "GitHub sidebar",
    title: "GitHub bio and website",
    fields: [
      { label: "Bio", value: p.headline, limit: LIMITS.githubBio },
      { label: "Website", value: p.siteUrl },
    ],
  });

  return cards
    .map((c) => ({ ...c, fields: c.fields.filter((f) => f.value) }))
    .filter((c) => c.fields.length > 0);
}

export function compareCards(cards: ProfileCard[], snapshot: SyncSnapshot): CardStatus[] {
  const statuses: CardStatus[] = cards.map((card) => {
    const old = snapshot[card.key];
    if (!old) return { ...card, state: "new", changed: card.fields.map((f) => f.label) };
    const oldValues = new Map(old.fields.map((f) => [f.label, f.value]));
    const changed = card.fields
      .filter((f) => oldValues.get(f.label) !== f.value)
      .map((f) => f.label);
    const gone = old.fields
      .filter((f) => !card.fields.some((n) => n.label === f.label))
      .map((f) => `${f.label} (remove)`);
    const all = [...changed, ...gone];
    return { ...card, state: all.length ? "changed" : "current", changed: all };
  });

  const live = new Set(cards.map((c) => c.key));
  for (const [key, old] of Object.entries(snapshot)) {
    if (live.has(key)) continue;
    statuses.push({
      key,
      group: "Remove these",
      title: old.title,
      fields: [],
      state: "removed",
      changed: [],
    });
  }
  return statuses;
}

/** The snapshot after confirming `keys`. Cards that no longer exist are dropped. */
export function confirmCards(
  cards: ProfileCard[],
  snapshot: SyncSnapshot,
  keys: string[],
): SyncSnapshot {
  const next = { ...snapshot };
  for (const key of keys) {
    const card = cards.find((c) => c.key === key);
    if (card) {
      next[key] = {
        title: card.title,
        fields: card.fields.map(({ label, value }) => ({ label, value })),
      };
    } else {
      delete next[key];
    }
  }
  return next;
}
