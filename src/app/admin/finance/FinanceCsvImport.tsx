"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminLanguage } from "../AdminLanguage";
import { parseCsv } from "@/lib/csv-parser";

type Kind="giving"|"expenses";
type Preview={validRows:number;invalidRows:number;errors:{row:number;message:string}[];committed?:boolean;error?:string};
const maps:Record<Kind,Record<string,string>>={
 giving:{fundcode:"fundCode",fund_code:"fundCode",donorname:"donorName",donor_name:"donorName",amount:"amount",paymentmethod:"paymentMethod",payment_method:"paymentMethod",receivedon:"receivedOn",received_on:"receivedOn",externalreference:"reference",external_reference:"reference",reference:"reference",notes:"notes"},
 expenses:{categorycode:"categoryCode",category_code:"categoryCode",title:"title",vendorname:"vendorName",vendor_name:"vendorName",amount:"amount",incurredon:"incurredOn",incurred_on:"incurredOn",paymentmethod:"paymentMethod",payment_method:"paymentMethod",externalreference:"reference",external_reference:"reference",reference:"reference",description:"description"}
};

export default function FinanceCsvImport({kind}:{kind:Kind}){
 const {language,t}=useAdminLanguage(),router=useRouter(),sw=language==="sw";
 const [rows,setRows]=useState<Record<string,unknown>[]>([]);
 const [fileName,setFileName]=useState("");
 const [preview,setPreview]=useState<Preview|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const isGiving=kind==="giving",api="/api/finance/import/"+kind,template="/templates/"+kind+"-import-template.csv";
 async function choose(file?:File){
  setError("");setPreview(null);setRows([]);if(!file)return;
  if(file.size>2*1024*1024){setError(t("Faili lisizidi MB 2.","File must be 2 MB or smaller."));return}
  try{
   const parsed=parseCsv((await file.text()).replace(/^\uFEFF/,""));
   if(parsed.length<2)throw new Error(t("CSV inahitaji vichwa vya safu na angalau rekodi moja.","CSV needs headers and at least one row."));
   if(parsed.length-1>500)throw new Error(t("Ingiza rekodi zisizozidi 500 kwa mara moja.","Import up to 500 rows at a time."));
   const keys=parsed[0].map(h=>maps[kind][h.trim().toLowerCase().replace(/[ -]/g,"")]);
   if(parsed[0].some(h=>!h.trim()))throw new Error(t("Kichwa cha safu hakiwezi kuwa tupu.","CSV headers cannot be blank."));
   if(keys.some(key=>!key))throw new Error(t("Kuna safu isiyotumika kwenye kiolezo hiki.","CSV contains an unsupported column."));const knownKeys=keys.filter(Boolean);
   if(new Set(knownKeys).size!==knownKeys.length)throw new Error(t("Kuna vichwa vya safu vinavyojirudia.","CSV contains duplicate column headers."));
   const malformed=parsed.slice(1).findIndex(line=>line.length!==parsed[0].length);
   if(malformed!==-1)throw new Error(t("Safu "+(malformed+2)+" ina idadi tofauti ya sehemu kuliko kichwa.","CSV row "+(malformed+2)+" has a different number of columns than the header."));
   const required=isGiving?["fundCode","amount","paymentMethod","receivedOn","reference"]:["categoryCode","title","amount","incurredOn","reference"];
   if(required.some(x=>!keys.includes(x)))throw new Error(t("Safu zinazohitajika hazipo. Pakua kiolezo na usibadilishe vichwa vya safu.","Required CSV columns are missing. Download the template and keep its header names."));
   const mapped=parsed.slice(1).map(line=>{const item:Record<string,unknown>={};keys.forEach((key,i)=>{if(!key)return;const value=(line[i]??"").trim();if(value)item[key]=value});return item});
   setRows(mapped);setFileName(file.name);
  }catch(e){setError(e instanceof Error?e.message:t("Imeshindikana kusoma CSV.","Could not read CSV."))}
 }
 async function run(commit:boolean){
  setBusy(true);setError("");
  try{
   const r=await fetch(api,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({rows,commit})});
   const data=await r.json() as Preview;
   if(r.status===409&&!Array.isArray(data.errors))throw new Error(data.error||t("Data changed during import. Validate the file again.","Data changed during import. Validate the file again."));
   if(!r.ok&&r.status!==422&&r.status!==409)throw new Error(data.error||t("Uingizaji umeshindikana.","Import failed."));
   if(data.error)setError(data.error);
   setPreview(data);
   if(data.committed)router.push("/admin/finance");
  }catch(e){setError(e instanceof Error?e.message:t("Uingizaji umeshindikana.","Import failed."))}
  finally{setBusy(false)}
 }
 return <section className="mt-8 space-y-5">
  <div className="border border-[var(--fpct-finance-panel-border)] bg-white p-5 sm:p-7">
   <div className="flex flex-wrap items-start justify-between gap-4">
    <div><h2 className="font-serif text-2xl text-[var(--fpct-finance-heading)]">{sw?"1. Chagua faili":"1. Choose a file"}</h2><p className="mt-1 text-xs text-[var(--fpct-finance-muted-strong)]">{sw?"Tumia kiolezo cha CSV kwa aina hii ya rekodi.":"Use the CSV template for this record type."}</p></div>
    <a href={template} download className="text-xs font-semibold text-[var(--fpct-finance-link)] underline underline-offset-4">{sw?"Pakua kiolezo":"Download template"}</a>
   </div>
   <label className="mt-5 flex cursor-pointer flex-col items-center justify-center border border-dashed border-[var(--fpct-finance-import-drop-border)] bg-[var(--fpct-finance-import-drop-surface)] px-5 py-10 text-center">
    <span className="text-sm font-semibold text-[var(--fpct-finance-link)]">{fileName||(sw?"Chagua faili ya CSV":"Choose CSV file")}</span>
    <span className="mt-1 text-xs text-[var(--fpct-finance-muted-soft)]">{sw?"CSV, kiwango cha juu MB 2, rekodi 500":"CSV, max 2 MB, 500 rows"}</span>
    <input type="file" accept=".csv,text/csv" className="sr-only" onChange={e=>choose(e.target.files?.[0])}/>
   </label>
   {rows.length>0&&<p className="mt-3 text-xs text-[var(--fpct-finance-muted)]">{rows.length} {sw?"rekodi zimesomwa":"rows read"} - {sw?"Hakuna kilichohifadhiwa bado":"Nothing saved yet"}</p>}
  </div>
  {error&&<p role="alert" className="border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
  {rows.length>0&&<div className="border border-[var(--fpct-finance-panel-border)] bg-white p-5 sm:p-7">
   <h2 className="font-serif text-2xl text-[var(--fpct-finance-heading)]">{sw?"2. Kagua na hakiki":"2. Review and validate"}</h2>
   <p className="mt-1 text-xs text-[var(--fpct-finance-muted-strong)]">{sw?"Kundi lote huhifadhiwa pamoja au hakuna kinachohifadhiwa.":"The batch is all-or-nothing. No partial imports."}</p>
   <button type="button" onClick={()=>run(false)} disabled={busy} className="mt-5 bg-[var(--fpct-finance-import-action-surface)] px-5 py-3 text-sm font-semibold text-[var(--fpct-finance-import-action-text)] disabled:opacity-50">{busy?"...":sw?"Kagua faili":"Validate file"}</button>
   {preview&&<div className="mt-5 border-t border-[var(--fpct-finance-divider)] pt-5">
    <div className="flex gap-6 text-sm"><span><strong className="text-[var(--fpct-finance-link)]">{preview.validRows}</strong> {sw?"sahihi":"valid"}</span><span><strong className="text-red-700">{preview.invalidRows}</strong> {sw?"zenye hitilafu":"errors"}</span></div>
    {preview.errors?.length>0&&<div className="mt-4 max-h-64 overflow-auto border border-red-100 bg-red-50 p-4"><ul className="space-y-2 text-xs text-red-800">{preview.errors.map((x,i)=><li key={i}><strong>{sw?"Safu":"Row"} {x.row}:</strong> {x.message}</li>)}</ul></div>}
    {preview.invalidRows===0&&!preview.committed&&<div className="mt-5"><p className="text-xs text-[var(--fpct-finance-success-text)]">{isGiving?(sw?"Michango inayoingizwa huongezwa kama rekodi zilizorekodiwa.":"Imported contributions are added as recorded entries."):(sw?"Matumizi yote yanayoingizwa huwasilishwa kwa idhini huru.":"Imported expenses are always submitted for independent approval.")}</p><button type="button" onClick={()=>run(true)} disabled={busy} className="mt-3 bg-[var(--fpct-finance-action)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy?"...":sw?"Thibitisha na hifadhi":"Confirm and import"} ({preview.validRows})</button></div>}
   </div>}
  </div>}
  <p className="text-[11px] leading-5 text-[var(--fpct-finance-muted-soft)]">{isGiving?(sw?"Michango inayoingizwa hujumuishwa kwenye jumla ya michango iliyorekodiwa.":"Imported contributions are included in recorded giving totals."):(sw?"Matumizi yanayoingizwa hubaki yanasubiri idhini na malipo hufuata utaratibu wa kawaida.":"Imported expenses remain submitted. Approval and payment follow the existing workflow.")} {sw?"Kila rekodi hukaguliwa kwenye historia. Rekodi zilizopo hazibadilishwi.":"Every row is audited. Existing records are never overwritten."}</p>
 </section>;
}
