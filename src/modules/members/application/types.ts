export type MemberStatus = "active" | "inactive" | "transferred" | "deceased";
export type BaptismStatus = "baptized" | "not_baptized" | "unknown";
export type Locale = "sw" | "en";

export interface MemberRecord {
  id: string; member_number: string; auth_user_id: string | null;
  first_name: string; middle_name: string | null; last_name: string;
  preferred_name: string | null; email: string | null; phone_number: string | null;
  alternate_phone: string | null; date_of_birth: string | null;
  gender: string | null; marital_status: string | null; address_line: string | null;
  ward: string | null; district: string | null; region: string; country: string;
  preferred_locale: Locale; membership_status: MemberStatus;
  membership_date: string | null; baptism_status: BaptismStatus;
  baptism_date: string | null; ministry_interests: string[];
  emergency_contact_name: string | null; emergency_contact_phone: string | null;
  notes?: string | null; created_at: string; updated_at: string;
}

export interface MemberInput {
  firstName: string; middleName?: string; lastName: string; preferredName?: string;
  email?: string; phoneNumber?: string; alternatePhone?: string; dateOfBirth?: string;
  gender?: "female" | "male" | "other" | "undisclosed";
  maritalStatus?: "single" | "married" | "widowed" | "divorced" | "undisclosed";
  addressLine?: string; ward?: string; district?: string; region?: string;
  preferredLocale?: Locale; membershipStatus?: MemberStatus; membershipDate?: string;
  baptismStatus?: BaptismStatus; baptismDate?: string; ministryInterests?: string[];
  emergencyContactName?: string; emergencyContactPhone?: string; notes?: string;
}

export function validateMemberInput(input: unknown): { value?: MemberInput; errors: string[] } {
  return validateMember(input, false) as { value?: MemberInput; errors: string[] };
}

export function validateMemberPatch(input: unknown): { value?: Partial<MemberInput>; errors: string[] } {
  return validateMember(input, true) as { value?: Partial<MemberInput>; errors: string[] };
}

function validateMember(input: unknown, partial: boolean): { value?: MemberInput | Partial<MemberInput>; errors: string[] } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { errors: ["A valid member object is required."] };
  const data = input as Record<string, unknown>;
  const allowedKeys = new Set(["firstName","middleName","lastName","preferredName","email","phoneNumber","alternatePhone","dateOfBirth","gender","maritalStatus","addressLine","ward","district","region","preferredLocale","membershipStatus","membershipDate","baptismStatus","baptismDate","ministryInterests","emergencyContactName","emergencyContactPhone","notes"]);
  const unknownKeys = Object.keys(data).filter((key) => !allowedKeys.has(key));
  if (unknownKeys.length) return { errors: ["Unsupported member fields: " + unknownKeys.join(", ") + "."] };
  if (partial && Object.keys(data).length === 0) return { errors: ["Provide at least one member field to update."] };
  if (partial) {
    for (const key of ["region", "preferredLocale", "membershipStatus", "baptismStatus"]) {
      if (Object.hasOwn(data, key) && (data[key] === null || data[key] === "")) {
        return { errors: [key + " cannot be empty."] };
      }
    }
  }
  const text = (key: string, max: number) => {
    const value = data[key];
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value !== "string" || value.trim().length > max) throw new Error(key + " must be text with at most " + max + " characters.");
    return value.trim();
  };
  try {
    const firstName = text("firstName", 80);
    const lastName = text("lastName", 80);
    if ((!partial || Object.hasOwn(data, "firstName")) && !firstName) return { errors: ["First name is required and cannot be blank."] };
    if ((!partial || Object.hasOwn(data, "lastName")) && !lastName) return { errors: ["Last name is required and cannot be blank."] };
    const email = text("email", 254)?.toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { errors: ["Enter a valid email address."] };
    const phoneNumber = text("phoneNumber", 32);
    const alternatePhone = text("alternatePhone", 32);
    const emergencyContactPhone = text("emergencyContactPhone", 32);
    const validPhone = (value: string | undefined) => !value || /^\+?[0-9 ()-]{7,32}$/.test(value);
    if (!validPhone(phoneNumber) || !validPhone(alternatePhone) || !validPhone(emergencyContactPhone)) {
      return { errors: ["Enter valid phone numbers for all provided contact fields."] };
    }
    const date = (key: string) => {
      const value = text(key, 10);
      if (value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(key + " must use YYYY-MM-DD.");
        const timestamp = Date.parse(value + "T00:00:00.000Z");
        if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
          throw new Error(key + " must be a real calendar date.");
        }
      }
      return value;
    };
    const allowed = <T extends string>(key: string, values: readonly T[]): T | undefined => {
      const value = text(key, 32);
      if (!value) return undefined;
      if (!values.includes(value as T)) throw new Error(key + " has an unsupported value.");
      return value as T;
    };
    const interests = data.ministryInterests;
    if (interests !== undefined && (!Array.isArray(interests) || interests.length > 20 || interests.some((v) => typeof v !== "string" || v.length > 60))) {
      throw new Error("Ministry interests must be a list of up to 20 short text values.");
    }
    const value: MemberInput = {
      firstName: firstName ?? "", lastName: lastName ?? "", middleName: text("middleName", 80), preferredName: text("preferredName", 80),
      email, phoneNumber, alternatePhone, dateOfBirth: date("dateOfBirth"),
      gender: allowed("gender", ["female", "male", "other", "undisclosed"]),
      maritalStatus: allowed("maritalStatus", ["single", "married", "widowed", "divorced", "undisclosed"]),
      addressLine: text("addressLine", 180), ward: text("ward", 80), district: text("district", 80),
      region: text("region", 80) ?? "Singida", preferredLocale: allowed("preferredLocale", ["sw", "en"]) ?? "sw",
      membershipStatus: allowed("membershipStatus", ["active", "inactive", "transferred", "deceased"]) ?? "active",
      membershipDate: date("membershipDate"), baptismStatus: allowed("baptismStatus", ["baptized", "not_baptized", "unknown"]) ?? "unknown",
      baptismDate: date("baptismDate"), ministryInterests: (interests as string[] | undefined)?.map((v) => v.trim()),
      emergencyContactName: text("emergencyContactName", 120), emergencyContactPhone,
      notes: text("notes", 2000),
    };
    if (!partial) return { value, errors: [] };
    const patch = Object.fromEntries(Object.keys(data).map((key) => [key, value[key as keyof MemberInput]])) as Partial<MemberInput>;
    return { value: patch, errors: [] };
  } catch (error) {
    return { errors: [error instanceof Error ? error.message : "Invalid member details."] };
  }
}
