import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

const churchStatements = {
  ...defaultStatements,
  dashboard: ["read"],
  members: ["read", "create", "update", "delete", "export", "read_own", "update_own"],
  visitors: ["read", "create", "update", "delete", "convert"],
  attendance: ["read", "record", "update", "export"],
  ministries: ["read", "create", "update", "delete", "manage_teams"],
  events: ["read", "create", "update", "delete", "manage_registrations"],
  sermons: ["read", "create", "update", "delete", "publish"],
  media: ["read", "upload", "update", "delete"],
  prayer_requests: ["read", "create", "update", "assign", "delete", "read_own"],
  service_requests: ["read", "create", "review", "assign", "read_own", "cancel_own", "read_assigned", "review_assigned"],
  pastoral_care: ["read", "create", "update", "assign", "close"],
  discipleship: ["read", "create", "update", "manage_enrollments"],
  giving: ["read", "record", "update", "refund", "export"],
  expenses: ["read", "create", "update", "approve", "export"],
  reports: ["read", "export", "manage_recipients"],
  announcements: ["read", "create", "update", "publish", "archive"],
  email_campaigns: ["read", "create", "update", "queue"],
  notifications: ["create", "read_own", "update_own"],
  settings: ["read", "update"],
  profile: ["read_own", "update_own"],
} as const;

export const accessControl = createAccessControl(churchStatements);
const fullChurchPermissions = {
  dashboard:["read"], members:["read","create","update","delete","export","read_own","update_own"],
  visitors:["read","create","update","delete","convert"], attendance:["read","record","update","export"],
  ministries:["read","create","update","delete","manage_teams"], events:["read","create","update","delete","manage_registrations"],
  sermons:["read","create","update","delete","publish"], media:["read","upload","update","delete"],
  prayer_requests:["read","create","update","assign","delete","read_own"], service_requests:["read","create","review","assign","read_own","cancel_own"], pastoral_care:["read","create","update","assign","close"],
  discipleship:["read","create","update","manage_enrollments"], giving:["read","record","update","refund","export"],
  expenses:["read","create","update","approve","export"], reports:["read","export","manage_recipients"], announcements:["read","create","update","publish","archive"], email_campaigns:["read","create","update","queue"], notifications:["create","read_own","update_own"], settings:["read","update"], profile:["read_own","update_own"],
} as const;
export const churchRoles = {
 super_admin:accessControl.newRole({...adminAc.statements,...fullChurchPermissions}),
 church_admin:accessControl.newRole({
  user:["list","get","create","update"],session:["list","revoke"],dashboard:["read"],members:["read","create","update","export"],
  visitors:["read","create","update","convert"],attendance:["read","record","update","export"],ministries:["read","create","update","manage_teams"],
  events:["read","create","update","delete","manage_registrations"],sermons:["read","create","update","publish"],media:["read","upload","update"],
  prayer_requests:["read","create","update","assign"],service_requests:["read","review","assign"],pastoral_care:["read","create","update","assign","close"],
  discipleship:["read","create","update","manage_enrollments"],giving:["read","record","update","export"],expenses:["read","create","update","export"],
  reports:["read","export","manage_recipients"],announcements:["read","create","update","publish","archive"],email_campaigns:["read","create","update","queue"],notifications:["create","read_own","update_own"],settings:["read","update"],profile:["read_own","update_own"],
 }),
 pastor:accessControl.newRole({
  dashboard:["read"],members:["read","update"],visitors:["read","create","update","convert"],attendance:["read","record"],ministries:["read"],
  events:["read","create","update"],sermons:["read","create","update","publish"],media:["read"],
  prayer_requests:["read","create","update","assign"],service_requests:["read","review","assign"],pastoral_care:["read","create","update","assign","close"],
  discipleship:["read","create","update","manage_enrollments"],reports:["read"],announcements:["read","create","update","publish"],notifications:["create","read_own","update_own"],profile:["read_own","update_own"],
 }),
 secretary:accessControl.newRole({
  dashboard:["read"],members:["read","create","update","export"],visitors:["read","create","update","convert"],attendance:["read","record","update","export"],
  ministries:["read"],events:["read","create","update","manage_registrations"],sermons:["read"],media:["read"],prayer_requests:["create"],
  service_requests:["read","review","assign"],reports:["read"],announcements:["read","create","update","publish"],notifications:["create","read_own","update_own"],profile:["read_own","update_own"],
 }),
 ministry_leader:accessControl.newRole({
  dashboard:["read"],members:["read"],attendance:["read","record","update"],ministries:["read","update","manage_teams"],
  events:["read","create","update","manage_registrations"],sermons:["read"],media:["read"],prayer_requests:["create"],
  service_requests:["read_assigned","review_assigned"],reports:["read"],announcements:["read","create"],notifications:["create","read_own","update_own"],profile:["read_own","update_own"],
 }),
 finance_officer:accessControl.newRole({
  dashboard:["read"],announcements:["read"],notifications:["read_own","update_own"],giving:["read","record","update","export"],expenses:["read","create","update","approve","export"],
  reports:["read","export"],profile:["read_own","update_own"],
 }),
 media_editor:accessControl.newRole({
  dashboard:["read"],announcements:["read","create","update","publish"],notifications:["create","read_own","update_own"],events:["read"],sermons:["read","create","update","publish"],media:["read","upload","update","delete"],profile:["read_own","update_own"],
 }),
 member:accessControl.newRole({
  members:["read_own","update_own"],announcements:["read"],notifications:["read_own","update_own"],events:["read"],sermons:["read"],media:["read"],profile:["read_own","update_own"],
  prayer_requests:["create","read_own"],service_requests:["create","read_own","cancel_own"],
 }),
};
export type ChurchRole=keyof typeof churchRoles;
export type ChurchPermission=keyof typeof churchStatements;
export {churchStatements};
