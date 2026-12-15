import { NextResponse } from "next/server";
import { getCurrentSession,hasPermission } from "@/lib/auth/guards";
import { listAnnouncements } from "@/modules/communication/infrastructure/repository";
export const runtime="nodejs";
export async function GET(){
 const session=await getCurrentSession();
 if(!session)return NextResponse.json({error:"Authentication required"},{status:401});
 if(!(await hasPermission(session.user.id,"announcements",["read"])))return NextResponse.json({error:"Forbidden"},{status:403});
 return NextResponse.json({announcements:await listAnnouncements(false)},{headers:{"Cache-Control":"private, no-store"}});
}
