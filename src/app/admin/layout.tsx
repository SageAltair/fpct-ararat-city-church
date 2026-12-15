import { redirect } from "next/navigation";
import { getCurrentSession, hasPermission } from "@/lib/auth/guards";
import type { ChurchPermission } from "@/lib/auth/permissions";
import AdminShell from "./AdminShell";

const navigation:{label:string;items:{label:string;href:string;anyOf:{resource:ChurchPermission;action:string}[]}[]}[]=[
 {label:"People",items:[
  {label:"Members",href:"/admin/members",anyOf:[{resource:"members",action:"read"}]},
  {label:"Visitors",href:"/admin/visitors",anyOf:[{resource:"visitors",action:"read"}]},
 ]},
 {label:"Ministry",items:[
  {label:"Ministries",href:"/admin/ministries",anyOf:[{resource:"ministries",action:"read"}]},
  {label:"Attendance",href:"/admin/attendance",anyOf:[{resource:"attendance",action:"read"}]},
  {label:"Pastoral care",href:"/admin/care",anyOf:[{resource:"prayer_requests",action:"read"},{resource:"pastoral_care",action:"read"},{resource:"discipleship",action:"read"}]},
  {label:"Member requests",href:"/admin/requests",anyOf:[{resource:"service_requests",action:"read"},{resource:"service_requests",action:"read_assigned"}]},
 ]},
 {label:"Church life",items:[
  {label:"Publishing studio",href:"/admin/content",anyOf:[{resource:"events",action:"read"},{resource:"sermons",action:"read"},{resource:"media",action:"read"}]},
  {label:"Communication",href:"/admin/communication",anyOf:[{resource:"announcements",action:"read"},{resource:"email_campaigns",action:"read"}]},
 ]},
 {label:"Operations",items:[
  {label:"Finance",href:"/admin/finance",anyOf:[{resource:"giving",action:"read"},{resource:"giving",action:"record"},{resource:"expenses",action:"read"},{resource:"expenses",action:"create"}]},
  {label:"Reports & analytics",href:"/admin/reports",anyOf:[{resource:"reports",action:"read"}]},
  {label:"Church settings",href:"/admin/settings",anyOf:[{resource:"settings",action:"read"}]},
 ]},
];

export default async function AdminLayout({children}:{children:React.ReactNode}){
 const session=await getCurrentSession();if(!session)redirect("/login");
 const groups=await Promise.all(navigation.map(async group=>({label:group.label,items:(await Promise.all(group.items.map(async item=>{const allowed=await Promise.all(item.anyOf.map(permission=>hasPermission(session.user.id,permission.resource,[permission.action])));return allowed.some(Boolean)?{label:item.label,href:item.href}:null;}))).filter((item):item is {label:string;href:string}=>item!==null)})));
 return <AdminShell userName={session.user.name??"Church user"} role={session.user.role??"member"} groups={groups}>{children}</AdminShell>;
}
