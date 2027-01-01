import { rankLabel } from "./format";
import type { Profile } from "./types";

// Brand logo + colour per skill. A skill that isn't listed still gets a plain badge.
const BADGES: Record<string, [color: string, logo?: string, logoColor?: string]> = {
  python: ["3776AB", "python"],
  typescript: ["3178C6", "typescript"],
  javascript: ["F7DF1E", "javascript", "black"],
  "c/c++": ["00599C", "cplusplus"],
  sql: ["4479A1", "postgresql"],
  "html/css": ["E34F26", "html5"],
  fastapi: ["009688", "fastapi"],
  django: ["092E20", "django"],
  "flask restful": ["000000", "flask"],
  "express.js": ["000000", "express"],
  sqlalchemy: ["D71F00", "sqlalchemy"],
  pydantic: ["E92063", "pydantic"],
  celery: ["37814A", "celery"],
  "react 19": ["61DAFB", "react", "black"],
  "next.js": ["000000", "nextdotjs"],
  "react native": ["61DAFB", "react", "black"],
  "react query": ["FF4154", "reactquery"],
  "react hook form": ["EC5990", "reacthookform"],
  zod: ["3E67B1", "zod"],
  "tailwind css": ["06B6D4", "tailwindcss"],
  "material ui": ["007FFF", "mui"],
  postgresql: ["4169E1", "postgresql"],
  redis: ["FF4438", "redis"],
  mongodb: ["47A248", "mongodb"],
  sqlite: ["003B57", "sqlite"],
  timescaledb: ["FDB515", "timescale", "black"],
  docker: ["2496ED", "docker"],
  "aws lambda": ["FF9900"],
  "aws ecs": ["FF9900"],
  "aws s3": ["569A31"],
  "aws cognito": ["DD344C"],
  terraform: ["844FBA", "terraform"],
  "github actions": ["2088FF", "githubactions"],
  "google cloud": ["4285F4", "googlecloud"],
  opentelemetry: ["000000", "opentelemetry"],
  pytest: ["0A9EDC", "pytest"],
  jest: ["C21325", "jest"],
  playwright: ["2EAD33"],
  ruff: ["D7FF64", "ruff", "black"],
  pytorch: ["EE4C2C", "pytorch"],
  "hugging face": ["FFD21E", "huggingface", "black"],
  tensorflow: ["FF6F00", "tensorflow"],
  "scikit-learn": ["F7931E", "scikitlearn"],
  "claude code": ["D97757", "claude"],
  cursor: ["000000", "cursor"],
};

const SOCIAL_BADGES: Record<string, [color: string, logo?: string]> = {
  linkedin: ["0A66C2"],
  email: ["EA4335", "gmail"],
  scholar: ["4285F4", "googlescholar"],
  github: ["181717", "github"],
};

function shield(label: string, color: string, logo?: string, logoColor = "white"): string {
  const text = encodeURIComponent(label.replace(/-/g, "--").replace(/_/g, "__"))
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");
  const query = logo ? `&logo=${logo}&logoColor=${logoColor}` : "";
  return `https://img.shields.io/badge/${text}-${color}?style=flat${query}`;
}

function skillBadge(skill: string): string {
  const [color, logo, logoColor] = BADGES[skill.toLowerCase()] ?? ["555555", undefined];
  return `![${skill}](${shield(skill, color, logo, logoColor)})`;
}

function linkBadge(label: string, url: string, color: string, logo?: string): string {
  return `[![${label}](${shield(label, color, logo)})](${url})`;
}

const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
const link = (text: string, url: string) => (url ? `[${text}](${url})` : text);

function githubUser(p: Profile): string {
  const url = p.socials.find((s) => s.platform === "github")?.url ?? "";
  return url.replace(/\/$/, "").split("/").pop() ?? "";
}

function projectTable(projects: Profile["projects"]): string {
  const cells = projects.map((p) =>
    [
      `<td width="50%">`,
      "",
      `**${link(p.title, p.github || p.link)}**`,
      p.description,
      "",
      `</td>`,
    ].join("\n"),
  );
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += 2) {
    rows.push(`<tr>\n${cells.slice(i, i + 2).join("\n")}\n</tr>`);
  }
  return `<table>\n${rows.join("\n")}\n</table>`;
}

/** Same data in, same text out: no timestamps, so an unchanged profile never creates a commit. */
export function buildReadme(p: Profile): string {
  const user = githubUser(p);
  const sections: string[] = [];

  const badges = [
    linkBadge("Portfolio", p.siteUrl, "FF5722", "googlechrome"),
    linkBadge("CV", `${p.siteUrl}/cv.pdf`, "6366F1", "readthedocs"),
    ...p.socials
      .filter((s) => s.platform !== "github" && SOCIAL_BADGES[s.platform])
      .map((s) => linkBadge(s.label, s.url, ...SOCIAL_BADGES[s.platform]!)),
  ];
  sections.push(
    `<div align="center">\n\n# Hey, I'm ${p.name}\n\n**${p.headline}**\n\n${badges.join("\n")}\n\n</div>`,
  );

  const facts = [
    ...p.experiences.filter((e) => e.isCurrent).map((e) => `- **${e.role}** at **${e.company}**`),
    ...p.openSource.map(
      (o) =>
        `- Contributor to **${link(o.project, o.repoUrl)}**${o.organization ? ` (${o.organization})` : ""}`,
    ),
    ...(p.education
      ? [
          `- ${p.education.degree}, **${p.education.school}**${p.education.grade ? ` (${p.education.grade})` : ""}`,
        ]
      : []),
  ];
  sections.push(`### About Me\n\n${p.summary}\n\n${facts.join("\n")}`);

  sections.push(
    `### Experience\n\n| Role | Company | Period |\n|------|---------|--------|\n${p.experiences
      .map((e) => `| ${cell(e.role)} | **${cell(e.company)}** | ${cell(e.period)} |`)
      .join("\n")}`,
  );

  if (p.skillGroups.length) {
    sections.push(
      `### Tech Stack\n\n${p.skillGroups
        .map((g) => `**${g.name}**\n\n${g.skills.map(skillBadge).join("\n")}`)
        .join("\n\n")}`,
    );
  }

  if (p.publications.length) {
    sections.push(
      `### Peer-Reviewed Publications\n\n| Paper | Venue | Status |\n|-------|-------|--------|\n${p.publications
        .map((x) => {
          const title = `**${cell(x.title)}**`;
          return `| ${x.doi ? `[${title}](https://doi.org/${x.doi})` : title} | ${cell(x.venue)} | ${cell(x.status || x.year)} |`;
        })
        .join("\n")}`,
    );
  }

  const featured = p.projects.filter((x) => x.showOnGithub);
  if (featured.length) sections.push(`### Featured Projects\n\n${projectTable(featured)}`);

  if (p.openSource.length) {
    sections.push(
      `### Open Source\n\n${p.openSource
        .map((o) => {
          const items = o.contributions.map((c) => {
            const severity = c.severity.charAt(0).toUpperCase() + c.severity.slice(1);
            return `- **${link(c.refId || c.title, c.url)}**${c.refId ? `: ${c.title}` : ""} (${severity})`;
          });
          const org = o.organization ? ` (${o.organization})` : "";
          return `**${link(o.project, o.repoUrl)}**${org}: ${o.description}\n\n${items.join("\n")}`;
        })
        .join("\n\n")}`,
    );
  }

  if (user) {
    const stats = "https://github-readme-stats-sigma-five.vercel.app/api";
    const theme = "theme=tokyonight&hide_border=true";
    sections.push(
      [
        "### GitHub Stats",
        "",
        `<div align="center">`,
        "",
        `<a href="https://github.com/${user}">`,
        `  <img src="${stats}?username=${user}&show_icons=true&${theme}&count_private=true" height="170" alt="GitHub Stats" />`,
        `</a>`,
        `<a href="https://github.com/${user}">`,
        `  <img src="${stats}/top-langs/?username=${user}&layout=compact&${theme}&langs_count=8" height="170" alt="Top Languages" />`,
        `</a>`,
        "",
        `<img src="https://streak-stats.demolab.com/?user=${user}&${theme}" width="700" alt="GitHub Streak" />`,
        "",
        `</div>`,
      ].join("\n"),
    );
  }

  if (p.awards.length) {
    sections.push(
      `### Awards\n\n${p.awards
        .map((a) => `- **${rankLabel(a.rank)}**: ${a.title}${a.event ? `, ${a.event}` : ""}`)
        .join("\n")}`,
    );
  }
  if (p.certifications.length) {
    sections.push(
      `### Certifications\n\n${p.certifications
        .map((c) => `- **${link(c.title, c.link)}**${c.issuer ? `, ${c.issuer}` : ""}`)
        .join("\n")}`,
    );
  }

  const footer = [
    user &&
      `![Profile Views](https://komarev.com/ghpvc/?username=${user}&color=6366f1&style=flat&label=Profile+Views)`,
    p.readmeFooter && `*${p.readmeFooter}*`,
  ].filter(Boolean);
  if (footer.length) sections.push(`<div align="center">\n\n${footer.join("\n\n")}\n\n</div>`);

  const notice = `<!-- Generated from ${p.siteUrl}. Edit in the portfolio admin: changes made here are overwritten. -->`;
  return `${notice}\n\n${sections.join("\n\n---\n\n")}\n`;
}
