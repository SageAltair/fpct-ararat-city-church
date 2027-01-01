"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { content, type Language } from "./site-copy";
import { normalizePublicationType, publicationTypeLabel } from "./publication-taxonomy";
import PublicMediaLibrary from "./components/PublicMediaLibrary";

type Page = "home" | "about" | "ministries" | "resources";
type PublicSettings={location:string;motto_en:string;motto_sw:string;vision_en:string;vision_sw:string;mission_en:string;mission_sw:string;identity_en:string;identity_sw:string;description_en:string;description_sw:string;service_schedule_en:string;service_schedule_sw:string};
type EventItem = { id:string; title:string; description:string|null; event_type:string; location:string|null; starts_at:string; registration_required:boolean; is_upcoming:boolean };
type SermonItem = { id:string; title:string; title_sw:string|null; preacher:string; scripture_reference:string|null; summary:string|null; content:string|null; content_type:string; audio_url:string|null; video_url:string|null; featured_image_url:string|null; sermon_date:string; language:string };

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
    if (page !== "home") return;
    let active = true;
    Promise.all([
      fetch("/api/public/events").then(r=>r.ok?r.json():{events:[]}),
      fetch("/api/public/sermons").then(r=>r.ok?r.json():{sermons:[]}),
    ]).then(([e,s])=>{if(active){setEvents(e.events??[]);setSermons(s.sermons??[]);}}).catch(()=>{});
    return ()=>{active=false;};
  },[page]);
  const homepageArticles=sermons.filter(item=>normalizePublicationType(item.content_type)!=="other"&&item.language===language).sort((a,b)=>String(b.sermon_date).localeCompare(String(a.sermon_date))).slice(0,3);
  const homepageEvents=events.filter(item=>item.is_upcoming).sort((a,b)=>new Date(a.starts_at).getTime()-new Date(b.starts_at).getTime()).slice(0,3);

  if(page==="home") return <main>
    <section className="hero" id="top">
      <div className="hero-grain" /><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
      <div className="hero-content">
        <h1><span>{t.heroLine[0]}</span><span className="accent-line">{t.heroLine[1]}</span></h1>
        <p className="hero-description">{t.heroText}</p>
        <div className="hero-actions"><Link className="button button-light" href={localizedPath("/visit")}>{language==="sw"?"Panga ziara yako":"Plan your visit"}</Link><Link className="text-link" href={localizedPath("/contact")}>{language==="sw"?"Wasiliana nasi":"Contact us"}</Link></div>
        <div className="hero-foot"><span className="hero-foot-line" /><span>MATTHEW 28:19-20</span><span className="hero-foot-spacer" /><span>{language==="sw"?"TUMEJENGWA KATIKA KRISTO | TUMEJIKITA KATIKA NENO":"EST. IN CHRIST | ROOTED IN THE WORD"}</span></div>
      </div>
      <div className="hero-art"><Image src="/1.jpeg" alt={language==="sw"?"FPCT Ararat City Church":"FPCT Ararat City Church"} fill priority unoptimized sizes="(max-width: 680px) 100vw, 46vw" className="hero-photo" /><div className="hero-photo-shade" /><div className="hero-photo-caption"><span>FPCT ARARAT CITY CHURCH</span><span>SINGIDA | TANZANIA</span></div></div>
      <div className="hero-side-label">{language==="sw"?"MAISHA YA IMANI NA KUSUDI":"A LIFE OF FAITH & PURPOSE"}</div>
    </section>
    {homepageEvents.length > 0 ? <section className="home-activities section-wrap" aria-labelledby="home-activities-title">
      <div className="home-editorial-heading"><div><p className="home-editorial-kicker">{language==="sw"?"KANISA / MATUKIO":"CHURCH / ACTIVITIES"}</p><h2 id="home-activities-title">{language==="sw"?"Kinachoendelea kanisani":"What's happening at church"}</h2></div><Link href={localizedPath("/visit#church-calendar")}>{language==="sw"?"Kalenda ya kanisa":"Church calendar"}</Link></div>
      <div className="home-activities-list">{homepageEvents.map(item=><Link key={item.id} href={localizedPath("/visit#church-calendar")} className="home-activity-row"><span className="home-activity-date">{new Date(item.starts_at).toLocaleDateString(language==="sw"?"sw-TZ":"en-GB",{day:"numeric",month:"short"})}</span><strong>{item.title}</strong><span>{item.location || (language==="sw"?"Mahali patatangazwa":"Location to be announced")}</span></Link>)}</div>
    </section> : null}
    <section className="section-wrap home-welcome"><div className="section-kicker"><span>{t.aboutLabel}</span></div><div className="intro-grid"><h2>{t.aboutTitle}</h2><div className="intro-copy"><p>{t.aboutText}</p><div className="identity-note"><span className="note-mark">&ldquo;</span><div><small>{t.identityLabel}</small><p>{t.aboutNote}</p></div></div></div><div className="intro-image"><Image src="/2.jpeg" alt={language==="sw"?"Jumuiya ya FPCT Ararat City Church":"FPCT Ararat City Church community"} fill sizes="(max-width: 680px) 100vw, 30vw" /></div></div></section>
    <section className="home-pathways section-wrap"><div className="section-kicker"><span>{language==="sw"?"ENDELEA KUJIFAHAMISHA":"EXPLORE OUR CHURCH"}</span></div><div className="pathway-grid">
      {[{href:"/about",title:language==="sw"?"Kuhusu kanisa":"About the church",desc:language==="sw"?"Fahamu maono, dhamira na utambulisho wetu.":"Discover our vision, mission and identity."},{href:"/ministries",title:language==="sw"?"Huduma zetu":"Our services",desc:language==="sw"?"Jifunze namna tunavyowafikia, kuwajenga na kuwawezesha watu.":"See how we reach, build and empower people."},{href:"/resources",title:language==="sw"?"Rasilimali za Biblia":"Biblical resources",desc:language==="sw"?"Gundua makala, tafakari na mafundisho ya Biblia.":"Explore articles, devotionals and Bible teaching."}].map(item=><Link className="pathway-card" href={localizedPath(item.href)} key={item.href}><h2>{item.title}</h2><p>{item.desc}</p><b>{language==="sw"?"GUNDUA ZAIDI":"DISCOVER MORE"}</b></Link>)}
    </div></section>
    {homepageArticles.length>0 ? <section className="home-editorial section-wrap">
      <div className="home-editorial-heading"><div><p className="home-editorial-kicker">{language==="sw"?"RASILIMALI ZILIZOCHAGULIWA":"FEATURED RESOURCES"}</p><h2>{language==="sw"?"Rasilimali zilizochaguliwa":"Featured resources"}</h2></div><Link href={localizedPath("/resources")}>{language==="sw"?"Tazama rasilimali zote":"Explore all resources"}</Link></div>
      <div className="home-editorial-grid">
        {homepageArticles.length>0&&<section className="home-editorial-column" aria-labelledby="home-articles-title"><div className="home-editorial-column-heading"><h3 id="home-articles-title">{language==="sw"?"Makala na mafundisho":"From the library"}</h3><Link href={localizedPath("/resources")}>{language==="sw"?"Maktaba yote":"Full library"}</Link></div><ul>{homepageArticles.map(item=><li key={item.id}><Link href={localizedPath("/publications/"+encodeURIComponent(item.id))}><span className="home-editorial-card-image">{item.featured_image_url&&<Image src={item.featured_image_url} alt="" fill unoptimized sizes="(max-width: 600px) 100vw, 33vw" />}</span><span className="home-editorial-card-copy"><span>{publicationTypeLabel(item.content_type,language)} | {new Date(item.sermon_date).toLocaleDateString(language==="sw"?"sw-TZ":"en-GB",{day:"numeric",month:"short",year:"numeric"})}</span><strong>{language==="sw"?(item.title_sw||item.title):item.title}</strong><small>{item.scripture_reference||item.preacher}</small></span></Link></li>)}</ul></section>}
      </div>
    </section> : null}
    <section className="home-callout"><div className="section-wrap"><p>{language==="sw"?"KARIBU KANISANI":"YOU ARE WELCOME"}</p><h2>{language==="sw"?"Karibu kukua pamoja nasi.":"Come and grow with us."}</h2><Link className="button button-gold" href={localizedPath("/visit")}>{language==="sw"?"Panga ziara yako":"Plan your visit"}</Link></div></section>
  </main>;

  if(page==="about") return <main className="public-page">
    <section className="public-page-hero"><p>{t.aboutLabel}</p><h1>{t.aboutTitle}</h1><span>{t.location}</span></section>
    <section className="section-wrap public-section">
      <div className="intro-grid">
        <h2>{language==="sw"?"Utambulisho wetu":"Who we are"}</h2>
        <div className="intro-copy"><p>{t.aboutText}</p><div className="identity-note"><span className="note-mark">&ldquo;</span><div><small>{t.identityLabel}</small><p>{t.aboutNote}</p></div></div></div>
        <div className="intro-image"><Image src="/2.jpeg" alt={language==="sw"?"Jumuiya ya FPCT Ararat City Church":"FPCT Ararat City Church community"} fill sizes="(max-width: 680px) 100vw, 30vw"/></div>
      </div>
    </section>
    <section className="direction-section section-wrap">
      <div className="section-kicker"><span>{t.directionLabel}</span></div><h2 className="major-heading">{t.directionTitle}</h2>
      <div className="direction-grid"><article className="direction-card"><h3>{t.vision}</h3><p>{t.visionText}</p></article><article className="direction-card"><h3>{t.mission}</h3><p>{t.missionText}</p></article></div>
      <aside className="about-goal"><p>{t.goal}</p><span>{t.goalText}</span></aside>
    </section>
    <section className="approach-section"><div className="section-wrap">
      <div className="section-kicker light-kicker"><span>{t.philosophyLabel}</span></div>
      <div className="approach-heading"><div><h2>{t.philosophyTitle}</h2><p className="approach-intro">{t.philosophyIntro}</p></div><p>{language==="sw"?"WAFIKIE | WABADILISHE | WAWEZESHE":"REACH | TRANSFORM | EMPOWER"}</p></div>
      <div className="approach-grid"><article className="approach-card"><h3>{t.reach}</h3><p>{t.reachText}</p></article><article className="approach-card featured"><h3>{t.transform}</h3><p>{t.transformText}</p></article><article className="approach-card"><h3>{t.empower}</h3><p>{t.empowerText}</p></article></div>
    </div></section>
    <section className="scriptures-section"><div className="section-wrap">
      <div className="section-kicker light-kicker"><span>{t.scripturesLabel}</span></div>
      <div className="scriptures-heading"><div><span className="scripture-prelude">{language==="sw"?"NENO LINALOONGOZA NJIA YETU":"THE WORD THAT SHAPES OUR WAY"}</span><h2>{t.scripturesTitle}</h2></div></div>
      <div className="scripture-list">{t.scriptures.map(([reference,description])=><article key={reference}><div className="scripture-list-copy"><h3>{reference}</h3><p>{description}</p></div></article>)}</div>
    </div></section>
  </main>;

  if(page==="ministries") return <main className="public-page">
    <section className="public-page-hero"><p>{t.strategyLabel}</p><h1>{t.strategyTitle}</h1><span>{t.strategyIntro}</span></section>
    <section className="strategy-section section-wrap"><div className="section-kicker"><span>{t.strategyLabel}</span></div><div className="strategy-heading"><h2>{t.strategyTitle}</h2><p>{t.strategyIntro}</p></div><div className="strategy-grid"><article><div><h3>{t.evangelism}</h3><p>{t.evangelismText}</p></div></article><article><div><h3>{t.teaching}</h3><p>{t.teachingText}</p></div></article></div></section>
    <section className="pillars-section section-wrap"><div className="section-kicker"><span>{t.pillarsLabel}</span></div><div className="pillars-heading"><div><h2>{t.pillarsTitle}</h2><p>{t.pillarsIntro}</p></div><div className="pillars-aside">{language==="sw"?<>MWANADAMU<br/>KWA<br/><span>UKAMILIFU.</span></>:<>WHOLE<br/>PERSON<br/><span>MINISTRY.</span></>}</div></div><div className="pillars-grid">{[t.spiritual,t.physical,t.intellectual,t.emotional].map((name,i)=><article className="pillar" key={name}><div className="pillar-top"/><h3>{name}</h3><p>{[t.spiritualText,t.physicalText,t.intellectualText,t.emotionalText][i]}</p><div className="pillar-line"/></article>)}</div></section>
    <section className="ministry-participation-section">
      <div className="section-wrap ministry-participation-inner">
        <div>
          <p>{language==="sw"?"SHIRIKI KATIKA HUDUMA":"TAKE PART IN CHURCH LIFE"}</p>
          <h2>{language==="sw"?"Una moyo wa kutumikia?":"Would you like to get involved?"}</h2>
          <span>{language==="sw"?"Wasiliana na kanisa ili kupata taarifa sahihi kuhusu nafasi na shughuli za huduma zinazopatikana kwa sasa.":"Contact the church for current, confirmed ministry opportunities and ways to participate."}</span>
        </div>
        <Link href={localizedPath("/contact")}>{language==="sw"?"Wasiliana nasi":"Contact the church"}</Link>
      </div>
    </section>

  </main>;

  return <main className="public-page"><section className="public-page-hero"><p>{language==="sw"?"KUA KATIKA NENO":"GROW IN THE WORD"}</p><h1>{language==="sw"?"Maktaba ya rasilimali":"The resource library"}</h1><span>{language==="sw"?"Nyenzo za kujifunza kwa ukuaji wa kiroho na huduma.":"Books, documents and study materials for spiritual growth and ministry."}</span></section><PublicMediaLibrary language={language}/></main>;
}
