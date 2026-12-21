"use client";
import {useSearchParams} from "next/navigation";
import {useState} from "react";
export default function WaitlistConfirmation(){
 const params=useSearchParams();const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function confirm(){const event=params.get("event"),token=params.get("token");if(!event||!token){setMessage("This confirmation link is incomplete.");return;}setBusy(true);try{const r=await fetch("/api/public/events/"+event+"/waitlist",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"confirm",token})});const j=await r.json();setMessage(r.ok?"Your place is confirmed. We look forward to seeing you.":j.error||"This offer could not be confirmed.");}catch{setMessage("Connection error. Please try again.");}finally{setBusy(false);}}
 return <div className="mt-7"><button onClick={confirm} disabled={busy} className="bg-[#173d30] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy?"Confirming…":"Confirm my place"}</button>{message&&<p role="status" className="mt-4 text-sm">{message}</p>}</div>;
}
