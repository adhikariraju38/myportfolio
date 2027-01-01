/** The single normalized profile that the CV, GitHub README and LinkedIn cards are built from. */
export interface Profile {
  name: string;
  jobTitle: string;
  headline: string;
  years: string;
  summary: string;
  email: string;
  phone: string;
  location: string;
  siteUrl: string;
  readmeFooter: string;
  socials: { platform: string; url: string; label: string }[];
  experiences: {
    id: string;
    company: string;
    role: string;
    location: string;
    period: string;
    bullets: string[];
    showOnCv: boolean;
    cvBulletCount: number;
    isCurrent: boolean;
  }[];
  education: {
    school: string;
    degree: string;
    grade: string;
    period: string;
    location: string;
  } | null;
  skillGroups: { name: string; skills: string[] }[];
  projects: {
    id: string;
    title: string;
    subtitle: string;
    description: string;
    tech: string[];
    link: string;
    github: string;
    showOnCv: boolean;
    showOnGithub: boolean;
  }[];
  publications: {
    id: string;
    title: string;
    authors: string;
    venue: string;
    year: string;
    doi: string;
    status: string;
    description: string;
  }[];
  openSource: {
    id: string;
    project: string;
    organization: string;
    description: string;
    repoUrl: string;
    contributions: { refId: string; title: string; severity: string; url: string }[];
  }[];
  awards: { id: string; title: string; event: string; rank: string }[];
  certifications: { id: string; title: string; issuer: string; link: string }[];
  community: { id: string; role: string; org: string; year: string; description: string }[];
}
