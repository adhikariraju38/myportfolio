import path from "node:path";
import {
  Document,
  Font,
  Link,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { rankLabel } from "./format";
import type { Profile } from "./types";

// Embedded, because a PDF's built-in fonts are swapped for whatever the reader's computer has.
const fontFile = (style: string) =>
  path.join(process.cwd(), "src/assets/fonts", `lmroman10-${style}.otf`);
Font.register({
  family: "Latin Modern",
  fonts: [
    { src: fontFile("regular") },
    { src: fontFile("bold"), fontWeight: "bold" },
    { src: fontFile("italic"), fontStyle: "italic" },
  ],
});
// Wrap whole words instead of splitting them with a hyphen.
Font.registerHyphenationCallback((word) => [word]);

// A PDF can't use the site's Tailwind classes, so the CV has its own small style sheet.
const s = StyleSheet.create({
  page: {
    paddingVertical: 34,
    paddingHorizontal: 42,
    fontFamily: "Latin Modern",
    fontSize: 10,
    lineHeight: 1.25,
    color: "#000000",
  },
  name: { fontWeight: "bold", fontSize: 22, textAlign: "center", lineHeight: 1.2 },
  headline: { fontSize: 11, textAlign: "center", marginTop: 2 },
  contact: { fontSize: 9.5, textAlign: "center", marginTop: 3 },
  link: { color: "#1A3E8C", textDecoration: "none" },
  section: { marginTop: 9 },
  heading: {
    fontWeight: "bold",
    fontSize: 11.5,
    borderBottomWidth: 0.7,
    borderBottomColor: "#000000",
    paddingBottom: 3,
    marginBottom: 4,
  },
  entry: { marginBottom: 5 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  grow: { flex: 1, paddingRight: 10 },
  bold: { fontWeight: "bold" },
  italic: { fontStyle: "italic" },
  bullet: { flexDirection: "row", marginTop: 1.5, paddingLeft: 8 },
  dot: { width: 9 },
  line: { marginBottom: 1.5 },
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={s.section}>
      <Text style={s.heading} minPresenceAhead={40}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Bullet({ children }: { children: ReactNode }) {
  return (
    <View style={s.bullet} wrap={false}>
      <Text style={s.dot}>•</Text>
      <Text style={s.grow}>{children}</Text>
    </View>
  );
}

function A({ href, children }: { href: string; children: ReactNode }) {
  return href ? (
    <Link src={href} style={s.link}>
      {children}
    </Link>
  ) : (
    <Text>{children}</Text>
  );
}

/** Bolds the profile owner inside an author list. */
function Authors({ authors, name }: { authors: string; name: string }) {
  const parts = authors.split(name);
  return (
    <Text>
      {parts.map((part, i) => (
        <Text key={i}>
          {i > 0 && <Text style={s.bold}>{name}</Text>}
          {part}
        </Text>
      ))}
    </Text>
  );
}

function CvDocument({ profile: p }: { profile: Profile }) {
  const links = [
    { label: "Portfolio", url: p.siteUrl },
    ...p.socials.filter((x) => x.platform !== "email").map((x) => ({ label: x.label, url: x.url })),
  ];
  const jobs = p.experiences.filter((e) => e.showOnCv);
  const projects = p.projects.filter((x) => x.showOnCv);

  return (
    <Document title={`${p.name} - CV`} author={p.name} subject={p.headline} language="en">
      <Page size="A4" style={s.page}>
        <Text style={s.name}>{p.name}</Text>
        <Text style={s.headline}>{p.headline}</Text>
        <Text style={s.contact}>
          {[p.phone, p.location].filter(Boolean).join(" | ")}
          {p.email && (
            <Text>
              {" | "}
              <A href={`mailto:${p.email}`}>{p.email}</A>
            </Text>
          )}
        </Text>
        <Text style={s.contact}>
          {links.map((l, i) => (
            <Text key={l.url}>
              {i > 0 && " | "}
              <A href={l.url}>{l.label}</A>
            </Text>
          ))}
        </Text>

        {p.summary && (
          <Section title="Summary">
            <Text>{p.summary}</Text>
          </Section>
        )}

        {jobs.length > 0 && (
          <Section title="Experience">
            {jobs.map((e) => (
              <View key={e.id} style={s.entry}>
                <View style={s.row} minPresenceAhead={30}>
                  <Text style={s.grow}>
                    <Text style={s.bold}>{e.role}</Text>, {e.company}
                    {e.location ? `, ${e.location}` : ""}
                  </Text>
                  <Text style={s.italic}>{e.period}</Text>
                </View>
                {e.bullets.slice(0, e.cvBulletCount).map((b, i) => (
                  <Bullet key={i}>{b}</Bullet>
                ))}
              </View>
            ))}
          </Section>
        )}

        {p.skillGroups.length > 0 && (
          <Section title="Technical Skills">
            {p.skillGroups.map((g) => (
              <Text key={g.name} style={s.line}>
                <Text style={s.bold}>{g.name}: </Text>
                {g.skills.join(", ")}
              </Text>
            ))}
          </Section>
        )}

        {p.publications.length > 0 && (
          <Section title="Peer-Reviewed Publications">
            {p.publications.map((x) => (
              <View key={x.id} style={s.entry} wrap={false}>
                <View style={s.row}>
                  <Text style={[s.grow, s.bold]}>{x.title}</Text>
                  <Text style={s.italic}>{x.year}</Text>
                </View>
                <Authors authors={x.authors} name={p.name} />
                <Text>
                  <Text style={s.italic}>{x.venue}</Text>
                  {x.status ? `. ${x.status}` : ""}
                  {x.doi && (
                    <Text>
                      {". DOI: "}
                      <A href={`https://doi.org/${x.doi}`}>{x.doi}</A>
                    </Text>
                  )}
                </Text>
              </View>
            ))}
          </Section>
        )}

        {projects.length > 0 && (
          <Section title="Projects">
            {projects.map((x) => (
              <View key={x.id} style={s.entry} wrap={false}>
                <Text>
                  <Text style={s.bold}>{x.title}</Text>
                  {x.subtitle ? `, ${x.subtitle}` : ""}
                  {(x.github || x.link) && (
                    <Text>
                      {" | "}
                      <A href={x.github || x.link}>{x.github ? "GitHub" : "Link"}</A>
                    </Text>
                  )}
                </Text>
                <Text>{x.description}</Text>
              </View>
            ))}
          </Section>
        )}

        {p.openSource.length > 0 && (
          <Section title="Open Source">
            {p.openSource.map((o) => (
              <View key={o.id} style={s.entry} wrap={false}>
                <Text>
                  <Text style={s.bold}>{o.project}</Text>
                  {o.organization ? `, ${o.organization}` : ""}
                  {o.repoUrl && (
                    <Text>
                      {" | "}
                      <A href={o.repoUrl}>GitHub</A>
                    </Text>
                  )}
                </Text>
                <Text>{o.description}</Text>
                {o.contributions.length > 0 && (
                  <Bullet>
                    {o.contributions.map((c, i) => (
                      <Text key={c.title}>
                        {i > 0 && ", "}
                        <A href={c.url}>{c.title}</A> ({c.severity})
                      </Text>
                    ))}
                  </Bullet>
                )}
              </View>
            ))}
          </Section>
        )}

        {p.education && (
          <Section title="Education">
            <View style={s.row} wrap={false}>
              <Text style={s.grow}>
                <Text style={s.bold}>{p.education.degree}</Text>
                {p.education.grade ? `, ${p.education.grade}` : ""}
                {`\n${[p.education.school, p.education.location].filter(Boolean).join(", ")}`}
              </Text>
              <Text style={s.italic}>{p.education.period}</Text>
            </View>
          </Section>
        )}

        {p.awards.length + p.certifications.length + p.community.length > 0 && (
          <Section title="Awards, Certifications and Community">
            {p.awards.length > 0 && (
              <Text style={s.line}>
                <Text style={s.bold}>Awards: </Text>
                {p.awards
                  .map((a) => `${rankLabel(a.rank)}, ${a.title}${a.event ? ` (${a.event})` : ""}`)
                  .join("; ")}
              </Text>
            )}
            {p.certifications.length > 0 && (
              <Text style={s.line}>
                <Text style={s.bold}>Certifications: </Text>
                {p.certifications.map((c, i) => (
                  <Text key={c.id}>
                    {i > 0 && "; "}
                    <A href={c.link}>{c.title}</A>
                    {c.issuer ? ` (${c.issuer})` : ""}
                  </Text>
                ))}
              </Text>
            )}
            {p.community.length > 0 && (
              <Text style={s.line}>
                <Text style={s.bold}>Community: </Text>
                {p.community
                  .map((c) => `${c.role}, ${c.org}${c.year ? `, ${c.year}` : ""}`)
                  .join("; ")}
              </Text>
            )}
          </Section>
        )}
      </Page>
    </Document>
  );
}

export function renderCv(profile: Profile): Promise<Buffer> {
  return renderToBuffer(<CvDocument profile={profile} />);
}
