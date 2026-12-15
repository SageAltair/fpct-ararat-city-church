"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminLanguage } from "../AdminLanguage";
import AdminText from "../AdminText";

type Settings=Record<string,string>;
const groups=[
 {titleEn:"Church identity",titleSw:"Utambulisho wa kanisa",fields:[["church_name","Church name","Jina la kanisa"],["abbreviation","Abbreviation","Ufupisho"],["location","Location","Mahali"],["default_locale","Default language","Lugha ya msingi"]]},
 {titleEn:"Contact information",titleSw:"Mawasiliano",fields:[["primary_contact_name","Primary contact name","Jina la mawasiliano ya kwanza"],["primary_contact_phone","Primary contact phone","Simu ya mawasiliano ya kwanza"],["secondary_contact_name","Secondary contact name","Jina la mawasiliano ya pili"],["secondary_contact_phone","Secondary contact phone","Simu ya mawasiliano ya pili"],["contact_email","Contact email","Barua pepe"],["website_url","Website URL (HTTPS)","Anwani ya tovuti (HTTPS)"]]},
 {titleEn:"Church direction",titleSw:"Mwelekeo wa kanisa",fields:[["motto_en","Motto (English)","Kauli mbiu (Kiingereza)"],["motto_sw","Motto (Swahili)","Kauli mbiu (Kiswahili)"],["vision_en","Vision (English)","Maono (Kiingereza)"],["vision_sw","Vision (Swahili)","Maono (Kiswahili)"],["mission_en","Mission (English)","Dhamira (Kiingereza)"],["mission_sw","Mission (Swahili)","Dhamira (Kiswahili)"],["identity_en","Identity statement (English)","Utambulisho (Kiingereza)"],["identity_sw","Identity statement (Swahili)","Utambulisho (Kiswahili)"]]}
] as const;
export default function ChurchSettingsForm({initial,canUpdate}:{initial:Settings;canUpdate:boolean}){
 const {t}=useAdminLanguage();const router=useRouter();const [values,setValues]=useState(initial);const [busy,setBusy]=useState(false);const [notice,setNotice]=useState("");
 function change(key:string,value:string){setValues(current=>({...current,[key]:value}));}
 async function submit(event:React.FormEvent){event.preventDefault();if(!canUpdate)return;setBusy(true);setNotice("");
  try{const response=await fetch("/api/church-settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(values)});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||t("Mipangilio haijahifadhiwa.","Settings could not be saved."));setValues(result.settings);setNotice(t("Mipangilio imehifadhiwa.","Church settings saved."));router.refresh();}
  catch(error){setNotice(error instanceof Error?error.message:t("Hitilafu ya mtandao.","Network error."));}finally{setBusy(false);}
 }
 return <form onSubmit={submit} className="mt-8 space-y-8">
  {groups.map(group=><section key={group.titleEn} className="border border-[#e1e3dc] bg-white p-5 sm:p-7"><h2 className="font-serif text-2xl"><AdminText sw={group.titleSw} en={group.titleEn}/></h2><div className="mt-5 grid gap-4 md:grid-cols-2">{group.fields.map(([key,en,sw])=><label key={key} className="block"><span className="mb-2 block text-xs font-semibold text-[#647067]"><AdminText sw={sw} en={en}/></span>{key==="default_locale"?<select disabled={!canUpdate} value={values[key]??"sw"} onChange={e=>change(key,e.target.value)} className="w-full border border-[#dfe2d9] bg-white p-3 text-sm"><option value="sw">Kiswahili</option><option value="en">English</option></select>:key.startsWith("vision_")||key.startsWith("mission_")||key.startsWith("identity_")?<textarea disabled={!canUpdate} rows={4} value={values[key]??""} onChange={e=>change(key,e.target.value)} className="w-full border border-[#dfe2d9] bg-white p-3 text-sm"/>:<input disabled={!canUpdate} value={values[key]??""} onChange={e=>change(key,e.target.value)} className="w-full border border-[#dfe2d9] bg-white p-3 text-sm"/>}</label>)}</div></section>)}
  {notice&&<p role="status" className="border border-[#dfe2d9] bg-white p-3 text-sm">{notice}</p>}
  <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-[#7b847c]"><AdminText sw="Mabadiliko yanarekodiwa kwenye kumbukumbu ya ukaguzi." en="Changes are recorded in the audit log."/></p>{canUpdate&&<button disabled={busy} className="bg-[#263b30] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy?t("Inahifadhi...","Saving..."):t("Hifadhi mipangilio","Save settings")}</button>}</div>
 </form>;
}