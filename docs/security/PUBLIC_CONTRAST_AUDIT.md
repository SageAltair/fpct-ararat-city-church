# Public rendered contrast audit

**Date:** 2026-12-25  
**Status:** INCOMPLETE - potential failures require visual/background verification

## Scope and method

An exploratory browser audit inspected the 10 primary Swahili/English public routes at 1280px and 390px CSS viewport widths, in light and dark themes. It examined 3,096 visible text samples. The calculation used computed foreground colors and the nearest solid ancestor background, including alpha compositing, and applied WCAG AA thresholds of 4.5:1 for normal text and 3:1 for large text.

The scan returned 164 potential low-contrast pairs and 40 cases it could not resolve because an ancestor used a background image or opacity. The count includes repeated route/viewport/theme occurrences, not 164 unique design tokens.

## Representative candidates

| Text/context | Observed pair | Ratio | AA target |
|---|---|---:|---:|
| Active navigation label on light header | `#a18450` on white | 3.54:1 | 4.5:1 |
| Inactive language control | `#969b91` on `#f7f7f3` | 2.64:1 | 4.5:1 |
| Small section label on forest green | `#705421` on `#173d30` | 1.71:1 | 4.5:1 |
| Schedule weekday metadata | `#8a927f` on white | 3.23:1 | 4.5:1 |
| Schedule numbering | `#a18450` on white | 3.54:1 | 4.5:1 |
| Resource metadata | `#899188` on `#fbfbf8` | 3.13:1 | 4.5:1 |
| Header brand sublabel | `#8b806a` on white, 7px | 3.89:1 | 4.5:1 |
| Introductory paragraph | `#667168` on `#edf0e9` | 4.42:1 | 4.5:1 |

These are candidate findings, not a signed WCAG conformance result. Some rendered text is over photography, gradients, or layered dark sections; nearest-ancestor background inference can misclassify such elements. Decorative quote marks and image captions also need separate treatment from ordinary content text.

## Changes and release decision

- No contrast CSS override from this exploratory pass was retained. A temporary override experiment did not clear the candidate findings and was reverted rather than leaving unverified styling changes.
- Existing selected token-level contrast assertions remain useful but do not cover every rendered text/background combination.
- P1.2 remains IN PROGRESS. Do not mark the public site WCAG AA contrast acceptance complete based on this scan.

## Required follow-up

1. Verify each candidate against the actual rendered background, including image overlays and dark-section boundaries.
2. Group confirmed failures by shared component/token and correct the source styles rather than adding scattered overrides.
3. Re-run the rendered audit in both themes and viewports, then complete manual visual and assistive-technology review.
## Targeted rendered verification - 2026-12-25

- Corrected confirmed light-theme contrast issues in the shared public header: brand sublabel, location, inactive language control and active navigation. Also corrected dark-section kickers and direction-card body copy, with explicit dark-theme overrides.
- A first browser run exposed one incorrect light-theme override on the scripture-section label: its actual rendered surface is light, not forest green. The selector was corrected to the dark-gold foreground and re-tested. No broad background assumption was retained.
- Added pnpm test:public-contrast for seven foreground/background contrast assertions and pnpm test:public-contrast:browser for actual rendered checks through the authorized Edge CDP session.
- PASS: 76 visible samples across all 10 primary Swahili/English public routes in both light and dark themes. Sampled header metadata, language control, active navigation, dark-section labels, direction-card copy and resource metadata. Every sampled normal-text pair met 4.5:1 or the applicable large-text threshold.
- PASS: public contrast source test, rendered browser test, public locale contract, public responsive contract, TypeScript and Next.js 16.5.2 production build (104 routes).
- Scope limitation: 76 targeted samples do not exhaustively prove every public text/background state. Image overlays, gradients, dynamic content and the remaining 40 unresolved exploratory cases still need candidate-by-candidate/manual review. Manual screen-reader/assistive-technology review, human Swahili editorial sign-off and staging acceptance remain outstanding.
- No staging or production changes, database mutations, emails or deployments.
## Gradient-aware rendered follow-up - 2026-12-25

- Expanded the browser inspection to all visible text nodes whose ancestor uses a CSS background image/gradient, opacity, filter or blend mode across the 10 primary routes and both themes. The scan found 108 route/theme text-node occurrences and 50 unique text/style signatures; the unresolved gradient candidates clustered in the Core Scriptures section on the Ministries page.
- The earlier nearest-solid-ancestor approximation incorrectly treated the scripture section as a light surface. Its actual surface is a dark forest gradient. The light-theme section kicker was rendering at 1.73:1 against the darkest base stop, and the dark-theme section heading inherited a dark foreground at 1.45:1. Both were confirmed failures.
- Corrected the light-theme scripture kicker to #e0c78f and explicitly set the scripture heading to white in both themes. The dark-theme kicker retains its accessible gold foreground.
- Updated the rendered browser test to evaluate these two elements against the actual worst-case base gradient stop (#173c30), rather than inferring a white background from transparent computed background colors. Added gradient-aware source assertions.
- PASS: 8 token-level foreground/background assertions; 80 rendered samples across 10 primary Swahili/English routes in both themes; all sampled pairs meet the applicable WCAG AA contrast threshold. Production build PASS (104 routes).
- Remaining scope: the original 40 image/opacity cases are not declared resolved by this targeted gradient check. Candidate-by-candidate verification of text over photography, pseudo-element overlays, dynamic content and other non-solid surfaces remains INCOMPLETE, as do manual assistive-technology review, human Swahili editorial sign-off and staging acceptance.
- No staging or production changes, database mutations, emails or deployments.

## Homepage hero photograph contrast correction - 2026-12-25

- Root cause: `.hero-art` is positioned as a full-hero background layer (`inset: 0`), so the homepage photograph sits behind the hero copy, not merely inside a separate right-hand image panel. The earlier solid-background/nearest-ancestor checks did not evaluate the photo pixels beneath the copy.
- Pixel sampling of the real `/1.jpeg` image exposed failures on desktop and mobile. The desktop eyebrow fell to 4.14:1; on mobile the eyebrow fell to 1.28:1 and the gold accent heading to 2.11:1. The light/dark theme toggle did not change this because the photo scrim is shared.
- Strengthened the desktop and mobile photo scrim to a dark-green horizontal gradient with 0.92 opacity at the left edge and a minimum 0.82 at the right edge, retaining the existing vertical darkening layer. This keeps the photograph visible while protecting text over the brightest possible image areas.
- Added `pnpm test:public-hero-contrast` (`scripts/test-public-hero-image-contrast.mjs`). It samples the actual image after `object-fit: cover` and `object-position` cropping, composites the CSS scrims and hero pseudo-element in stacking order, composites alpha-based text colors, and checks normal/large-text thresholds.
- PASS: 56 rendered text/photo checks across Swahili and English, light and dark themes, and desktop (1365px) and mobile (390px) viewports. The test also asserts the horizontal, vertical and pseudo-element overlay stops so an untested CSS change fails closed.
- PASS: 80 existing public contrast samples across 10 routes and both themes; 8 token-level assertions; locale-routing and responsive contracts; targeted ESLint; `git diff --check`; Next.js production build with 104 routes.
- Scope limitation: this verifies the homepage hero photograph and its text. The remaining exploratory image/opacity candidates elsewhere in the public site still require candidate-by-candidate review. Manual assistive-technology review, human Swahili editorial sign-off and staging acceptance remain INCOMPLETE.
- No staging or production changes, database mutations, emails or deployments.

## Analytics consent panel contrast follow-up - 2026-12-25

- Reviewed the second image/overlap candidate (/2.jpeg). The apparent overlap is the fixed analytics-consent panel layered above the page, not text drawn directly over exposed photograph pixels. The panel uses an opaque white surface in light theme and an opaque dark-green surface in dark theme, so the underlying photograph does not affect its text contrast.
- Calculated WCAG relative-luminance contrast for the panel's actual CSS foreground/background pairs: light heading 12.00:1, light body copy 5.09:1, light decline action 9.49:1, light accept action 12.02:1; dark heading 12.67:1, dark body copy 8.40:1, dark decline action 10.88:1. All exceed the 4.5:1 normal-text AA threshold.
- PASS: existing pnpm test:analytics-consent:browser on the local verification server. Verified first-visit no-consent state, decline, footer reopening, acceptance, analytics resume, and withdrawal. Analytics network requests were intercepted/aborted by the test; no analytics writes were made.
- The panel is not a confirmed contrast failure. The remaining image/opacity review is still incomplete for other candidates; manual assistive-technology review, human Swahili editorial sign-off and staging acceptance remain outstanding.
- No staging or production changes, database mutations, emails or deployments.
