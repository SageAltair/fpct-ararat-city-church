export function isValidMinistryDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

export function validateMinistryActivityPayload(body: Record<string, unknown>) {
  return (
    typeof body.title === "string" &&
    body.title.trim().length >= 2 &&
    body.title.trim().length <= 160 &&
    typeof body.activityType === "string" &&
    ["meeting", "service", "outreach", "training", "rehearsal", "other"].includes(body.activityType) &&
    typeof body.activityDate === "string" &&
    isValidMinistryDate(body.activityDate) &&
    typeof body.status === "string" &&
    ["planned", "completed", "cancelled"].includes(body.status) &&
    Number.isInteger(Number(body.attendanceCount ?? 0)) &&
    Number(body.attendanceCount ?? 0) >= 0 &&
    Number(body.attendanceCount ?? 0) <= 100000 &&
    (body.location === undefined || body.location === null || typeof body.location === "string" && body.location.length <= 250) &&
    (body.description === undefined || body.description === null || typeof body.description === "string" && body.description.length <= 10000) &&
    (body.outcome === undefined || body.outcome === null || typeof body.outcome === "string" && body.outcome.length <= 2000)
  );
}
