"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminLanguage } from "../AdminLanguage";

export default function MediaDeleteButton({id}:{id:string}) {
 const {t}=useAdminLanguage();const router=useRouter();const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function remove(){
  if(!window.confirm(t("Unataka kufuta rasilimali hii kabisa? Hatua hii haiwezi kutenduliwa.","Permanently delete this resource? This cannot be undone.")))return;
  setBusy(true);setMessage("");
  try{
   const response=await fetch("/api/media/"+id,{method:"DELETE"});
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(result.error||t("Rasilimali haikufutwa.","Resource could not be deleted."));
   setMessage(result.fileCleanupPending?t("Rasilimali imeondolewa kwenye maktaba; usafishaji wa faili bado unasubiri.","Resource removed from the library; storage cleanup is still pending."):t("Rasilimali imefutwa.","Resource deleted."));
   router.refresh();
  }catch(error){setMessage(error instanceof Error?error.message:t("Hitilafu ya mtandao.","Network error."));}
  finally{setBusy(false);}
 }
 return <div className="mt-3"><button type="button" disabled={busy} onClick={()=>void remove()} className="border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50">{busy?t("Inafuta...","Deleting..."):t("Futa rasilimali","Delete resource")}</button>{message&&<p role="status" className="mt-2 text-xs text-[var(--fpct-admin-workspace-muted)]">{message}</p>}</div>;
}
