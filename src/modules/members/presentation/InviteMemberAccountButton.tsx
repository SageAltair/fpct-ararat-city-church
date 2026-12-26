"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {useAdminLanguage} from "@/app/admin/AdminLanguage";
export function InviteMemberAccountButton({memberId,linked=false}:{memberId:string;linked?:boolean}){
 const {t}=useAdminLanguage();
 const router=useRouter();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function invite(){
  if(!window.confirm(linked?t("Tuma tena kiungo cha kuweka nenosiri kwenye barua pepe ya akaunti hii?","Resend a password setup link to this linked account's email address?"):t("Tengeneza akaunti ya mshirika na utume maelekezo ya kuweka nenosiri kwenye anuani iliyo kwenye rekodi hii?","Create a member portal account and send password setup instructions to the address on this member record?")))return;
  setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/members/"+memberId+"/invite",{method:"POST"});
   const data=await r.json();
   if(!r.ok)throw new Error(data.error||t("Mwaliko haukufanikiwa.","Invitation failed."));
   setMessage(data.message?t(data.message):t("Kiungo cha kuweka nenosiri kimetumwa.","Password setup link sent."));
   router.refresh();
  }catch(e){setMessage(e instanceof Error?t(e.message):t("Mwaliko haukufanikiwa.","Invitation failed."))}
  finally{setBusy(false)}
 }
 return <div className="mt-4 border-t border-[var(--fpct-member-access-divider)] pt-4">
  <p className="text-xs font-semibold text-[var(--fpct-member-access-heading)]">{linked?t("Tuma tena kiungo cha kuweka nenosiri","Resend password setup link"):t("Tengeneza ufikiaji wa akaunti ya mshirika","Create member portal access")}</p>
  <p className="mt-1 text-xs leading-5 text-[var(--fpct-member-access-muted)]">{linked?t("Tumia ikiwa mshirika hakupokea barua pepe au kiungo cha awali kimeisha muda. Kiungo kipya kinaweza kubatilisha cha awali.","Use this if the member did not receive the email or the previous link expired. A new link may invalidate the previous one."):t("Kwa washirika ambao bado hawana akaunti ya kuingia. Ofisi imethibitisha anuani iliyorekodiwa. Mshirika ataweka nenosiri lake kupitia kiungo salama.","For members without an existing sign-in account. A secure link is sent to the recorded address. The member confirms the email and sets their own password.")}</p>
  <button type="button" onClick={invite} disabled={busy} className="mt-3 border border-[var(--fpct-member-access-action-border)] px-4 py-2.5 text-xs font-semibold text-[var(--fpct-member-access-action-text)] hover:bg-[var(--fpct-member-access-action-hover)] disabled:opacity-50">{busy?t("Inaandaa mwaliko...","Preparing invitation…"):linked?t("Tuma kiungo kipya","Send new link"):t("Mwalike mshirika kwenye akaunti","Invite member to portal")}</button>
  {message&&<p role="status" className="mt-3 text-xs text-[var(--fpct-member-access-feedback)]">{message}</p>}
 </div>
}
