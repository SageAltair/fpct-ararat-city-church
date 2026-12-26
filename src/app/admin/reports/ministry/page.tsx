import Link from "next/link";
import { requirePermission } from "@/lib/auth/guards";
import MinistryReportsWorkspace from "./MinistryReportsWorkspace";
import AdminText from "@/app/admin/AdminText";
export default async function MinistryReportsPage(){
 const session=await requirePermission("reports",["read"]);
 return <main className="wm-dashboard-page">
  <div className="wm-page-heading"><div><p className="wm-eyebrow"><AdminText sw="UWASILISHAJI NA UHAKIKI" en="SUBMISSION & REVIEW"/></p><h1><AdminText sw="Ripoti za huduma" en="Ministry reports"/></h1><p className="wm-page-subtitle"><AdminText sw="Ripoti za kila mwezi, malengo yanayopimika na mrejesho wa kichungaji." en="Monthly ministry updates, measurable goals and pastoral feedback."/></p></div><Link className="wm-report-export" href="/admin/reports"><AdminText sw="Ripoti za kanisa" en="Church analytics"/></Link></div>
  <MinistryReportsWorkspace userRole={session.user.role??"member"}/>
 </main>;
}
