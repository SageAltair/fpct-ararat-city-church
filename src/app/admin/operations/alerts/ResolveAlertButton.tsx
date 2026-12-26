"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import AdminText from "../../AdminText";
export default function ResolveAlertButton({id}:{id:string}){
 const router=useRouter();const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function resolve(){
  if(!window.confirm("Resolve this incident? A later failure will reopen it."))return;
  setBusy(true);setError("");
  try{const response=await fetch("/api/admin/operational-alerts/"+encodeURIComponent(id)+"/resolve",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});const payload=await response.json().catch(()=>({})) as {error?:string};if(!response.ok)throw new Error(payload.error||"The incident could not be resolved.");router.refresh();}
  catch(cause){setError(cause instanceof Error?cause.message:"The incident could not be resolved.");}
  finally{setBusy(false);}
 }
 return <div className="flex flex-wrap items-center gap-3">{error&&<p role="alert" className="text-xs text-red-700">{error}</p>}<button type="button" disabled={busy} onClick={resolve} className="border border-[var(--fpct-public-border)] px-3 py-2 text-xs font-semibold text-[var(--fpct-admin-workspace-copy)] disabled:opacity-50">{busy?<AdminText sw="Inatatua..." en="Resolving..."/>:<AdminText sw="Tatua tukio" en="Resolve incident"/>}</button></div>;
}
