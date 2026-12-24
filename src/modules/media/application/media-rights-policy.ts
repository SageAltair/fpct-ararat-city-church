export const MEDIA_RIGHTS_BASES = ["church_authored", "public_domain", "written_permission"] as const;

export type MediaRightsBasis = (typeof MEDIA_RIGHTS_BASES)[number];

export type MediaRightsAttestation = {
  basis: MediaRightsBasis;
  rightsHolder: string;
  evidenceReference: string;
  permissionDate: string | null;
  distributionScope: string;
  confirmed: true;
};

export function parseMediaRightsAttestation(value: unknown): MediaRightsAttestation | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const basis = input.basis;
  const rightsHolder = typeof input.rightsHolder === "string" ? input.rightsHolder.trim() : "";
  const evidenceReference = typeof input.evidenceReference === "string" ? input.evidenceReference.trim() : "";
  const permissionDate = typeof input.permissionDate === "string" ? input.permissionDate.trim() : "";
  const distributionScope = typeof input.distributionScope === "string" ? input.distributionScope.trim() : "";
  const confirmed = input.confirmed === true || input.confirmed === "on" || input.confirmed === "true";

  if (!MEDIA_RIGHTS_BASES.includes(basis as MediaRightsBasis)) return null;
  if (rightsHolder.length < 2 || rightsHolder.length > 180) return null;
  if (evidenceReference.length < 3 || evidenceReference.length > 500) return null;
  if (distributionScope.length < 10 || distributionScope.length > 500) return null;
  if (!/public|online|internet|website|digital/i.test(distributionScope)) return null;
  if (!confirmed) return null;

  if (basis === "written_permission") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(permissionDate)) return null;
    const parsed = new Date(permissionDate + "T00:00:00.000Z");
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== permissionDate) return null;
    if (parsed.getTime() > Date.now()) return null;
  }

  return {
    basis: basis as MediaRightsBasis,
    rightsHolder,
    evidenceReference,
    permissionDate: basis === "written_permission" ? permissionDate : null,
    distributionScope,
    confirmed: true,
  };
}

export function parseMediaRightsAttestationFromForm(form: FormData): MediaRightsAttestation | null {
  return parseMediaRightsAttestation({
    basis: form.get("rightsBasis"),
    rightsHolder: form.get("rightsHolder"),
    evidenceReference: form.get("rightsEvidenceReference"),
    permissionDate: form.get("rightsPermissionDate"),
    distributionScope: form.get("rightsDistributionScope"),
    confirmed: form.get("rightsConfirmed"),
  });
}
