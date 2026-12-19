export const visitorSources = ["sunday_service", "event", "website", "invitation", "community_outreach", "other"] as const;
export const visitorStatuses = ["new", "contacted", "connected", "converted", "archived"] as const;
export const followUpChannels = ["phone", "whatsapp", "in_person", "email", "other"] as const;
export const followUpOutcomes = ["no_answer", "message_left", "reached", "invited", "needs_pastoral_care", "other"] as const;

export function isValidVisitorDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function validateVisitorInput(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { errors: ["A visitor record is required."] };
  const data = input as Record<string, unknown>;
  const read = (key: string, max: number) => {
    const value = data[key];
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value !== "string" || value.trim().length > max) throw new Error(key + " must be text with at most " + max + " characters.");
    return value.trim();
  };
  try {
    const firstName = read("firstName", 80);
    const lastName = read("lastName", 80);
    if (!firstName || !lastName) return { errors: ["First name and last name are required."] };
    const email = read("email", 254)?.toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
    const phoneNumber = read("phoneNumber", 32);
    if (phoneNumber && !/^\+?[0-9 ()-]{7,32}$/.test(phoneNumber)) throw new Error("Enter a valid phone number.");
    if (!phoneNumber && !email) throw new Error("A phone number or email address is required.");
    const visitDate = read("visitDate", 10);
    if (visitDate && !isValidVisitorDate(visitDate)) throw new Error("Visit date must be a valid calendar date in YYYY-MM-DD format.");
    const source = read("source", 32) ?? "sunday_service";
    if (!(visitorSources as readonly string[]).includes(source)) throw new Error("Choose a valid visitor source.");
    const locale = read("preferredLocale", 2) ?? "sw";
    if (!["sw", "en"].includes(locale)) throw new Error("Preferred language must be sw or en.");
    const notes = read("notes", 1000);
    return { value: { firstName, lastName, phoneNumber, email, visitDate, source, firstVisit: data.firstVisit === undefined ? true : data.firstVisit === true, preferredLocale: locale, consentToContact: data.consentToContact === true, notes }, errors: [] };
  } catch (error) {
    return { errors: [error instanceof Error ? error.message : "Invalid visitor details."] };
  }
}

export function validateFollowUpInput(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { errors: ["A follow-up record is required."] };
  const data = input as Record<string, unknown>;
  if (typeof data.channel !== "string" || !(followUpChannels as readonly string[]).includes(data.channel)) return { errors: ["Choose a valid contact channel."] };
  if (typeof data.outcome !== "string" || !(followUpOutcomes as readonly string[]).includes(data.outcome)) return { errors: ["Choose a valid follow-up outcome."] };
  if (typeof data.summary !== "string" || data.summary.trim().length < 2 || data.summary.trim().length > 1000) return { errors: ["Follow-up summary must be between 2 and 1,000 characters."] };
  const next = data.nextFollowUpAt;
  if (next !== undefined && next !== null && next !== "" && (typeof next !== "string" || !isValidVisitorDate(next))) return { errors: ["Next follow-up date must be a valid calendar date in YYYY-MM-DD format."] };
  return { value: { channel: data.channel, outcome: data.outcome, summary: data.summary.trim(), nextFollowUpAt: next || null }, errors: [] };
}
