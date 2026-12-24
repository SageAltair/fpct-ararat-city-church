"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ThemeToggle from "../ThemeToggle";
type Language="en"|"sw";
type PublicChurchSettings={church_name:string;abbreviation:string;location:string;primary_contact_name:string|null;primary_contact_phone:string|null;secondary_contact_name:string|null;secondary_contact_phone:string|null;contact_email:string|null;website_url:string|null;address_line:string|null;whatsapp_phone:string|null;facebook_url:string|null;instagram_url:string|null;youtube_url:string|null;logo_url:string|null;favicon_url:string|null;motto_en:string;motto_sw:string;default_locale:"en"|"sw"};
const basePath=process.env.NEXT_PUBLIC_BASE_PATH??"";
export default function PublicSiteChrome({children}:{children:React.ReactNode}){
 const pathname=usePathname();const router=useRouter();const routeMatch=pathname.match(/^\/(sw|en)(?=\/|$)/);const routeLocale=routeMatch?.[1] as Language|undefined;const contentPath=routeLocale?pathname.slice(routeLocale.length+1)||"/":pathname;const publicPaths=["/","/about","/ministries","/church-life","/resources","/visit","/contact"];const isPublic=publicPaths.includes(contentPath);
 const [savedLanguage,setSavedLanguage]=useState<Language>("sw");const language=routeLocale??savedLanguage;const [menuOpen,setMenuOpen]=useState(false);const [church,setChurch]=useState<PublicChurchSettings|null>(null);
 useEffect(()=>{let active=true;fetch("/api/public/church-settings",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{if(active&&data?.settings){setChurch(data.settings as PublicChurchSettings);if(!routeLocale){let saved:Language|undefined;try{const cookie=document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith("fpct-locale="))?.split("=")[1];if(cookie==="en"||cookie==="sw")saved=cookie;else{const stored=localStorage.getItem("fpct.locale");if(stored==="en"||stored==="sw")saved=stored}}catch{}setSavedLanguage(saved??data.settings.default_locale)}if(typeof data.settings.favicon_url==="string"&&data.settings.favicon_url){document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.setAttribute("href",data.settings.favicon_url)}}}).catch(()=>undefined);return()=>{active=false}},[routeLocale]);
 useEffect(()=>{if(routeLocale){document.documentElement.lang=routeLocale;window.dispatchEvent(new CustomEvent("fpct-language-change",{detail:routeLocale}));}},[routeLocale]);
 useEffect(()=>{if(!menuOpen)return;const closeOnEscape=(event:KeyboardEvent)=>{if(event.key === "Escape"){setMenuOpen(false);document.getElementById("public-menu-toggle")?.focus()}};document.addEventListener("keydown",closeOnEscape);return()=>document.removeEventListener("keydown",closeOnEscape)},[menuOpen]);
 useEffect(()=>{
  if(!isPublic)return;
  const tokenKey="fpct.analytics.visitor.v1";
  let visitorToken="";
  try{visitorToken=localStorage.getItem(tokenKey)??"";if(!visitorToken){visitorToken=crypto.randomUUID();localStorage.setItem(tokenKey,visitorToken)}}catch{visitorToken=crypto.randomUUID()}
  const send=(eventType:"page_view"|"click"|"resource_view"|"download",targetPath:string|null=null)=>{
   fetch("/api/engagement",{method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,
    body:JSON.stringify({eventType,pagePath:pathname.split("?")[0],targetPath,visitorToken})}).catch(()=>undefined);
  };
  send("page_view");
  const onClick=(event:MouseEvent)=>{
   const element=event.target instanceof Element?event.target.closest("a"):null;
   if(!(element instanceof HTMLAnchorElement))return;
   let target:URL;try{target=new URL(element.href,window.location.origin)}catch{return}
   if(target.origin!==window.location.origin)return;
   const path=target.pathname;
   const isResource=path.startsWith("/api/public/media/files/")||/\.(pdf|mp3|mp4|jpg|jpeg|png|webp)$/i.test(path);
   send(element.hasAttribute("download")||/\.pdf$/i.test(path)?"download":isResource?"resource_view":"click",path);
  };
  const onPlay=(event:Event)=>{
   const media=event.target;
   if(!(media instanceof HTMLMediaElement)||!media.src)return;
   try{const target=new URL(media.src,window.location.origin);if(target.origin===window.location.origin)send("resource_view",target.pathname)}catch{}
  };
  document.addEventListener("click",onClick,true);
  document.addEventListener("play",onPlay,true);
  return()=>{document.removeEventListener("click",onClick,true);document.removeEventListener("play",onPlay,true)};
 },[pathname,isPublic]); const nav=[{href:"/",sw:"Nyumbani",en:"Home"},{href:"/about",sw:"Kuhusu sisi",en:"About"},{href:"/ministries",sw:"Huduma zetu",en:"Ministries"},{href:"/church-life",sw:"Maisha ya kanisa",en:"Church life"},{href:"/resources",sw:"Maktaba",en:"Resources"}];
 const localizedHref=(href:string)=>routeLocale?`/${routeLocale}${href==="/"?"":href}`:href;
 function changeLanguage(next:Language){setMenuOpen(false);setSavedLanguage(next);document.documentElement.lang=next;try{localStorage.setItem("fpct.locale",next);document.cookie=`fpct-locale=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;}catch{}window.dispatchEvent(new CustomEvent("fpct-language-change",{detail:next}));if(isPublic)router.push(`/${next}${contentPath==="/"?"":contentPath}`);}
 if(!isPublic)return <>{children}</>;
 return <>
  <a className="skip-link" href="#main-content">{language==="sw"?"Ruka kwenda kwenye maudhui":"Skip to main content"}</a>
  <header className="site-header">
   <Link className="brand" href={localizedHref("/")} aria-label="FPCT Ararat City Church home" onClick={()=>setMenuOpen(false)}><span className="brand-mark">{church?.logo_url?<Image src={church.logo_url} alt={church.church_name+" logo"} width={76} height={58} unoptimized className="h-[58px] w-[76px] object-contain"/>:<Image src={basePath+"/assets/brand/fpct-logo.jpg"} alt="FPCT logo" width={76} height={58} priority/>}</span><span className="brand-name"><strong>{church?.church_name.replace(/^FPCT /,"").replace(/ CHURCH$/,"").toUpperCase()??"ARARAT CITY"}</strong><small>{church?.abbreviation??"CHURCH · FPCT"}</small><small className="brand-location">{(church?.location??"SINGIDA, TANZANIA").toUpperCase()}</small></span></Link>
   <button type="button" id="public-menu-toggle" className="menu-toggle" onClick={()=>setMenuOpen(v=>!v)} aria-controls="public-primary-navigation" aria-expanded={menuOpen} aria-label={menuOpen?(language==="sw"?"Funga menyu":"Close menu"):(language==="sw"?"Fungua menyu":"Open menu")}><span aria-hidden="true"/><span aria-hidden="true"/></button>
   <nav id="public-primary-navigation" className={menuOpen?"main-nav is-open":"main-nav"} aria-label={language==="sw"?"Menyu kuu":"Main navigation"}>{nav.map(item=><Link key={item.href} href={localizedHref(item.href)} aria-current={contentPath===item.href?"page":undefined} onClick={()=>setMenuOpen(false)}>{language==="sw"?item.sw:item.en}</Link>)}<div className="nav-actions"><div className="language-switch" role="group" aria-label={language==="sw"?"Chagua lugha":"Choose language"}><button type="button" aria-pressed={language==="en"} className={language==="en"?"active":""} onClick={()=>changeLanguage("en")}>EN</button><span/><button type="button" aria-pressed={language==="sw"} className={language==="sw"?"active":""} onClick={()=>changeLanguage("sw")}>SW</button></div><ThemeToggle compact /></div></nav>
  </header>
  <div id="main-content" tabIndex={-1}>{children}</div>
  <footer className="site-footer"><div className="footer-top"><Link className="brand footer-brand" href={localizedHref("/")}><span className="brand-mark">{church?.logo_url?<Image src={church.logo_url} alt={church.church_name+" logo"} width={68} height={52} unoptimized className="h-[52px] w-[68px] object-contain"/>:<Image src={basePath+"/assets/brand/fpct-logo.jpg"} alt="FPCT logo" width={68} height={52}/>}</span><span className="brand-name"><strong>{church?.church_name.replace(/^FPCT /,"").replace(/ CHURCH$/,"").toUpperCase()??"ARARAT CITY"}</strong><small>{church?.abbreviation??"CHURCH · FPCT"}</small><small className="brand-location">{(church?.location??"SINGIDA, TANZANIA").toUpperCase()}</small></span></Link><p>{language==="sw"?(church?.motto_sw||"Watu waliofikiwa na Injili. Watu waliobadilishwa na Neno. Watu waliowezeshwa kuishi kwa kusudi."):(church?.motto_en||"A people reached by the Gospel. A people transformed by the Word. A people empowered for purpose.")}</p><Link className="back-top" href={localizedHref("/")}>FPCT ARARAT CITY</Link></div>
<div className="public-footer-contact"><div><p>{language==="sw"?"Mawasiliano":"Contact"}</p><strong>{church?.primary_contact_name??"Pastor Adam"}</strong><a href={church?.whatsapp_phone?"https://wa.me/"+church.whatsapp_phone.replace(/\D/g,""):church?.primary_contact_phone?"https://wa.me/"+church.primary_contact_phone.replace(/\D/g,""):"https://wa.me/255767932997"} target="_blank" rel="noreferrer">{church?.whatsapp_phone??church?.primary_contact_phone??"+255 767 932 997"} · WhatsApp</a>{church?.address_line&&<span>{church.address_line}</span>}</div><div><p>{language==="sw"?"Mawasiliano":"Contact"}</p><strong>{church?.secondary_contact_name??(language==="sw"?"Katibu":"Church Secretary")}</strong><a href={church?.secondary_contact_phone?"https://wa.me/"+church.secondary_contact_phone.replace(/\D/g,""):"https://wa.me/255747413520"} target="_blank" rel="noreferrer">{church?.secondary_contact_phone??"+255 747 413 520"} · WhatsApp</a>{church?.contact_email&&<a href={"mailto:"+church.contact_email}>{church.contact_email}</a>}{church?.website_url&&<a href={church.website_url} target="_blank" rel="noreferrer">{church.website_url.replace(/^https?:\/\//,"")}</a>}{church?.facebook_url&&<a href={church.facebook_url} target="_blank" rel="noreferrer">Facebook</a>}{church?.instagram_url&&<a href={church.instagram_url} target="_blank" rel="noreferrer">Instagram</a>}{church?.youtube_url&&<a href={church.youtube_url} target="_blank" rel="noreferrer">YouTube</a>}</div><div><p>{language==="sw"?"TEMBELEA NA WASILIANA":"VISIT & CONNECT"}</p><strong>{language==="sw"?"Karibu kanisani":"Plan your visit"}</strong><Link href={localizedHref("/visit")}>{language==="sw"?"Tembelea kanisa":"Visit us"}</Link><Link href={localizedHref("/contact")}>{language==="sw"?"Wasiliana nasi":"Contact us"}</Link><Link href={localizedHref("/login")}>{language==="sw"?"Ingia kwenye akaunti":"Member sign in"}</Link></div></div>
   <div className="footer-bottom"><span>© {new Date().getFullYear()} {church?.church_name??"FPCT Ararat City Church"}</span><span>WAFIKIE · WABADILISHE · WAWEZESHE</span><span>{(church?.location??"Singida, Tanzania").toUpperCase()}</span></div>
  </footer>
 </>;
}
