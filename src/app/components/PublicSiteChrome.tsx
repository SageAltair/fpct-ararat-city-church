"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import ThemeToggle from "../ThemeToggle";
type Language="en"|"sw";
type PublicChurchSettings={church_name:string;abbreviation:string;location:string;primary_contact_name:string|null;primary_contact_phone:string|null;secondary_contact_name:string|null;secondary_contact_phone:string|null;contact_email:string|null;website_url:string|null;motto_en:string;motto_sw:string;default_locale:"en"|"sw"};
const basePath=process.env.NEXT_PUBLIC_BASE_PATH??"";
export default function PublicSiteChrome({children}:{children:React.ReactNode}){
 const pathname=usePathname();const publicPaths=["/","/about","/ministries","/church-life","/resources"];const isPublic=publicPaths.includes(pathname);
 const [language,setLanguage]=useState<Language>("sw");const [menuOpen,setMenuOpen]=useState(false);const [church,setChurch]=useState<PublicChurchSettings|null>(null);
 useEffect(()=>{let active=true;fetch("/api/public/church-settings",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{if(active&&data?.settings){setChurch(data.settings as PublicChurchSettings);setLanguage(data.settings.default_locale);document.documentElement.lang=data.settings.default_locale;window.dispatchEvent(new CustomEvent("fpct-language-change",{detail:data.settings.default_locale}))}}).catch(()=>undefined);return()=>{active=false}},[]);
 const nav=[{href:"/",sw:"Nyumbani",en:"Home"},{href:"/about",sw:"Kuhusu sisi",en:"About"},{href:"/ministries",sw:"Huduma zetu",en:"Ministries"},{href:"/church-life",sw:"Maisha ya kanisa",en:"Church life"},{href:"/resources",sw:"Maktaba",en:"Resources"}];
 function changeLanguage(next:Language){setLanguage(next);document.documentElement.lang=next;window.dispatchEvent(new CustomEvent("fpct-language-change",{detail:next}));}
 if(!isPublic)return <>{children}</>;
 return <>
  <header className="site-header">
   <Link className="brand" href="/" aria-label="FPCT Ararat City Church home" onClick={()=>setMenuOpen(false)}><span className="brand-mark"><Image src={basePath+"/assets/brand/fpct-logo.jpg"} alt="FPCT logo" width={76} height={58} priority/></span><span className="brand-name"><strong>{church?.church_name.replace(/^FPCT /,"").replace(/ CHURCH$/,"").toUpperCase()??"ARARAT CITY"}</strong><small>{church?.abbreviation??"CHURCH · FPCT"}</small><small className="brand-location">{(church?.location??"SINGIDA, TANZANIA").toUpperCase()}</small></span></Link>
   <button type="button" className="menu-toggle" onClick={()=>setMenuOpen(v=>!v)} aria-expanded={menuOpen} aria-label="Toggle navigation"><span/><span/></button>
   <nav className={menuOpen?"main-nav is-open":"main-nav"} aria-label="Main navigation">{nav.map(item=><Link key={item.href} href={item.href} aria-current={pathname===item.href?"page":undefined} onClick={()=>setMenuOpen(false)}>{language==="sw"?item.sw:item.en}</Link>)}<div className="nav-actions"><div className="language-switch" aria-label="Choose language"><button type="button" aria-pressed={language==="en"} className={language==="en"?"active":""} onClick={()=>changeLanguage("en")}>EN</button><span/><button type="button" aria-pressed={language==="sw"} className={language==="sw"?"active":""} onClick={()=>changeLanguage("sw")}>SW</button></div><ThemeToggle compact /></div></nav>
  </header>
  {children}
  <footer className="site-footer"><div className="footer-top"><Link className="brand footer-brand" href="/"><span className="brand-mark"><Image src={basePath+"/assets/brand/fpct-logo.jpg"} alt="FPCT logo" width={68} height={52}/></span><span className="brand-name"><strong>{church?.church_name.replace(/^FPCT /,"").replace(/ CHURCH$/,"").toUpperCase()??"ARARAT CITY"}</strong><small>{church?.abbreviation??"CHURCH · FPCT"}</small><small className="brand-location">{(church?.location??"SINGIDA, TANZANIA").toUpperCase()}</small></span></Link><p>{language==="sw"?(church?.motto_sw||"Watu waliofikiwa na Injili. Watu waliobadilishwa na Neno. Watu waliowezeshwa kuishi kwa kusudi."):(church?.motto_en||"A people reached by the Gospel. A people transformed by the Word. A people empowered for purpose.")}</p><Link className="back-top" href="/">FPCT ARARAT CITY</Link></div>
   <div className="public-footer-contact"><div><p>Mawasiliano / Contact</p><strong>{church?.primary_contact_name??"Pastor Adam"}</strong><a href={church?.primary_contact_phone?"https://wa.me/"+church.primary_contact_phone.replace(/\D/g,""):"https://wa.me/255767932997"} target="_blank" rel="noreferrer">{church?.primary_contact_phone??"+255 767 932 997"} · WhatsApp</a></div><div><p>Mawasiliano / Contact</p><strong>{church?.secondary_contact_name??"Katibu / Church Secretary"}</strong><a href={church?.secondary_contact_phone?"https://wa.me/"+church.secondary_contact_phone.replace(/\D/g,""):"https://wa.me/255747413520"} target="_blank" rel="noreferrer">{church?.secondary_contact_phone??"+255 747 413 520"} · WhatsApp</a>{church?.contact_email&&<a href={"mailto:"+church.contact_email}>{church.contact_email}</a>}{church?.website_url&&<a href={church.website_url} target="_blank" rel="noreferrer">{church.website_url.replace(/^https?:\/\//,"")}</a>}</div><div><p>{language==="sw"?"USHIRIKA WA KANISA":"MEMBER PORTAL"}</p><strong>{language==="sw"?"Taarifa za washirika":"Member access"}</strong><Link href="/member">{language==="sw"?"Ingia kwenye akaunti":"Sign in to portal"}</Link></div></div>
   <div className="footer-bottom"><span>© {new Date().getFullYear()} {church?.church_name??"FPCT Ararat City Church"}</span><span>WAFIKIE · WABADILISHE · WAWEZESHE</span><span>{(church?.location??"Singida, Tanzania").toUpperCase()}</span></div>
  </footer>
 </>;
}
