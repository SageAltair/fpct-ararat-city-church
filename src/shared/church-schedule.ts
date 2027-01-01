export type ChurchScheduleItem = { day: string; dayEn: string; title: string; titleEn: string; time: string; timeEn: string; note?: string };

// Times are shown in both Tanzanian Swahili clock notation and the international clock.
export const churchSchedule: ChurchScheduleItem[] = [
  { day: "Jumatatu", dayEn: "Monday", title: "Ibada ya vijana", titleEn: "Youth service", time: "Saa 10:00–12:00 jioni · 4:00–6:00 PM", timeEn: "4:00–6:00 PM · saa 10:00–12:00 jioni" },
  { day: "Jumanne", dayEn: "Tuesday", title: "Ibada ya wanawake", titleEn: "Women's service", time: "Saa 10:00–12:00 jioni · 4:00–6:00 PM", timeEn: "4:00–6:00 PM · saa 10:00–12:00 jioni" },
  { day: "Jumatano", dayEn: "Wednesday", title: "Mafundisho ya Biblia", titleEn: "Bible study", time: "Saa 10:00–12:00 jioni · 4:00–6:00 PM", timeEn: "4:00–6:00 PM · saa 10:00–12:00 jioni" },
  { day: "Ijumaa", dayEn: "Friday", title: "Mafundisho na maombi", titleEn: "Bible teaching and prayer", time: "Saa 10:00–12:00 jioni · 4:00–6:00 PM", timeEn: "4:00–6:00 PM · saa 10:00–12:00 jioni" },
  { day: "Jumapili", dayEn: "Sunday", title: "Ibada ya Jumapili", titleEn: "Sunday worship service", time: "Saa 3:30 asubuhi · 9:30 AM", timeEn: "9:30 AM · saa 3:30 asubuhi" },
];
