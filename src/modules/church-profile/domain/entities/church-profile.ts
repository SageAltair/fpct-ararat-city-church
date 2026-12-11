export type SupportedLocale = "en" | "sw";

export interface LocalizedText {
  en: string;
  sw: string;
}

export interface ChurchProfile {
  readonly name: string;
  readonly abbreviation: string;
  readonly motto: LocalizedText;
  readonly vision: LocalizedText;
  readonly mission: LocalizedText;
  readonly identityStatement: LocalizedText;
  readonly supportedLocales: readonly SupportedLocale[];
  readonly defaultLocale: SupportedLocale;
}
