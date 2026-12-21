"use client";
import {useState} from "react";
type Props={event:{id:string;title:string;description:string|null;event_type:string;location:string|null;starts_at:string;registration_required:boolean;capacity?:number|null}};
export default function PublicEventCard({event}:Props){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[full,setFull]=useState(false);
 async function send(f:FormData,action:"register"|"waitlist"){
  setBusy(true);setMessage("");
  try{const url="/api/public/events/"+event.id+(action==="waitlist"?"/waitlist":"/registrations");
   const r=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:f.get("name"),phone:f.get("phone"),email:f.get("email")})});
   const j=await r.json();
   if(r.ok){setMessage(action==="waitlist"?"You are on the waitlist. If a place opens, we will send a 24-hour confirmation offer.":"Registration received. We look forward to seeing you.");setOpen(false);}
   else if(j.error==="EVENT_FULL"||String(j.error||"").includes("reached capacity")){setFull(true);setMessage("This event is full. You can join the waitlist.");}
   else setMessage(j.error||"Request failed.");
  }catch{setMessage("Connection error. Please try again.");}finally{setBusy(false);}
 }
 async function register(f:FormData){await send(f,"register");}
 async function waitlist(f:FormData){await send(f,"waitlist");}
 return <article className="border border-[#e1e3dc] bg-white p-6"><p className="text-[10px] uppercase tracking-[.18em] text-[#a18450]">{event.event_type} · {new Date(event.starts_at).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"})}</p><h3 className="mt-3 font-serif text-2xl text-[#263b30]">{event.title}</h3><p className="mt-2 text-sm text-[#6c766e]">{new Date(event.starts_at).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})} · {event.location||"Location to be announced"}</p>{event.description&&<p className="mt-3 whitespace-pre-line text-sm leading-6 text-[#6c766e]">{event.description}</p>}{event.registration_required&&<><button type="button" onClick={()=>setOpen(!open)} className="mt-5 border border-[#263b30] px-4 py-2 text-xs font-semibold text-[#263b30]">{open?"Close registration":full?"Join the waitlist":"Register for this event"}</button>{open&&<form action={full?waitlist:register} className="mt-4 grid gap-2"><input required name="name" placeholder="Your full name" className="border border-[#e1e3dc] p-2 text-sm"/><input name="phone" placeholder="Phone number" className="border border-[#e1e3dc] p-2 text-sm"/><input name="email" type="email" required={full} placeholder={full?"Email address (required for waitlist)":"Email address"} className="border border-[#e1e3dc] p-2 text-sm"/><p className="text-xs text-[#899188]">A valid email address is required for waitlist offers. A phone number is optional.</p><button disabled={busy} className="bg-[#263b30] px-4 py-2 text-xs text-white">{busy?"Submitting…":full?"Join waitlist":"Confirm registration"}</button></form>}</>}{message&&<p role="status" className="mt-3 text-xs text-[#41634a]">{message}</p>}</article>;
}
