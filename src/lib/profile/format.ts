const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthLabel(value: string): string {
  const [year, month] = value.split("-");
  const name = MONTHS[Number(month) - 1];
  return name ? `${name} ${year}` : value;
}

/** "Aug 2025 - Aug 2026", "Nov 2026 - Present", or the free-text period when no start month is set. */
export function formatPeriod(e: { startDate?: string; endDate?: string; period?: string }): string {
  if (!e.startDate) return e.period ?? "";
  return `${monthLabel(e.startDate)} - ${e.endDate ? monthLabel(e.endDate) : "Present"}`;
}

/** Long dashes read as machine-written in a CV, so generated documents use plain punctuation. */
export function plainDashes(text: string): string {
  return text
    .replace(/(\d)\s*[–—]\s*(\d)/g, "$1-$2")
    .replace(/\s+[–—]\s+/g, ", ")
    .replace(/[–—]/g, "-");
}

const RANK_LABELS: Record<string, string> = {
  winner: "Winner",
  "runner-up": "Runner Up",
  "2nd-runner-up": "2nd Runner Up",
  "top-5": "Top 5",
  finalist: "Finalist",
  "honorable-mention": "Honorable Mention",
};

export function rankLabel(rank: string): string {
  return RANK_LABELS[rank] ?? rank;
}

export interface ProfileTokens {
  title: string;
  headline: string;
  years: string;
}

/**
 * Fills {title}, {headline} and {years} anywhere inside a value, so a job-title
 * change is one edit. Unset tokens are left visible rather than silently blank.
 */
export function resolveTokens<T>(value: T, tokens: ProfileTokens): T {
  if (typeof value === "string") {
    return value.replace(
      /\{(title|headline|years)\}/g,
      (match, key: keyof ProfileTokens) => tokens[key] || match,
    ) as T;
  }
  if (Array.isArray(value)) return value.map((v) => resolveTokens(v, tokens)) as T;
  if (value !== null && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, resolveTokens(v, tokens)]),
    ) as T;
  }
  return value;
}
