import { churchSchedule } from "@/shared/church-schedule";

export default function ChurchSchedule({ language = "sw" }: { language?: "sw" | "en" }) {
  const english = language === "en";
  return <section id="church-schedule" className="church-weekly-schedule mb-16 border-t border-[var(--fpct-public-border)] pt-8">
    <div className="mb-7 grid gap-3 md:grid-cols-[1fr_340px] md:items-end">
      <div><p className="text-[10px] uppercase tracking-[.2em] text-[var(--fpct-public-accent)]">{english ? "WEEKLY GATHERINGS" : "MIKUTANO YA KILA WIKI"}</p>
        <h3 className="mt-2 font-serif text-3xl text-[var(--fpct-public-heading)]">{english ? "A rhythm of worship & fellowship" : "Ratiba ya ibada na ushirika"}</h3></div>
      <p className="text-sm leading-7 text-[var(--fpct-public-muted)]">{english ? "Join us through the week for worship, Bible teaching, prayer and fellowship." : "Karibu tushirikiane katika ibada, mafundisho ya Biblia, maombi na ushirika."}</p>
    </div>
    <div className="church-weekly-grid">
      {churchSchedule.map(item => <article key={item.day} className="church-weekly-item">
        <span className="church-weekly-day">{english ? item.dayEn : item.day}</span>
        <h4>{english ? item.titleEn : item.title}</h4>
        <p>{english ? item.timeEn : item.time}</p>
      </article>)}
    </div>
  </section>;
}
