import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  aboutContent,
  awards,
  certifications,
  communityInvolvements,
  education,
  experiences,
  openSourceContributions,
  projects,
  publications,
  siteSettings,
  skillCategories,
  skills,
} from "@/lib/db/schema";
import { formatPeriod, plainDashes, resolveTokens } from "./format";
import type { Profile } from "./types";

export class ProfileIncompleteError extends Error {
  constructor() {
    super("The profile needs a full name and at least one visible job");
    this.name = "ProfileIncompleteError";
  }
}

function clean<T>(value: T): T {
  if (typeof value === "string") return plainDashes(value).trim() as T;
  if (Array.isArray(value)) return value.map(clean) as T;
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v)])) as T;
  }
  return value;
}

/**
 * Reads straight from the database (not the page cache) and throws on failure,
 * so a database problem can never publish a half-empty CV or README.
 */
export async function loadProfile(q: Pick<typeof db, "select"> = db): Promise<Profile> {
  const [[s], [about], [edu], exps, cats, skillRows, projs, pubs, oss, awardRows, certs, comm] =
    await Promise.all([
      q.select().from(siteSettings).where(eq(siteSettings.key, "default")).limit(1),
      q.select().from(aboutContent).where(eq(aboutContent.key, "default")).limit(1),
      q.select().from(education).where(eq(education.key, "default")).limit(1),
      q
        .select()
        .from(experiences)
        .where(eq(experiences.isVisible, true))
        .orderBy(asc(experiences.orderIndex), asc(experiences.createdAt)),
      q.select().from(skillCategories).orderBy(asc(skillCategories.orderIndex)),
      q.select().from(skills).orderBy(asc(skills.orderIndex)),
      q
        .select()
        .from(projects)
        .where(eq(projects.isPublished, true))
        .orderBy(asc(projects.orderIndex), asc(projects.createdAt)),
      q
        .select()
        .from(publications)
        .where(eq(publications.isVisible, true))
        .orderBy(desc(publications.year), asc(publications.orderIndex)),
      q
        .select()
        .from(openSourceContributions)
        .where(eq(openSourceContributions.isVisible, true))
        .orderBy(asc(openSourceContributions.orderIndex), asc(openSourceContributions.createdAt)),
      q.select().from(awards).where(eq(awards.isVisible, true)).orderBy(asc(awards.orderIndex)),
      q
        .select()
        .from(certifications)
        .where(eq(certifications.isVisible, true))
        .orderBy(asc(certifications.orderIndex)),
      q
        .select()
        .from(communityInvolvements)
        .where(eq(communityInvolvements.isVisible, true))
        .orderBy(asc(communityInvolvements.orderIndex)),
    ]);

  if (!s?.brandFull || exps.length === 0) {
    throw new ProfileIncompleteError();
  }

  const profile: Profile = {
    name: s.brandFull,
    jobTitle: s.jobTitle,
    headline: s.headline || s.jobTitle,
    years: s.yearsExperience,
    summary: about?.summary ?? "",
    email: s.contactEmail,
    phone: s.contactPhone,
    location: s.contactLocation,
    siteUrl: s.siteUrl.replace(/\/$/, ""),
    readmeFooter: s.readmeFooter,
    socials: s.socials.map((x) => ({ platform: x.platform, url: x.url, label: x.label ?? x.platform })),
    experiences: exps.map((e) => ({
      id: e.id,
      company: e.company,
      role: e.role,
      location: e.location,
      period: formatPeriod(e),
      bullets: e.bullets,
      showOnCv: e.showOnCv,
      cvBulletCount: e.cvBulletCount,
      isCurrent: Boolean(e.startDate) && !e.endDate,
    })),
    education: edu?.school
      ? {
          school: edu.school,
          degree: edu.degree,
          grade: edu.grade,
          period: edu.period,
          location: edu.location,
        }
      : null,
    skillGroups: cats
      .map((c) => ({
        name: c.name,
        skills: skillRows.filter((k) => k.categoryId === c.id).map((k) => k.name),
      }))
      .filter((g) => g.skills.length > 0),
    projects: projs.map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: p.subtitle,
      description: p.description,
      tech: p.tech,
      link: p.link,
      github: p.github,
      showOnCv: p.showOnCv,
      showOnGithub: p.showOnGithub,
    })),
    publications: pubs.map((p) => ({
      id: p.id,
      title: p.title,
      authors: p.authors,
      venue: p.venue,
      year: p.year,
      doi: p.doi,
      status: p.status,
      description: p.description,
    })),
    openSource: oss.map((o) => ({
      id: o.id,
      project: o.project,
      organization: o.organization,
      description: o.description,
      repoUrl: o.repoUrl,
      contributions: o.contributions.map((c) => ({
        refId: c.refId ?? "",
        title: c.title,
        severity: c.severity,
        url: c.url ?? "",
      })),
    })),
    awards: awardRows.map((a) => ({ id: a.id, title: a.title, event: a.event, rank: a.rank })),
    certifications: certs.map((c) => ({ id: c.id, title: c.title, issuer: c.issuer, link: c.link })),
    community: comm.map((c) => ({
      id: c.id,
      role: c.role,
      org: c.org,
      year: c.year,
      description: c.description,
    })),
  };

  return clean(
    resolveTokens(profile, {
      title: s.jobTitle,
      headline: s.headline,
      years: s.yearsExperience,
    }),
  );
}
