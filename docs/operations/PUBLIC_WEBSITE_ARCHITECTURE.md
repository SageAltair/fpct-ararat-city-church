# FPCT Ararat City Church: Public Website Architecture

Status: Approved implementation baseline
Scope: Public website only. Administrative and member application workflows remain outside this redesign.
Languages: English and Kiswahili.
Location context: Singida, Tanzania.

## Product objective

The public website is the church's digital front door. It must help a first-time visitor understand the church, discover how it serves, access useful biblical resources, plan attendance, and contact the church without confusion or invented information.

## Primary navigation

1. Home: concise introduction, current events when published, selected resources, and clear next steps.
2. About: church identity, beliefs, vision, mission, and the Reach / Transform / Empower philosophy.
3. Ministries: ministry areas, purpose, activities, and participation pathways.
4. Resources: the single public destination for articles, devotionals, Bible teachings, sermons, audio, video, images, and documents.
5. Visit Us: verified location, approved gathering schedule, published events, and practical visitor guidance.
6. Contact: authoritative contact channels and enquiry pathways.

The former Church Life destination is retired as a primary destination. Existing /church-life and localized /{locale}/church-life URLs must remain compatible by redirecting to the corresponding Resources page. Do not duplicate publication sections inside Ministries.

## Content ownership

- A publication has one canonical record and one canonical detail URL.
- Publication previews may appear on Home and in relevant related-content lists, but all appearances must use the same title, category label, language variant, date, and featured image.
- Resource media items remain separate records, but are discoverable in the same Resources experience.
- Ministry descriptions belong to Ministries, not the publication library.
- Events belong to the church calendar and may be previewed on Home and Visit Us.
- Church settings are the authoritative source for public contact, location, and schedule data. Do not invent fallbacks.
- Missing or unpublished data must produce honest empty states, not fabricated content or fake editorial previews.

## Publication taxonomy

Canonical visible categories:
- Article / Makala
- Devotional / Tafakari
- Bible teaching / Mafundisho ya Biblia
- Sermon / Mahubiri
- Publication / Chapisho as a safe fallback

Legacy database values are normalized at the presentation boundary. Raw identifiers must never be rendered to visitors.

## Shared design system

- Preserve the established forest-green, warm-cream, muted-gold and charcoal identity.
- Use semantic public tokens for page, surface, text, muted text, border, brand, accent, typography, spacing, and radii.
- Public tokens and components must be scoped so they cannot change admin or member experiences.
- Use a shared page container, page introduction, section heading, card, button, and publication/media presentation.
- Support both light and dark themes with verified contrast.
- Maintain equal-quality English and Kiswahili layouts.
- Design and test mobile first, then tablet and desktop.

## Page responsibilities

| Page | Primary responsibility | Exclusions |
| --- | --- | --- |
| Home | Introduce the church and route visitors to useful next steps | Repeating full About or Ministries content |
| About | Explain identity and beliefs | Duplicating the entire ministry strategy |
| Ministries | Explain ministry areas and participation | Publication grids and article libraries |
| Resources | Discover and read/listen/watch/download church resources | Ministry descriptions |
| Visit Us | Help visitors plan an actual visit | Unverified directions or invented schedule |
| Contact | Provide authoritative communication channels | Duplicate contact blocks |

## Non-negotiable quality gates

- No placeholder editorial material or preview labels on public pages.
- No duplicate publication destinations or duplicated publication sections.
- No raw database identifiers as visible labels.
- Featured images follow their publication across every preview and detail surface.
- No fabricated contact details, address, gathering times, or events.
- No public redesign may alter admin/member visual behavior.
- Preserve existing content, bilingual support, publication infrastructure, and data records.
- Test all six routes in both languages, at mobile/tablet/desktop widths, in light and dark themes.
- Verify keyboard navigation, semantic landmarks, image alternatives, links, empty/error/loading states, and publication image consistency.
- Work locally and in staging only. Production must not be modified as part of this task.

## Implementation order

1. Preserve current working state and map routes/components/data ownership.
2. Establish public-only design tokens and shared presentation primitives.
3. Correct navigation and route boundaries without breaking legacy URLs.
4. Consolidate publications and media into Resources with shared taxonomy and image handling.
5. Refine Home, About, Ministries, Visit Us, and Contact page hierarchy.
6. Remove hardcoded public data fallbacks and unfinished placeholders.
7. Run automated checks and a responsive browser acceptance matrix.

## Ministry directory data gate

The current app.ministries table contains active QA/test records and does not currently establish which ministry records are approved for public display. The public website must not infer public visibility from status='active'. Until a reviewed public-publication workflow or explicit public visibility field exists, the Ministries page must present only the approved strategic ministry content and direct enquiries to the church. Never expose QA ministry names, internal leaders, member counts, assignments, or other operational metadata.

## Implementation and verification log (2026-12-30)

Implemented in the local working copy:
- Six-destination public navigation: Home, About, Ministries, Resources, Visit Us, Contact.
- Legacy Church Life routes redirect to Resources.
- Central bilingual publication taxonomy and human-readable labels.
- Unified Resources library with publication and media filters, search, and featured-image cards. Publication and media requests load independently so a slow media endpoint cannot block publication discovery.
- Homepage publication previews use the same taxonomy and canonical Resources destination.
- Ministries no longer embeds publication listings. Until ministry records have explicit public approval, the page uses verified strategic copy and a Contact participation pathway.
- Visit Us renders a map-directions link only when an actual configured street address exists.
- Contact/footer render configured contact channels only; fabricated personal-name and phone fallbacks are removed.
- Public-only design tokens and resource/participation presentation styles.
- English document language now follows the actual locale URL after client navigation.
- Public header controls have a protected compact visual size: EN/SW buttons 26px and the theme toggle 30px. The browser regression test verifies these dimensions and the six-link navigation.

Local data observations at verification:
- 14 public publications; all 14 have featured images.
- 1 separate media item.
- 0 upcoming events at the time of inspection.
- No street address configured, so no map destination is fabricated.
- The active ministry table contained 96 QA/test rows and no confirmed public ministry records. These rows are not exposed.

Verification:
- Production build in an isolated local copy: PASS (Next.js 16.5.2; 56 static pages generated; no deployment).
- TypeScript: PASS.
- ESLint on changed source files: PASS.
- Publication taxonomy tests: PASS.
- Public route/navigation/legacy redirect tests: PASS.
- Visitor/contact data-contract tests: PASS.
- Resource taxonomy/image/related-publication tests: PASS.
- Public page responsibility tests: PASS.
- Page-state regression tests: PASS.
- Accessibility browser check: 14 localized route checks, 0 failures.
- Browser smoke: 39 route/viewport checks at 375px, 768px and 1280px, 0 layout/language/navigation failures; dark-theme toggle PASS.
- Dark resource-card browser check: PASS; card background, body text, heading text and dark-mode ink token verified.
- Responsive browser matrix: 126 viewport checks completed with no overflow/theme failures. The initial run found language-switch touch targets below 44px. The late CSS overrides causing that regression were removed, and a targeted browser test then confirmed 44x44px language controls, a 44x44px theme control, 48px navigation links, and Escape-to-close behavior. The full matrix was not rerun after that final touch-target correction.

Remaining external content dependency:
- The church must configure and verify its street address before turn-by-turn directions can be displayed.
- Upcoming events will remain absent until approved events are published.
- A future ministry publishing workflow or explicit public-visibility field is required before ministry records can be listed publicly.
