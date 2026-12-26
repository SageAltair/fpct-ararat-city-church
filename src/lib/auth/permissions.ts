import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

const churchStatements = {
  ...defaultStatements,
  dashboard: ["read"],
  members: ["read", "create", "update", "delete", "export", "read_own", "update_own"],
  visitors: ["read", "create", "update", "delete", "convert", "export"],
  attendance: ["read", "record", "update", "export", "read_own"],
  ministries: ["read", "create", "update", "delete", "manage_teams", "export", "read_own"],
  events: ["read", "create", "update", "delete", "manage_registrations", "register_own", "export"],
  sermons: ["read", "create", "update", "delete", "publish", "export"],
  media: ["read", "read_private", "upload", "update", "delete", "export"],
  prayer_requests: ["read", "create", "update", "assign", "delete", "read_own"],
  service_requests: ["read", "create", "review", "assign", "read_own", "cancel_own", "read_assigned", "review_assigned"],
  pastoral_care: ["read", "create", "update", "assign", "close"],
  discipleship: ["read", "create", "update", "manage_enrollments", "read_own"],
  giving: ["read", "record", "update", "refund", "export"],
  expenses: ["read", "create", "update", "approve", "pay", "export"],
  reports: ["read", "export", "manage_recipients"],
  finance_controls: ["read", "prepare", "close"],
  announcements: ["read", "create", "update", "publish", "archive"],
  email_campaigns: ["read", "create", "update", "queue", "retry_uncertain"],
  notifications: ["create", "read_own", "update_own"],
  settings: ["read", "update"],
  profile: ["read_own", "update_own"],
} as const;

export const accessControl = createAccessControl(churchStatements);
const fullChurchPermissions = {
  dashboard:["read"], members:["read","create","update","delete","export","read_own","update_own"],
  visitors:["read","create","update","delete","convert","export"], attendance:["read","record","update","export"],
  ministries:["read","create","update","delete","manage_teams","export"], events:["read","create","update","delete","manage_registrations","export"],
  sermons:["read","create","update","delete","publish","export"], media:["read","read_private","upload","update","delete","export"],
  prayer_requests:["read","create","update","assign","delete","read_own"], service_requests:["read","create","review","assign","read_own","cancel_own"], pastoral_care:["read","create","update","assign","close"],
  discipleship:["read","create","update","manage_enrollments"], giving:["read","record","update","refund","export"],
  expenses:["read","create","update","approve","pay","export"], reports:["read","export","manage_recipients"],finance_controls:["read","prepare","close"], announcements:["read","create","update","publish","archive"], email_campaigns:["read","create","update","queue","retry_uncertain"], notifications:["create","read_own","update_own"], settings:["read","update"], profile:["read_own","update_own"],
} as const;
export const churchRoles = {
 super_admin:accessControl.newRole({
  ...adminAc.statements,
  ...fullChurchPermissions,
  // The only Better Auth admin primitive used by FPCT is account creation for invitations.
  // Role changes, profile updates, suspension and session revocation use separate guarded church routes.
  // Generic impersonation, deletion, password-setting and account-edit endpoints stay disabled.
  user:["create"],
  session:[],
 }),
 church_admin:accessControl.newRole({
  user:["create"],dashboard:["read"],members:["read","create","update","export"],
  visitors:["read","create","update","convert","export"],attendance:["read","record","update","export"],ministries:["read","create","update","manage_teams","export"],
  events:["read","create","update","delete","manage_registrations","export"],sermons:["read","create","update","publish","export"],media:["read","read_private","upload","update","export"],
  prayer_requests:["read","create","update","assign"],service_requests:["read","review","assign"],
  discipleship:["read","create","update","manage_enrollments"],giving:["read","record","update","export"],expenses:["read","create","update","export"],
  reports:["read","export","manage_recipients"],finance_controls:["read","prepare","close"],announcements:["read","create","update","publish","archive"],email_campaigns:["read","create","update","queue"],notifications:["create","read_own","update_own"],settings:["read","update"],profile:["read_own","update_own"],
 }),
 pastor:accessControl.newRole({
  dashboard:["read"],members:["read","update"],visitors:["read","create","update","convert"],attendance:["read","record"],ministries:["read"],
  events:["read","create","update","export"],sermons:["read","create","update","publish","export"],media:["read"],
  prayer_requests:["read","create","update","assign"],service_requests:["read","review","assign"],pastoral_care:["read","create","update","assign","close"],
  discipleship:["read","create","update","manage_enrollments"],reports:["read"],announcements:["read","create","update","publish"],notifications:["create","read_own","update_own"],profile:["read_own","update_own"],
 }),
 secretary:accessControl.newRole({
  dashboard:["read"],members:["read","create","update","export"],visitors:["read","create","update","convert","export"],attendance:["read","record","update","export"],
  ministries:["read"],events:["read","create","update","manage_registrations","export"],sermons:["read"],media:["read"],prayer_requests:["create","read_own"],
  service_requests:["read","review","assign"],reports:["read","export"],announcements:["read","create","update","publish"],notifications:["create","read_own","update_own"],profile:["read_own","update_own"],
 }),
 ministry_leader:accessControl.newRole({
  dashboard:["read"],ministries:["read","update","manage_teams"],
  // Ministry activity and attendance routes enforce the assigned-ministry scope.
  // Church-wide events and generic attendance endpoints have no ministry key,
  // so leaders receive read-only access until those records can be scoped.
  events:["read"],sermons:["read"],media:["read"],prayer_requests:["create","read_own"],
  service_requests:["read_assigned","review_assigned"],reports:["read"],announcements:["read","create"],notifications:["create","read_own","update_own"],profile:["read_own","update_own"],
 }),
 finance_officer:accessControl.newRole({
  dashboard:["read"],announcements:["read"],notifications:["read_own","update_own"],giving:["read","record","update","export"],expenses:["read","create","update","approve","pay","export"],
  reports:["read","export"],finance_controls:["read","prepare","close"],profile:["read_own","update_own"],
 }),
 media_editor:accessControl.newRole({
  dashboard:["read"],announcements:["read","create","update","publish"],notifications:["create","read_own","update_own"],events:["read"],sermons:["read","create","update","publish","export"],media:["read","read_private","upload","update","delete","export"],profile:["read_own","update_own"],
 }),
 member:accessControl.newRole({
  members:["read_own","update_own"],attendance:["read_own"],ministries:["read_own"],announcements:["read"],notifications:["read_own","update_own"],events:["read","register_own"],sermons:["read"],media:["read"],profile:["read_own","update_own"],
  prayer_requests:["create","read_own"],service_requests:["create","read_own","cancel_own"],discipleship:["read_own"],
 }),
};
export type ChurchRole=keyof typeof churchRoles;
export type ChurchPermission=keyof typeof churchStatements;
export {churchStatements};
