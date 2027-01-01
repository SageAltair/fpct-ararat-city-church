export type PublicationContentType = "article" | "devotional" | "teaching" | "sermon" | "other";

const CONTENT_TYPE_ALIASES: Record<string, PublicationContentType> = {
  article: "article",
  articles: "article",
  devotional: "devotional",
  devotionals: "devotional",
  reflection: "devotional",
  teaching: "teaching",
  bible_teaching: "teaching",
  bible_teachings: "teaching",
  sermon: "sermon",
  sermons: "sermon",
};

const LABELS: Record<PublicationContentType, { en: string; sw: string }> = {
  article: { en: "Article", sw: "Makala" },
  devotional: { en: "Devotional", sw: "Tafakari" },
  teaching: { en: "Bible teaching", sw: "Mafundisho ya Biblia" },
  sermon: { en: "Sermon", sw: "Mahubiri" },
  other: { en: "Publication", sw: "Chapisho" },
};

export function normalizePublicationType(value: string | null | undefined): PublicationContentType {
  const key = (value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  return CONTENT_TYPE_ALIASES[key] ?? "other";
}

export function publicationTypeLabel(value: string | null | undefined, language: "en" | "sw"): string {
  return LABELS[normalizePublicationType(value)][language];
}

export function publicationTypeFilter(value: string | null | undefined): "articles" | "devotionals" | "teachings" | "sermons" | "other" {
  const type = normalizePublicationType(value);
  if (type === "article") return "articles";
  if (type === "devotional") return "devotionals";
  if (type === "teaching") return "teachings";
  if (type === "sermon") return "sermons";
  return "other";
}
