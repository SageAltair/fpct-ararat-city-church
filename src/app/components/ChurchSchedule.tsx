import { churchSchedule } from "@/shared/church-schedule";

export default function ChurchSchedule({ language = "sw" }: { language?: "sw" | "en" }) {
  const english = language === "en";
  return <section id="church-schedule" className="mb-16 border-t border-[#dfe3da] pt-8">
    <div className="mb-6 grid gap-3 md:grid-cols-[1fr_340px] md:items-end">
      <div><p className="text-[10px] uppercase tracking-[.2em] text-[#a18450]">00 / {english ? "WEEKLY GATHERINGS" : "MIKUTANO YA KILA WIKI"}</p>
        <h3 className="mt-2 font-serif text-3xl text-[#263b30]">{english ? "Our church schedule" : "Ratiba ya kanisa"}</h3></div>
      <p className="text-sm leading-7 text-[#6c766e]">{english ? "A weekly rhythm for worship, learning, prayer and fellowship." : "Ratiba ya kila wiki ya ibada, mafundisho, maombi na ushirika."}</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {churchSchedule.map((item, index) => <article key={item.day} className="rounded-2xl border border-[#e1e3dc] bg-white p-5">
        <div className="flex items-center justify-between gap-3"><span className="text-[10px] font-bold uppercase tracking-[.18em] text-[#a18450]">{String(index + 1).padStart(2, "0")}</span><span className="text-[10px] uppercase tracking-wider text-[#8a927f]">{english ? item.dayEn : item.day}</span></div>
        <h4 className="mt-5 font-serif text-2xl text-[#263b30]">{english ? item.titleEn : item.title}</h4>
        <p className="mt-3 text-sm font-medium leading-6 text-[#526b58]">{english ? item.timeEn : item.time}</p>
      </article>)}
    </div>
  </section>;
}
