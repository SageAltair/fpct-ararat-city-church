"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { content, type Language } from "./site-copy";
import ChurchLifeSection from "./components/ChurchLifeSection";
import PublicMediaLibrary from "./components/PublicMediaLibrary";
import { churchResourceCatalog } from "@/modules/content/presentation/resource-catalog";

type Page = "home" | "about" | "ministries" | "church-life" | "resources";
type PublicSettings={location:string;motto_en:string;motto_sw:string;vision_en:string;vision_sw:string;mission_en:string;mission_sw:string;identity_en:string;identity_sw:string;description_en:string;description_sw:string;service_schedule_en:string;service_schedule_sw:string};
type EventItem = { id:string; title:string; description:string|null; event_type:string; location:string|null; starts_at:string; registration_required:boolean; is_upcoming:boolean };
type SermonItem = { id:string; title:string; title_sw:string|null; preacher:string; scripture_reference:string|null; summary:string|null; content:string|null; content_type:string; audio_url:string|null; video_url:string|null; sermon_date:string; language:string };

export default function PublicPageContent({ page }: { page: Page }) {
  const pathname=usePathname();
  const localeMatch=pathname.match(/^\/(sw|en)(?=\/|$)/);
  const localizedPath=(href:string)=>localeMatch?`/${localeMatch[1]}${href==="/"?"":href}`:href;
  const [language,setLanguage] = useState<Language>((pathname.match(/^\/(sw|en)(?=\/|$)/)?.[1] as Language|undefined)??"sw");
  const [events,setEvents] = useState<EventItem[]>([]);
  const [sermons,setSermons] = useState<SermonItem[]>([]);
  const [churchSettings,setChurchSettings] = useState<PublicSettings|null>(null);
  const t = {...content[language],location:churchSettings?.location.toUpperCase()??content[language].location,aboutText:(language==="sw"?churchSettings?.description_sw:churchSettings?.description_en)||content[language].aboutText,motto:language==="sw"?(churchSettings?.motto_sw??content.sw.motto):(churchSettings?.motto_en??content.en.motto),visionText:language==="sw"?(churchSettings?.vision_sw??content.sw.visionText):(churchSettings?.vision_en??content.en.visionText),missionText:language==="sw"?(churchSettings?.mission_sw??content.sw.missionText):(churchSettings?.mission_en??content.en.missionText),identityText:language==="sw"?(churchSettings?.identity_sw??content.sw.identityText):(churchSettings?.identity_en??content.en.identityText)};
  useEffect(() => { let active=true; fetch("/api/public/church-settings",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>{if(active&&data?.settings)setChurchSettings(data.settings as PublicSettings)}).catch(()=>undefined); return ()=>{active=false}; }, []);
  useEffect(() => {
    const change = (event: Event) => setLanguage((event as CustomEvent<Language>).detail);
    window.addEventListener("fpct-language-change",change);
    return () => window.removeEventListener("fpct-language-change",change);
  }, []);
  useEffect(() => {
    if (page !== "church-life") return;
    let active = true;
    Promise.all([
      fetch("/api/public/events").then(r=>r.ok?r.json():{events:[]}),
      fetch("/api/public/sermons").then(r=>r.ok?r.json():{sermons:[]}),
    ]).then(([e,s])=>{if(active){setEvents(e.events??[]);setSermons(s.sermons??[]);}}).catch(()=>{});
    return ()=>{active=false;};
  },[page]);

  if(page==="home") return <main>
    <section className="hero" id="top">
      <div className="hero-grain" /><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
      <div className="hero-content"><div className="overline"><span className="overline-rule" /> {t.location}</div>
        <h1><span>{t.heroLine[0]}</span><span className="accent-line">{t.heroLine[1]}</span></h1>
        <p className="hero-description">{t.heroText}</p>
        <div className="hero-actions"><Link className="button button-light" href={localizedPath("/visit")}>{language==="sw"?"Panga ziara yako":"Plan your visit"}</Link><Link className="text-link" href={localizedPath("/contact")}>{language==="sw"?"Wasiliana nasi":"Contact us"}</Link></div>
        <div className="hero-foot"><span className="hero-foot-line" /><span>MATTHEW 28:19–20</span><span className="hero-foot-spacer" /><span>{language==="sw"?"TUMEJENGWA KATIKA KRISTO · TUMEJIKITA KATIKA NENO":"EST. IN CHRIST · ROOTED IN THE WORD"}</span></div>
      </div>
      <div className="hero-art"><Image src="/1.jpeg" alt={language==="sw"?"FPCT Ararat City Church":"FPCT Ararat City Church"} fill priority unoptimized sizes="(max-width: 680px) 100vw, 46vw" className="hero-photo" /><div className="hero-photo-shade" /><div className="hero-photo-caption"><span>FPCT ARARAT CITY CHURCH</span><span>SINGIDA · TANZANIA</span></div></div>
      <div className="hero-side-label">{language==="sw"?"MAISHA YA IMANI NA KUSUDI":"A LIFE OF FAITH & PURPOSE"}</div>
    </section>
    <section className="section-wrap home-welcome"><div className="section-kicker"><span>01</span><span>{t.aboutLabel}</span></div><div className="intro-grid"><h2>{t.aboutTitle}</h2><div className="intro-copy"><p>{t.aboutText}</p><div className="identity-note"><span className="note-mark">“</span><div><small>{t.identityLabel}</small><p>{t.aboutNote}</p></div></div></div><div className="intro-image"><Image src="/2.jpeg" alt={language==="sw"?"Jumuiya ya FPCT Ararat City Church":"FPCT Ararat City Church community"} fill sizes="(max-width: 680px) 100vw, 30vw" /></div></div></section>
    <section className="home-pathways section-wrap"><div className="section-kicker"><span>02</span><span>{language==="sw"?"ENDELEA KUJIFAHAMISHA":"EXPLORE OUR CHURCH"}</span></div><div className="pathway-grid">
      {[{href:"/about",title:language==="sw"?"Kuhusu kanisa":"Who we are",desc:language==="sw"?"Fahamu maono, dhamira na utambulisho wetu.":"Discover our vision, mission and identity."},{href:"/ministries",title:language==="sw"?"Huduma zetu":"Our ministries",desc:language==="sw"?"Jifunze namna tunavyowafikia, kuwajenga na kuwawezesha watu.":"See how we reach, build and empower people."},{href:"/church-life",title:language==="sw"?"Maisha ya kanisa":"Church life",desc:language==="sw"?"Matukio, mikutano na mafundisho ya kanisa.":"Events, gatherings and teaching from our church."}].map((item,i)=><Link className="pathway-card" href={localizedPath(item.href)} key={item.href}><span>0{i+1}</span><h2>{item.title}</h2><p>{item.desc}</p><b>{language==="sw"?"GUNDUA ZAIDI":"EXPLORE"} ↗</b></Link>)}
    </div></section>
    <section className="home-callout"><div className="section-wrap"><p>{t.conclusionLabel}</p><h2>{t.conclusionTitle}</h2><Link className="button button-gold" href={localizedPath("/about")}>{t.connect}</Link></div></section>
  </main>;

  if(page==="about") return <main className="public-page">
    <section className="public-page-hero"><p>{t.aboutLabel}</p><h1>{t.aboutTitle}</h1><span>{t.location}</span></section>
    <section className="section-wrap public-section"><div className="intro-grid"><h2>{language==="sw"?"Utambulisho wetu":"Who we are"}</h2><div className="intro-copy"><p>{t.aboutText}</p><div className="identity-note"><span className="note-mark">“</span><div><small>{t.identityLabel}</small><p>{t.aboutNote}</p></div></div></div><div className="intro-image"><Image src="/2.jpeg" alt="FPCT Ararat City Church" fill sizes="(max-width: 680px) 100vw, 30vw"/></div></div></section>
    <section className="direction-section section-wrap"><div className="section-kicker"><span>01</span><span>{t.directionLabel}</span></div><h2 className="major-heading">{t.directionTitle}</h2><div className="direction-grid"><article className="direction-card"><span className="card-number">{language==="sw"?"01 / MAONO":"01 / VISION"}</span><h3>{t.vision}</h3><p>{t.visionText}</p></article><article className="direction-card"><span className="card-number">{language==="sw"?"02 / DHAMIRA":"02 / MISSION"}</span><h3>{t.mission}</h3><p>{t.missionText}</p></article><article className="direction-card direction-goal"><span className="card-number">{language==="sw"?"03 / LENGO":"03 / GOAL"}</span><h3>{t.goal}</h3><p>{t.goalText}</p></article></div></section>
    <section className="approach-section"><div className="section-wrap"><div className="section-kicker light-kicker"><span>02</span><span>{t.philosophyLabel}</span></div><div className="approach-heading"><div><h2>{t.philosophyTitle}</h2><p className="approach-intro">{t.philosophyIntro}</p></div><p>{language==="sw"?"WAFIKIE · WABADILISHE · WAWEZESHE":"REACH · TRANSFORM · EMPOWER"}</p></div><div className="approach-grid"><article className="approach-card"><span className="card-number">{language==="sw"?"01 / WAFIKIE":"01 / REACH"}</span><h3>{t.reach}</h3><p>{t.reachText}</p></article><article className="approach-card featured"><span className="card-number">{language==="sw"?"02 / WABADILISHE":"02 / TRANSFORM"}</span><h3>{t.transform}</h3><p>{t.transformText}</p></article><article className="approach-card"><span className="card-number">{language==="sw"?"03 / WAWEZESHE":"03 / EMPOWER"}</span><h3>{t.empower}</h3><p>{t.empowerText}</p></article></div></div></section>
    <section className="identity-section section-wrap"><div className="section-kicker"><span>03</span><span>{t.identityLabel}</span></div><div className="identity-statement"><span className="identity-quote">“</span><div><h2>{t.identityTitle}</h2><p>{t.identityText}</p></div></div></section>
    <section className="commitment-section"><div className="section-wrap commitment-inner"><div><div className="section-kicker light-kicker"><span>04</span><span>{t.commitmentLabel}</span></div><h2>{t.commitmentTitle}</h2></div><ul>{t.commitments.map((item,i)=><li key={item}><span>0{i+1}</span>{item}</li>)}</ul></div></section>
    <section className="success-section section-wrap"><div className="section-kicker"><span>05</span><span>{t.successLabel}</span></div><div className="success-grid"><h2>{t.successTitle}</h2><div><p>{t.successText}</p><blockquote>{t.successQuote}</blockquote></div></div></section>
  </main>;

  if(page==="ministries") return <main className="public-page">
    <section className="public-page-hero"><p>{t.strategyLabel}</p><h1>{t.strategyTitle}</h1><span>{t.strategyIntro}</span></section>
    <section className="strategy-section section-wrap"><div className="section-kicker"><span>01</span><span>{t.strategyLabel}</span></div><div className="strategy-heading"><h2>{t.strategyTitle}</h2><p>{t.strategyIntro}</p></div><div className="strategy-grid"><article><span>01</span><div><h3>{t.evangelism}</h3><p>{t.evangelismText}</p></div></article><article><span>02</span><div><h3>{t.teaching}</h3><p>{t.teachingText}</p></div></article></div></section>
    <section className="pillars-section section-wrap"><div className="section-kicker"><span>02</span><span>{t.pillarsLabel}</span></div><div className="pillars-heading"><div><h2>{t.pillarsTitle}</h2><p>{t.pillarsIntro}</p></div><div className="pillars-aside">{language==="sw"?<>MWANADAMU<br/>KWA<br/><span>UKAMILIFU.</span></>:<>WHOLE<br/>PERSON<br/><span>MINISTRY.</span></>}</div></div><div className="pillars-grid">{[t.spiritual,t.physical,t.intellectual,t.emotional].map((name,i)=><article className="pillar" key={name}><div className="pillar-top"><span>0{i+1}</span></div><h3>{name}</h3><p>{[t.spiritualText,t.physicalText,t.intellectualText,t.emotionalText][i]}</p><div className="pillar-line"/></article>)}</div></section>
    <section className="scriptures-section"><div className="section-wrap"><div className="section-kicker light-kicker"><span>03</span><span>{t.scripturesLabel}</span></div><div className="scriptures-heading"><div><span className="scripture-prelude">{language==="sw"?"NENO LINALOONGOZA NJIA YETU":"THE WORD THAT SHAPES OUR WAY"}</span><h2>{t.scripturesTitle}</h2></div><p>{language==="sw"?"MSINGI WETU · MWONGOZO WETU":"OUR FOUNDATION · OUR GUIDE"}</p></div><div className="scripture-list">{t.scriptures.map(([reference,description],i)=><article key={reference}><span className="scripture-list-number">0{i+1}</span><div className="scripture-list-copy"><h3>{reference}</h3><p>{description}</p></div></article>)}</div></div></section>
  </main>;

  if(page==="church-life") return <main className="public-page"><section className="public-page-hero"><p>{language==="sw"?"MAISHA YA KANISA LETU":"THE LIFE OF OUR CHURCH"}</p><h1>{language==="sw"?"Imani inaishi, inafundishwa na kushirikishwa.":"Faith is lived, learned and shared."}</h1><span>{language==="sw"?"Kusanyika · Kua · Kumbuka":"Gather · Grow · Remember"}</span></section>{(language==="sw"?churchSettings?.service_schedule_sw:churchSettings?.service_schedule_en)&&<section className="section-wrap public-section"><div className="section-kicker"><span>01</span><span>{language==="sw"?"RATIBA YA IBADA":"WEEKLY SERVICE SCHEDULE"}</span></div><h2 className="major-heading">{language==="sw"?"Kusanyika pamoja":"Gather with us"}</h2><p className="whitespace-pre-line text-sm leading-7 text-[#667168]">{language==="sw"?churchSettings?.service_schedule_sw:churchSettings?.service_schedule_en}</p></section>}<ChurchLifeSection events={events} sermons={sermons} language={language}/></main>;

  return <main className="public-page"><section className="public-page-hero"><p>{language==="sw"?"KUA KATIKA NENO":"GROW IN THE WORD"}</p><h1>{language==="sw"?"Maktaba ya rasilimali":"The resource library"}</h1><span>{language==="sw"?"Nyenzo za kujifunza kwa ukuaji wa kiroho na huduma.":"Books, documents and study materials for spiritual growth and ministry."}</span></section><section className="section-wrap resource-page"><div className="resource-page-intro"><p>{language==="sw"?"JIFUNZE · TAFAKARI · KUA":"LEARN · REFLECT · GROW"}</p><h2>{language==="sw"?"Nyenzo za kukujenga katika safari ya imani.":"Resources for your journey of faith."}</h2></div><div className="resource-grid">{churchResourceCatalog.map((asset,i)=><a key={asset.file} href={"/Resources/"+encodeURIComponent(asset.file)} target="_blank" rel="noreferrer" className="resource-card"><span className="resource-number">0{(i+1).toString().padStart(2,"0")}</span><span className="resource-language">{asset.language==="sw"?"KISWAHILI":asset.language==="en"?"ENGLISH":language==="sw"?"LUGHA HAIBAINISHWI":"LANGUAGE UNSPECIFIED"}</span><span className="resource-category">{asset.category[language]}</span><h2>{asset.title[language]}</h2><p>{asset.description[language]}</p><b>{language==="sw"?"Fungua nyenzo":"Open resource"} ↗</b></a>)}</div></section><PublicMediaLibrary language={language}/></main>;
}
