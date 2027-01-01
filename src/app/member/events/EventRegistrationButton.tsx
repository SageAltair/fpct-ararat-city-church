"use client";
import {useState} from "react";
export default function EventRegistrationButton({eventId,english,registered,full,waitlistStatus}:{eventId:string;english:boolean;registered:boolean;full:boolean;waitlistStatus:string|null}){
 const [done,setDone]=useState(registered||waitlistStatus==="confirmed"),[queued,setQueued]=useState(waitlistStatus==="waiting"),[offered,setOffered]=useState(waitlistStatus==="offered"),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[messageError,setMessageError]=useState(false);
 async function act(action:string){
  if(busy||done||queued)return;setBusy(true);setMessage("");setMessageError(false);
  try{const r=await fetch("/api/member/events/"+eventId+"/registrations",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action})});const j=await r.json();
   if(r.ok){if(action==="join_waitlist"){setQueued(true);setMessage(english?"You are on the waitlist. We will notify you if a place opens.":"Umejiunga na orodha ya kusubiri. Tutakujulisha nafasi ikipatikana.");}else{setDone(true);setOffered(false);setMessage(english?"Your place is confirmed.":"Nafasi yako imethibitishwa.");}}
   else if(j.error==="ALREADY_REGISTERED"){setDone(true);setMessage(english?"You are already registered.":"Tayari umejisajili.");}
   else if(j.error==="OFFER_INVALID_OR_EXPIRED"){setOffered(false);setMessageError(true);setMessage(english?"This offer has expired.":"Muda wa ofa hii umeisha.");}
   else {setMessageError(true);setMessage(j.error==="ALREADY_ON_WAITLIST_OR_REGISTERED"?(english?"You are already on the waitlist.":"Tayari upo kwenye orodha ya kusubiri."):j.error==="EVENT_HAS_SPACE"?(english?"A place is available. Refresh and register normally.":"Nafasi imepatikana. Onyesha upya kisha jisajili."):(english?"Could not complete the request. Try again.":"Ombi halijakamilika. Jaribu tena."));}}
  catch{setMessageError(true);setMessage(english?"Connection error. Try again.":"Hitilafu ya muunganisho. Jaribu tena.");}finally{setBusy(false);}
 }
 return <div className="mt-4">
  {done?<p className="text-xs font-semibold text-[#41634a]">{english?"Registered":"Umesajiliwa"}</p>:queued?<p className="text-xs font-semibold text-[#8a7044]">{english?"On the waitlist":"Upo kwenye orodha ya kusubiri"}</p>:offered?<button type="button" onClick={()=>act("confirm_waitlist")} disabled={busy} className="rounded-full bg-[#173d30] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{busy?(english?"Confirming…":"Inathibitisha…"):(english?"Confirm your available place":"Thibitisha nafasi iliyopatikana")}</button>:full?<button type="button" onClick={()=>act("join_waitlist")} disabled={busy} className="rounded-full border border-[#173d30] px-5 py-2.5 text-xs font-semibold text-[#173d30] disabled:opacity-50">{busy?(english?"Joining…":"Inaunganishwa…"):(english?"Join the waitlist":"Jiunge na orodha ya kusubiri")}</button>:<button type="button" onClick={()=>act("register")} disabled={busy} className="rounded-full bg-[#173d30] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{busy?(english?"Registering…":"Inasajili…"):(english?"Register for this event":"Jisajili kwenye tukio")}</button>}
  {message&&<p role={messageError?"alert":"status"} aria-live={messageError?"assertive":"polite"} className="mt-2 text-xs text-[#6c766e]">{message}</p>}
 </div>;
}
