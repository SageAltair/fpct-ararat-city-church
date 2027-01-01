# Public resource rights register

**Scope:** Static publications and the database-backed public media library for FPCT Ararat City Church.
**Last reviewed:** 2026-12-24
**Rule:** A file stays publicly downloadable only when the church can document authorship, public-domain status, or written permission covering online distribution. A filename, local copy, or attribution in the catalogue is not proof of distribution rights.

## Withdrawn publication

| File | Catalogue title / attribution | Status | Action |
|---|---|---|---|
| `Alone With God_ Rediscovering t - John MacArthur.pdf` | *Alone with God*, John MacArthur | **WITHDRAWN** | Removed from the public tree and catalogue because the audit identified an all-rights-reserved publication without recorded permission. |

## Quarantined static inventory

All 10 remaining static items were removed from the public `public/Resources` directory and public catalogue until rights are verified. The expected external quarantine directory was absent during the 2027-01-01 recovery check, but the original archive copy was present at `C:\Dev\Builder\02-Projects\client\_fpct-archive\resources\quarantine-20261224`. All 10 original files were restored from that archive into `C:\Dev\Builder\02-Projects\client\fpct-ararat-city-church-resource-quarantine-20261224` and verified against the archive's `SHA256SUMS.txt`. Nine files also match repository commit `0bec73f`; `Uongozi.txt` differs, so the archive version is authoritative and the Git-derived variant is preserved separately under `alternate_git_recovery`. `RECOVERY_MANIFEST.json` records the verified archive source and hashes. The restored directory remains outside the Git repository and deployment artifacts.

| File | Catalogue title / attribution | Rights evidence | Status |
|---|---|---|---|
| `Historia ya Mitume2024.pdf` | Historia ya Mitume | Not yet recorded | **QUARANTINED** |
| `KANISA LINAPOPITA JANGWANI.docx` | Kanisa Linapopita Jangwani | Not yet recorded | **QUARANTINED** |
| `Kuomba Kwa Roho - Pastor James Kalekwa.pdf` | Kuomba kwa Roho; Pastor James Kalekwa named in filename | Not yet recorded | **QUARANTINED** |
| `MISINGI 5 YA MAOMBI.docx` | Misingi Mitano ya Maombi | Not yet recorded | **QUARANTINED** |
| `MTU APENDWAYE - PASTOR ADAM SAMSON.pdf` | Mtu Apendwaye; Pastor Adam Samson named in filename/catalogue | Not yet recorded | **QUARANTINED** |
| `MUNGU AMENITAMBULISHA - NEW 22.pdf` | Mungu Amenitambulisha | Not yet recorded | **QUARANTINED** |
| `PASTORS HEALTH-2025.pdf` | Pastors' Health | Not yet recorded | **QUARANTINED** |
| `Self Leadership.pdf` | Self-Leadership | Not yet recorded | **QUARANTINED** |
| `UKOMBOZI RELOADED MARCH 2022.pdf` | Ukombozi Reloaded | Not yet recorded | **QUARANTINED** |
| `Uongozi.txt` | Uongozi | Not yet recorded | **QUARANTINED** |

## Database-backed media audit (local database only)

A read-only transaction against the local database on 2026-12-24 found 1 `app.media_assets` row: 1 public and 0 private.

| Title | File reference | Classification | Decision |
|---|---|---|---|
| Official FPCT Ararat City Church Logo | `/assets/brand/fpct-logo.jpg` | Church identity image, not a publication | Retained as the site's brand asset; file exists locally (SHA-256 `DB5DC94BA363D65EF1DA929BFC1F8F69CA553C7C042EC09CAD3C0EA3A001B359`). |

This is a local database finding only. Staging was not queried. The logo's formal ownership approval is not recorded in the media row and should be confirmed by church leadership. Do not treat this one-row local result as proof of staging inventory.

## Public media publishing control

New public media uploads and private-to-public visibility changes now require a recorded rights attestation:
- rights basis: church-authored, public domain, or written permission;
- author or rights holder;
- evidence reference (document name, internal record ID or source);
- permission date when the basis is written permission;
- distribution scope that explicitly covers public online distribution;
- confirmation by the signed-in publisher that the evidence was reviewed.

The application writes a `media.rights_attested` append-only audit event in the same database transaction as media creation or visibility change. The event identifies the acting account and records the supplied evidence metadata. This is an accountable staff attestation, not automated legal verification: the reviewer must inspect the referenced evidence and confirm its scope before publishing. Private uploads do not require public-distribution evidence.

## Required evidence before republication

For each quarantined item, record:
1. Actual author or rights holder.
2. Whether the work is church-authored, public domain, or third-party.
3. Written permission or licence explicitly covering public online distribution, where required.
4. Permission date, granting party, scope, expiry and attribution conditions.
5. Person who reviewed and approved publication.

**Current result:** 1 publication withdrawn; 10 source files remain quarantined from public distribution but are now available as private admin previews in both local and staging media libraries. All 10 private storage objects were read back and SHA-256 verified; all corresponding media rows have `is_public=false`. No document was added to the public library. Public media publishing remains gated by a rights attestation and audit event. P0.1 remains **IN PROGRESS** until rights evidence for each item is reviewed and church leadership confirms the logo's ownership. The withdrawn PDF may still exist in older Git history; no history rewrite was performed.

## Private admin preview recovery and verification - 2027-01-01

- Recovered all 10 original files from the preserved archive at `_fpct-archive/resources/quarantine-20261224` after the expected external copy was found missing. All 10 match the archive's original SHA256SUMS.txt. Nine also match commit `0bec73f`; the archive's Uongozi.txt differs from the Git-derived version, which is retained separately under alternate_git_recovery. The external recovery manifest records each original filename, source archive, byte size, and SHA-256.
- Uploaded 7 PDFs, 2 DOCX files, and 1 TXT file to the local private media store and created 10 local `app.media_assets` rows. All 10 local files were read back and their SHA-256 values matched the recovered originals.
- Uploaded the same 10 files to the staging Supabase bucket `fpct-private-documents`. The bucket is private. Every object was downloaded after upload and its SHA-256 matched the original.
- Created 10 staging `app.media_assets` rows with `media_type='document'` and `is_public=false`. No rights attestation was fabricated and no document was published to the public media bucket.
- Upload validation now supports PDF, DOCX, and UTF-8 TXT, including file-signature checks. PDF and TXT private links can open inline; DOCX remains a protected download.
- **Publication status remains BLOCKED pending rights review.** These files are available for authorized admin inspection only. The new storage MIME allowlist does not override the application-level rights attestation required for public publication.


## Local re-verification - 2026-12-26

- Rechecked the external quarantine directory: all 10 manifest entries exist and their SHA-256 hashes match (10 PASS, 0 FAIL). No quarantined file was restored.
- Rechecked the repository public/ tree and tracked public files: no PDF, DOC/DOCX, ODT, EPUB, TXT, RTF, PPT/PPTX or XLS/XLSX publication file is present.
- Removed the now-empty legacy static resource-card renderer from the public Resources page. The page continues to use the database-backed public media library.
- The public media query now excludes any media asset currently referenced by church_settings.logo_url or favicon_url, so identity assets remain usable for site branding without being advertised as downloadable library publications.
- The regression contract now checks the quarantined inventory, empty static catalogue, absence of legacy /Resources/ links, brand-asset exclusion query and public API wiring.
- This is local source/inventory evidence. No staging media inventory or database-backed public API fixture was run. P0.1 remains IN PROGRESS pending rights-holder evidence for the 10 quarantined items, church leadership confirmation of logo ownership, and an authorized staging inventory.
