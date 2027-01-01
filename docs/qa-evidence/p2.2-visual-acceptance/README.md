# P2.2 authenticated visual acceptance

Local-only browser evidence captured 2026-12-27 against the FPCT development server and `fpct_ararat_city_church_local`.

## Matrix

| Screen | Desktop 1440 x 1000 | Mobile 390 x 844 |
|---|---|---|
| Publishing Studio rich-text editor | Light and dark | Light and dark |
| Linked-member dashboard | Light and dark | Light and dark |

## Results

- All eight authenticated screenshots were captured and visually inspected.
- No horizontal document overflow at either viewport width.
- The rich-text editing surface remained readable in both themes. Browser-computed surface/foreground colors were `rgb(255, 255, 255)` / `rgb(38, 59, 48)` in light mode and `rgb(25, 39, 32)` / `rgb(231, 236, 230)` in dark mode.
- The member portal theme control was clicked in the browser and changed the document theme in both directions.
- The member portal now uses the shared public semantic palette for its dashboard cards and weekly schedule, with explicit readable action-link contrast.
- Authenticated temporary QA users, linked member fixture, operational incident, audit event, browser cookie and target were cleaned up; the test reported `QA_CLEANUP_PASS`.

## Screenshots

- [Editor desktop, light](editor-desktop-light.png)
- [Editor desktop, dark](editor-desktop-dark.png)
- [Editor mobile, light](editor-mobile-light.png)
- [Editor mobile, dark](editor-mobile-dark.png)
- [Member desktop, light](member-desktop-light.png)
- [Member desktop, dark](member-desktop-dark.png)
- [Member mobile, light](member-mobile-light.png)
- [Member mobile, dark](member-mobile-dark.png)

This evidence closes the P2.2 visual-acceptance blocker only. It is not a release-readiness approval.
