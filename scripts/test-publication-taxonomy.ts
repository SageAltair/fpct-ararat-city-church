import assert from "node:assert/strict";
import { normalizePublicationType, publicationTypeFilter, publicationTypeLabel } from "../src/app/publication-taxonomy";

assert.equal(normalizePublicationType("article"), "article");
assert.equal(normalizePublicationType("devotional"), "devotional");
assert.equal(normalizePublicationType("teaching"), "teaching");
assert.equal(normalizePublicationType("bible_teaching"), "teaching");
assert.equal(normalizePublicationType("Bible Teaching"), "teaching");
assert.equal(normalizePublicationType("sermon"), "sermon");
assert.equal(normalizePublicationType("unknown-value"), "other");
assert.equal(publicationTypeFilter("bible_teaching"), "teachings");
assert.equal(publicationTypeLabel("article", "en"), "Article");
assert.equal(publicationTypeLabel("devotional", "sw"), "Tafakari");
assert.equal(publicationTypeLabel("bible_teaching", "en"), "Bible teaching");
assert.equal(publicationTypeLabel("sermon", "sw"), "Mahubiri");
assert.equal(publicationTypeLabel("legacy_value", "en"), "Publication");

console.log("PASS publication taxonomy normalization and bilingual labels");
