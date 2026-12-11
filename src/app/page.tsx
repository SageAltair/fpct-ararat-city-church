"use client";

import Image from "next/image";
import { useState } from "react";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

type Language = "en" | "sw";

const content = {
  en: {
    location: "SINGIDA, TANZANIA",
    eyebrow: "A church for the whole of life",
    nav: ["About", "Vision & mission", "Our philosophy", "Ministry pillars", "Scriptures"],
    connect: "Explore our ministry",
    heroLine: ["Faith that reaches.", "Grace that transforms."],
    heroText: "We lead people to Christ, build lives through the Word of God, and empower people to live with purpose.",
    discover: "Discover our church",
    explore: "Explore our mission",
    motto: "REACH. TRANSFORM. EMPOWER.",
    aboutLabel: "ABOUT FPCT ARARAT CITY CHURCH",
    aboutTitle: "A church where faith becomes a way of life.",
    aboutText: "FPCT Ararat City Church (ACC) is a Christian church in Singida, Tanzania. We exist to lead people to Jesus Christ, build them through the Word of God, and equip them to live fulfilled and productive lives. Our ministry sees the whole person: spiritual, physical, intellectual, and emotional. We are committed to sharing the Gospel, nurturing disciples, serving people with love, and bringing meaningful transformation to families and communities.",
    aboutNote: "Our calling is bigger than a Sunday gathering. We want to see people know Christ, grow in His Word, and become a blessing wherever God has placed them.",
    directionLabel: "OUR STRATEGIC DIRECTION",
    directionTitle: "A clear calling. A whole-life mission.",
    vision: "Our vision",
    visionText: "To be a church that reaches many people with the Gospel of Jesus Christ and brings meaningful transformation into their lives by empowering them to attain holistic spiritual, physical, intellectual, and emotional well-being, for the glory of God.",
    mission: "Our mission",
    missionText: "To preach the Gospel of Jesus Christ, teach and equip people through the Word of God, make disciples of Christ, and serve them with love and practical action so that they may grow spiritually and attain well-being in every area of their lives.",
    goal: "Our overall goal",
    goalText: "To build a church capable of reaching, serving, and empowering people to find meaningful solutions to their needs and challenges in every area of life, ensuring that everyone has the opportunity to grow spiritually, physically, intellectually, and emotionally, and to live a purposeful, dignified, and productive life within society.",
    philosophyLabel: "OUR MINISTRY PHILOSOPHY",
    philosophyTitle: "Three movements. One purpose.",
    philosophyIntro: "This is the guiding philosophy behind every ministry of FPCT Ararat City Church.",
    reach: "Reach",
    reachText: "Reaching people with the Gospel of Jesus Christ without discrimination through personal evangelism, evangelistic meetings, community outreach, and various communication platforms. We desire everyone to have the opportunity to hear the Gospel, know Christ, and develop a personal relationship with God.",
    transform: "Transform",
    transformText: "Leading people into life transformation through the Word of God, the power of the Holy Spirit, and Christian discipleship. We aim to develop people with Christlike character, strong faith, wisdom, knowledge, and a mindset guided by the principles of God's Kingdom.",
    empower: "Empower",
    empowerText: "Empowering people to live purposeful, capable, and productive lives by equipping them to overcome life's challenges and utilize their gifts, talents, and available opportunities. This includes addressing their spiritual, physical, intellectual, and emotional needs so that they can experience better lives and become a blessing to their families and communities.",
    strategyLabel: "STRATEGIC APPROACH",
    strategyTitle: "How we put the mission into action.",
    strategyIntro: "We focus on two strategic approaches to fulfil our vision, mission, and ministry philosophy.",
    evangelism: "Evangelism and Outreach",
    evangelismText: "Reaching many people with the Gospel of Jesus Christ and leading them to salvation.",
    teaching: "Biblical Teaching and Discipleship",
    teachingText: "Building believers in the Word of God, teaching them the principles of God's Kingdom, and preparing them to grow spiritually and fulfil God's purpose for their lives.",
    pillarsLabel: "FOUR PILLARS OF HOLISTIC MINISTRY",
    pillarsTitle: "The whole person matters.",
    pillarsIntro: "Our ministry serves people across four connected dimensions of well-being.",
    spiritual: "Spiritual well-being",
    spiritualText: "Building a person in salvation, faith, prayer, the Word of God, and their relationship with God.",
    physical: "Physical well-being",
    physicalText: "Supporting progress in health, economic stability, practical skills, and the basic needs of life.",
    intellectual: "Intellectual well-being",
    intellectualText: "Developing education, knowledge, wisdom, creativity, and the ability to think and make decisions.",
    emotional: "Emotional well-being",
    emotionalText: "Supporting inner healing, healthy relationships, families, counselling, and emotional well-being.",
    scripturesLabel: "CORE SCRIPTURES",
    scripturesTitle: "Rooted in the Word.",
    scriptures: [
      ["3 John 1:2", "Whole-person well-being and flourishing in life."],
      ["Matthew 28:19–20", "Making disciples of all nations."],
      ["Luke 4:18–19", "Christ's ministry to the whole person."],
      ["Ephesians 4:11–13", "Equipping the saints for the work of ministry."],
      ["John 10:10", "Christ came to bring abundant life."],
      ["Matthew 5:14–16", "The church as the light of the world."],
      ["Acts 2:42–47", "A church growing spiritually and touching community life."]
    ],
    identityLabel: "OUR IDENTITY",
    identityTitle: "Who we are, in one statement.",
    identityText: "FPCT Ararat City Church is a church that leads people to Christ, builds them through the Word of God, and empowers them to live fulfilled and productive lives in every area.",
    commitmentLabel: "OUR COMMITMENT",
    commitmentTitle: "The kind of church we commit to be.",
    commitments: [
      "Reach people with the Gospel of Jesus Christ.",
      "Build people in the Word of God.",
      "Grow discipleship and spiritual maturity.",
      "Address the real needs of the human person.",
      "Strengthen families and contribute to thriving communities.",
      "Equip people to use their gifts and abilities to fulfil God's purpose.",
      "Become an instrument of positive transformation in society."
    ],
    successLabel: "OUR DEFINITION OF SUCCESS",
    successTitle: "More than attendance. A transformed life.",
    successText: "At FPCT Ararat City Church, success will not be measured only by the number of people who attend services. It will also be measured by the people who come to know Christ, grow in the Word of God, experience changes in character, become able to face life's challenges, and become a blessing to their families and communities.",
    successQuote: "We want to build a church that does not simply produce people who attend services, but disciples of Christ who are transformed by the Gospel and become agents of change in their families, communities, and nation.",
    conclusionLabel: "OUR CONVICTION",
    conclusionTitle: "Reached by the Gospel. Transformed by the Word. Empowered for purpose.",
    conclusionText: "FPCT Ararat City Church stands in the calling to preach Christ, build people in the Word of God, and bring visible transformation into human life. We reach people with the Gospel, transform them through God's Word and the power of the Holy Spirit, and empower them to live purposeful and productive lives.",
    footerLine: "A people reached by the Gospel. A people transformed by the Word. A people empowered for purpose.",
    footer: "FPCT Ararat City Church"
  },
  sw: {
    location: "SINGIDA, TANZANIA",
    eyebrow: "Kanisa kwa ajili ya maisha yote",
    nav: ["Kuhusu sisi", "Maono na dhamira", "Falsafa yetu", "Nguzo za huduma", "Maandiko"],
    connect: "Fahamu huduma zetu",
    heroLine: ["Imani inayowafikia.", "Neema inayobadilisha."],
    heroText: "Tunamfikisha mwanadamu kwa Kristo, tunamjenga katika Neno la Mungu, na kumwezesha kuishi maisha yenye kusudi.",
    discover: "Fahamu kanisa letu",
    explore: "Jifunze kuhusu dhamira",
    motto: "WAFIKIE. WABADILISHE. WAWEZESHE.",
    aboutLabel: "KUHUSU FPCT ARARAT CITY CHURCH",
    aboutTitle: "Kanisa ambalo imani inakuwa mtindo wa maisha.",
    aboutText: "FPCT Ararat City Church (ACC) ni kanisa la Kikristo lililopo Singida, Tanzania. Lengo letu ni kumfikisha mwanadamu kwa Yesu Kristo, kumjenga kupitia Neno la Mungu, na kumwezesha kuishi maisha yenye utimilifu na tija. Huduma yetu inamjali mwanadamu kwa ukamilifu: kiroho, kimwili, kiakili na kihisia. Tumejitoa kuhubiri Injili, kukuza wanafunzi wa Kristo, kuwahudumia watu kwa upendo, na kuleta mabadiliko yenye matokeo katika familia na jamii.",
    aboutNote: "Wito wetu ni mpana kuliko mkusanyiko wa Jumapili. Tunataka watu wamjue Kristo, wakue katika Neno lake, na wawe baraka popote Mungu alipowaweka.",
    directionLabel: "MWELEKEO WETU WA KIMKAKATI",
    directionTitle: "Wito ulio wazi. Dhamira inayomjali mwanadamu kwa ukamilifu.",
    vision: "Maono yetu",
    visionText: "Kuwa kanisa linalowafikia watu wengi kwa Injili ya Yesu Kristo na kuleta mabadiliko yenye matokeo katika maisha yao, kwa kuwawezesha kufikia ustawi kamili wa kiroho, kimwili, kiakili na kihisia, kwa utukufu wa Mungu.",
    mission: "Dhamira yetu",
    missionText: "Kuhubiri Injili ya Yesu Kristo, kuwafundisha na kuwajenga watu katika Neno la Mungu, kuwafanya wanafunzi wa Kristo, na kuwahudumia kwa upendo na kwa vitendo ili waweze kukua kiroho na kufikia ustawi katika kila eneo la maisha yao.",
    goal: "Lengo kuu",
    goalText: "Kujenga kanisa lenye uwezo wa kuwafikia, kuwahudumia na kuwawezesha watu kupata majibu ya mahitaji na changamoto zao katika nyanja zote za maisha, kwa kuhakikisha kwamba kila mtu anapata nafasi ya kukua kiroho, kimwili, kiakili na kihisia, na kuishi maisha yenye kusudi, heshima na tija katika jamii.",
    philosophyLabel: "FALSAFA YETU YA HUDUMA",
    philosophyTitle: "Hatua tatu. Kusudi moja.",
    philosophyIntro: "Hii ndiyo falsafa kuu inayoongoza huduma zote za FPCT Ararat City Church.",
    reach: "Wafikie",
    reachText: "Kuwafikia watu wengi kwa Injili ya Yesu Kristo bila ubaguzi, kupitia ushuhudiaji binafsi, mikutano ya injili, huduma za kijamii na njia mbalimbali za mawasiliano. Tunatamani kila mtu apate nafasi ya kuisikia Injili, kumjua Kristo na kuingia katika uhusiano binafsi na Mungu.",
    transform: "Wabadilishe",
    transformText: "Kuwaongoza watu katika mabadiliko ya maisha kupitia Neno la Mungu, nguvu za Roho Mtakatifu na uanafunzi wa Kikristo. Tunakusudia kujenga watu wenye tabia ya Kristo, imani imara, hekima, maarifa na mtazamo unaoongozwa na kanuni za Ufalme wa Mungu.",
    empower: "Wawezeshe",
    empowerText: "Kuwawezesha watu kuishi maisha yenye kusudi, uwezo na tija kwa kuwajengea uwezo wa kukabiliana na changamoto za maisha na kutumia vipawa, karama na fursa walizonazo. Hii itahusisha kuwahudumia katika mahitaji yao ya kiroho, kimwili, kiakili na kihisia ili waweze kuwa na maisha bora na kuwa baraka kwa familia na jamii.",
    strategyLabel: "MIKAKATI YA UTEKELEZAJI",
    strategyTitle: "Namna tunavyotekeleza dhamira yetu.",
    strategyIntro: "Ili kutekeleza maono, dhamira na falsafa yetu, tunazingatia mikakati mikuu miwili.",
    evangelism: "Uinjilisti na Ushuhudiaji",
    evangelismText: "Kuwafikia watu wengi kwa Injili ya Yesu Kristo na kuwaongoza katika wokovu.",
    teaching: "Mafundisho ya Neno la Mungu na Uanafunzi",
    teachingText: "Kuwajenga waamini katika Neno la Mungu, kuwafundisha kanuni za Ufalme wa Mungu na kuwaandaa kwa ajili ya kukua kiroho na kutimiza kusudi la Mungu katika maisha yao.",
    pillarsLabel: "NGUZO NNE ZA HUDUMA KAMILIFU",
    pillarsTitle: "Mwanadamu anahitaji kuhudumiwa kwa ukamilifu.",
    pillarsIntro: "Huduma zetu zitazingatia maeneo manne ya msingi yanayohusiana katika ustawi wa mwanadamu.",
    spiritual: "Ustawi wa Kiroho",
    spiritualText: "Kumjenga mwanadamu katika wokovu, imani, maombi, Neno la Mungu na uhusiano wake na Mungu.",
    physical: "Ustawi wa Kimwili",
    physicalText: "Kusaidia maendeleo ya afya, uchumi, ujuzi na mahitaji ya msingi ya maisha.",
    intellectual: "Ustawi wa Kiakili",
    intellectualText: "Kukuza elimu, maarifa, hekima, ubunifu na uwezo wa kufikiri na kufanya maamuzi.",
    emotional: "Ustawi wa Kihisia",
    emotionalText: "Kusaidia uponyaji wa majeraha ya ndani, mahusiano, familia, ushauri na ustawi wa kihisia.",
    scripturesLabel: "MAANDIKO YA MSINGI",
    scripturesTitle: "Tumejengwa katika Neno.",
    scriptures: [
      ["3 Yohana 1:2", "Ustawi wa mwanadamu katika maisha yake yote."],
      ["Mathayo 28:19–20", "Kuwafanya mataifa kuwa wanafunzi."],
      ["Luka 4:18–19", "Huduma ya Kristo kwa mwanadamu."],
      ["Waefeso 4:11–13", "Kuwakamilisha watakatifu kwa kazi ya huduma."],
      ["Yohana 10:10", "Kristo kuleta uzima tele."],
      ["Mathayo 5:14–16", "Kanisa kuwa nuru ya ulimwengu."],
      ["Matendo 2:42–47", "Kanisa linalokua kiroho na kugusa maisha ya jamii."]
    ],
    identityLabel: "UTAMBULISHO WETU",
    identityTitle: "Sisi ni nani kwa kauli moja.",
    identityText: "FPCT ARARAT CITY CHURCH ni kanisa linalomfikisha mwanadamu kwa Kristo, kumjenga katika Neno la Mungu na kumwezesha kuishi maisha yenye utimilifu na tija katika kila eneo la maisha.",
    commitmentLabel: "AHADI YETU",
    commitmentTitle: "Kanisa tunalojitoa kuwa.",
    commitments: [
      "Litawafikia watu kwa Injili ya Yesu Kristo.",
      "Litawajenga watu katika Neno la Mungu.",
      "Litakuza uanafunzi na ukuaji wa kiroho.",
      "Litagusa mahitaji halisi ya mwanadamu.",
      "Litakuza familia imara na jamii yenye ustawi.",
      "Litawawezesha watu kutumia vipawa na uwezo wao kutimiza kusudi la Mungu.",
      "Litakuwa chombo cha mabadiliko chanya katika jamii."
    ],
    successLabel: "MAANA YA MAFANIKIO YETU",
    successTitle: "Zaidi ya mahudhurio. Maisha yaliyobadilika.",
    successText: "Kwa FPCT Ararat City Church, mafanikio hayatapimwa kwa idadi ya watu wanaohudhuria ibada pekee, bali pia kwa idadi ya watu wanaomjua Kristo, wanaokua katika Neno la Mungu, wanaobadilika kitabia, wanaopata uwezo wa kukabiliana na changamoto za maisha na wanaokuwa baraka kwa familia na jamii zao.",
    successQuote: "Tunataka kujenga kanisa ambalo halizalishi waumini wanaokuja ibadani tu, bali wanafunzi wa Kristo wanaobadilishwa na Injili na kuwa mawakala wa mabadiliko katika familia, jamii na taifa.",
    conclusionLabel: "MSIMAMO WETU",
    conclusionTitle: "Wamefikiwa kwa Injili. Wamebadilishwa kwa Neno. Wamewezeshwa kwa kusudi.",
    conclusionText: "FPCT Ararat City Church inasimama katika wito wa kumhubiri Kristo, kuwajenga watu katika Neno la Mungu na kuleta mabadiliko yanayoonekana katika maisha ya mwanadamu. Tunawafikia watu kwa Injili, tunawabadilisha kwa Neno la Mungu na nguvu za Roho Mtakatifu, na tunawawezesha kuishi maisha yenye kusudi na tija.",
    footerLine: "Watu waliofikiwa na Injili. Watu waliobadilishwa na Neno. Watu waliowezeshwa kuishi kwa kusudi.",
    footer: "FPCT Ararat City Church"
  }
} as const;

export default function HomePage() {
  const [language, setLanguage] = useState<Language>("en");
  const [menuOpen, setMenuOpen] = useState(false);
  const t = content[language];

  return (
    <main>
      <div className="announcement">
        <span className="announcement-dot" />
        <span>{t.eyebrow}</span>
        <span className="announcement-motto">{t.motto}</span>
      </div>

      <header className="site-header">
        <a className="brand" href="#top" aria-label="FPCT Ararat City Church home">
          <span className="brand-mark"><Image src={`${basePath}/assets/brand/fpct-logo.jpg`} alt="FPCT logo" width={76} height={58} priority /></span>
          <span className="brand-name"><strong>ARARAT CITY</strong><small>CHURCH · FPCT</small><small className="brand-location">SINGIDA, TANZANIA</small></span>
        </a>
        <button type="button" className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label="Toggle navigation"><span /><span /></button>
        <nav className={menuOpen ? "main-nav is-open" : "main-nav"} aria-label="Main navigation">
          <a href="#about" onClick={() => setMenuOpen(false)}>{t.nav[0]}</a>
          <a href="#direction" onClick={() => setMenuOpen(false)}>{t.nav[1]}</a>
          <a href="#philosophy" onClick={() => setMenuOpen(false)}>{t.nav[2]}</a>
          <a href="#pillars" onClick={() => setMenuOpen(false)}>{t.nav[3]}</a>
          <a href="#scriptures" onClick={() => setMenuOpen(false)}>{t.nav[4]}</a>
          <div className="nav-actions">
            <div className="language-switch" aria-label="Choose language">
              <button type="button" aria-pressed={language === "en"} className={language === "en" ? "active" : ""} onClick={() => setLanguage("en")}>EN</button>
              <span />
              <button type="button" aria-pressed={language === "sw"} className={language === "sw" ? "active" : ""} onClick={() => setLanguage("sw")}>SW</button>
            </div>
          </div>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-grain" /><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
        <div className="hero-content">
          <div className="overline"><span className="overline-rule" /> {t.location}</div>
          <h1><span>{t.heroLine[0]}</span><span className="accent-line">{t.heroLine[1]}</span></h1>
          <p className="hero-description">{t.heroText}</p>
          <div className="hero-actions">
            <a className="button button-light" href="#about">{t.discover}</a>
            <a className="text-link" href="#direction">{t.explore}</a>
          </div>
          <div className="hero-foot"><span className="hero-foot-line" /><span>MATTHEW 28:19–20</span><span className="hero-foot-spacer" /><span>EST. IN CHRIST · ROOTED IN THE WORD</span></div>
        </div>
        <div className="hero-art"><Image src={`${basePath}/1.jpeg`} alt="Portrait photograph shared for the FPCT Ararat City Church website" fill priority unoptimized sizes="(max-width: 680px) 100vw, 46vw" className="hero-photo" /><div className="hero-photo-shade" /><div className="hero-photo-caption"><span>FPCT ARARAT CITY CHURCH</span><span>SINGIDA · TANZANIA</span></div></div>
        <div className="hero-side-label">A LIFE OF FAITH & PURPOSE</div>
      </section>

      <section className="intro-section section-wrap" id="about">
        <div className="section-kicker"><span>01</span><span>{t.aboutLabel}</span></div>
        <div className="intro-grid"><h2>{t.aboutTitle}</h2><div className="intro-copy"><p>{t.aboutText}</p><div className="identity-note"><span className="note-mark">“</span><div><small>{t.identityLabel}</small><p>{t.aboutNote}</p></div></div></div><div className="intro-image"><Image src={`${basePath}/2.jpeg`} alt="A photograph from the FPCT Ararat City Church image collection" fill sizes="(max-width: 680px) 100vw, 30vw" /></div></div>
      </section>

      <section className="direction-section section-wrap" id="direction">
        <div className="section-kicker"><span>02</span><span>{t.directionLabel}</span></div>
        <h2 className="major-heading">{t.directionTitle}</h2>
        <div className="direction-grid">
          <article className="direction-card"><span className="card-number">01 / VISION</span><h3>{t.vision}</h3><p>{t.visionText}</p></article>
          <article className="direction-card"><span className="card-number">02 / MISSION</span><h3>{t.mission}</h3><p>{t.missionText}</p></article>
          <article className="direction-card direction-goal"><span className="card-number">03 / OVERALL GOAL</span><h3>{t.goal}</h3><p>{t.goalText}</p></article>
        </div>
      </section>

      <section className="approach-section" id="philosophy">
        <div className="section-wrap">
          <div className="section-kicker light-kicker"><span>03</span><span>{t.philosophyLabel}</span></div>
          <div className="approach-heading"><div><h2>{t.philosophyTitle}</h2><p className="approach-intro">{t.philosophyIntro}</p></div><p>REACH · TRANSFORM · EMPOWER</p></div>
          <div className="approach-grid">
            <article className="approach-card"><span className="card-number">01 / REACH</span><h3>{t.reach}</h3><p>{t.reachText}</p><span className="card-bottom">THE GOSPEL FOR EVERYONE</span></article>
            <article className="approach-card featured"><span className="card-number">02 / TRANSFORM</span><h3>{t.transform}</h3><p>{t.transformText}</p><span className="card-bottom">LIVES FORMED BY THE WORD</span></article>
            <article className="approach-card"><span className="card-number">03 / EMPOWER</span><h3>{t.empower}</h3><p>{t.empowerText}</p><span className="card-bottom">PURPOSE PUT INTO ACTION</span></article>
          </div>
        </div>
      </section>

      <section className="strategy-section section-wrap" id="strategy">
        <div className="section-kicker"><span>04</span><span>{t.strategyLabel}</span></div>
        <div className="strategy-heading"><h2>{t.strategyTitle}</h2><p>{t.strategyIntro}</p></div>
        <div className="strategy-grid">
          <article><span>01</span><div><h3>{t.evangelism}</h3><p>{t.evangelismText}</p></div></article>
          <article><span>02</span><div><h3>{t.teaching}</h3><p>{t.teachingText}</p></div></article>
        </div>
      </section>

      <section className="pillars-section section-wrap" id="pillars">
        <div className="section-kicker"><span>05</span><span>{t.pillarsLabel}</span></div>
        <div className="pillars-heading"><div><h2>{t.pillarsTitle}</h2><p>{t.pillarsIntro}</p></div><div className="pillars-aside">WHOLE<br />PERSON<br /><span>MINISTRY.</span></div></div>
        <div className="pillars-grid">
          {[t.spiritual, t.physical, t.intellectual, t.emotional].map((name, index) => {
            const descriptions = [t.spiritualText, t.physicalText, t.intellectualText, t.emotionalText];
            return <article className="pillar" key={name}><div className="pillar-top"><span>0{index + 1}</span></div><h3>{name}</h3><p>{descriptions[index]}</p><div className="pillar-line" /></article>;
          })}
        </div>
      </section>

      <section className="scriptures-section" id="scriptures">
        <div className="section-wrap">
          <div className="section-kicker light-kicker"><span>06</span><span>{t.scripturesLabel}</span></div>
          <div className="scriptures-heading"><div><span className="scripture-prelude">{language === "en" ? "THE WORD THAT SHAPES OUR WAY" : "NENO LINALOONGOZA NJIA YETU"}</span><h2>{t.scripturesTitle}</h2></div><p>{language === "en" ? "OUR FOUNDATION · OUR GUIDE · OUR MESSAGE" : "MSINGI WETU · MWONGOZO WETU · UJUMBE WETU"}</p></div>
          <div className="scripture-feature"><div className="scripture-feature-art" aria-hidden="true"><span className="scripture-feature-word">FOUNDATION</span><strong>3 JOHN<br />1:2</strong><small>WHOLE-LIFE FLOURISHING</small></div><div className="scripture-feature-copy"><span className="scripture-index">01 / OUR FOUNDATION</span><h3>{t.scriptures[0][0]}</h3><p>{t.scriptures[0][1]}</p><span className="scripture-reference-note">{language === "en" ? "A prayer for a life that flourishes in every dimension." : "Ombi la maisha yanayostawi katika kila eneo."}</span></div></div>
          <div className="scripture-library"><div className="scripture-library-heading"><span>{language === "en" ? "THE SCRIPTURES THAT GUIDE US" : "MAANDIKO YANAYOTUONGOZA"}</span><span>02 — 07</span></div><div className="scripture-list">{t.scriptures.slice(1).map(([reference, description], index) => <article key={reference}><span className="scripture-list-number">0{index + 2}</span><div className="scripture-list-copy"><h3>{reference}</h3><p>{description}</p></div><span className="scripture-list-context">{language === "en" ? "FOUNDATION" : "MSINGI"}</span></article>)}</div></div>
        </div>
      </section>

      <section className="identity-section section-wrap" id="identity">
        <div className="section-kicker"><span>07</span><span>{t.identityLabel}</span></div>
        <div className="identity-statement"><span className="identity-quote">“</span><div><h2>{t.identityTitle}</h2><p>{t.identityText}</p></div></div>
      </section>

      <section className="commitment-section">
        <div className="section-wrap commitment-inner">
          <div><div className="section-kicker light-kicker"><span>08</span><span>{t.commitmentLabel}</span></div><h2>{t.commitmentTitle}</h2></div>
          <ul>{t.commitments.map((item, index) => <li key={item}><span>0{index + 1}</span>{item}</li>)}</ul>
        </div>
      </section>

      <section className="success-section section-wrap" id="success">
        <div className="section-kicker"><span>09</span><span>{t.successLabel}</span></div>
        <div className="success-grid"><h2>{t.successTitle}</h2><div><p>{t.successText}</p><blockquote>{t.successQuote}</blockquote></div></div>
      </section>

      <section className="connect-section" id="connect">
        <div className="connect-pattern" />
        <div className="section-wrap connect-inner"><div><span className="connect-eyebrow">{t.conclusionLabel}</span><h2>{t.conclusionTitle}</h2><p>{t.conclusionText}</p></div><a className="button button-gold" href="#philosophy">{t.connect}</a></div>
      </section>

      <footer className="site-footer">
        <div className="footer-top">
          <a className="brand footer-brand" href="#top"><span className="brand-mark"><Image src={`${basePath}/assets/brand/fpct-logo.jpg`} alt="FPCT logo" width={68} height={52} /></span><span className="brand-name"><strong>ARARAT CITY</strong><small>CHURCH · FPCT</small><small className="brand-location">SINGIDA, TANZANIA</small></span></a>
          <p>{t.footerLine}</p><a className="back-top" href="#top">BACK TO TOP</a>
        </div>
        <div className="footer-bottom"><span>© {2026} {t.footer}</span><span>{t.motto}</span><span>{t.location}</span></div>
      </footer>
    </main>
  );
}
