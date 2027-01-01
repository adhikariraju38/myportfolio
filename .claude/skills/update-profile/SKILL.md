---
name: update-profile
description: Update Raju's professional profile (jobs, papers, skills, projects, title) everywhere at once. Use when asked to add or change something on the CV, portfolio, GitHub README or LinkedIn.
---

The portfolio database is the only source. The site, `/cv.pdf` and the GitHub README are generated
from it. LinkedIn is pasted by hand, because it has no edit API for personal accounts.

1. `npm run profile -- get` shows the current content with ids.
2. Write the changes to a JSON file in `.local/`:
   ```json
   { "operations": [
     { "resource": "publications", "action": "update", "id": "<uuid>", "data": { "doi": "10.1016/…" } },
     { "resource": "experience", "action": "create", "data": { "company": "…", "role": "…", "startDate": "2027-02" } }
   ] }
   ```
   Arrays and nested objects (`bullets`, `tech`, `socials`, `stats`, `jsonLd`) are replaced whole.
   Use `"isVisible": false` (projects: `"isPublished": false`) to hide something; avoid `delete`.
3. `npm run profile -- apply <file>` is a dry run. Show the user the differences.
4. After they agree, run it again with `--save`. This changes the public site, CV and README.
5. `npm run profile -- linkedin` prints what to paste. Once the user says they have pasted it, run
   `npm run profile -- confirm-linkedin all`.

Content rules:
- The title, headline and years live in `settings` (`jobTitle`, `headline`, `yearsExperience`).
  Elsewhere write `{title}`, `{headline}` or `{years}`.
- Only peer-reviewed papers are visible. Preprints and papers under review stay hidden.
- No figure the user couldn't defend in an interview, and no long dashes.
- The first bullets of each job are the ones on the CV (`cvBulletCount`).
- Never guess a fact. Ask.
