import type { Profile } from "./types";

/** Test data only. */
export function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    name: "Test Person",
    jobTitle: "Engineer",
    headline: "Engineer | Research",
    years: "2+",
    summary: "Summary.",
    email: "test@example.com",
    phone: "",
    location: "Nepal",
    siteUrl: "https://example.com",
    readmeFooter: "",
    socials: [{ platform: "github", url: "https://github.com/testuser", label: "GitHub" }],
    experiences: [
      {
        id: "job-1",
        company: "Acme",
        role: "Engineer",
        location: "Remote",
        period: "Nov 2026 - Present",
        bullets: ["Did | things"],
        showOnCv: true,
        cvBulletCount: 4,
        isCurrent: true,
      },
    ],
    education: null,
    skillGroups: [{ name: "Languages", skills: ["Python", "Brand-New_Tool"] }],
    projects: [],
    publications: [],
    openSource: [],
    awards: [],
    certifications: [],
    community: [],
    ...overrides,
  };
}
