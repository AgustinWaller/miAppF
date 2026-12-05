const MINUTE = 60000;

export function instant(value) {
  if (value?.toMillis) return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string") return Date.parse(value);
  return NaN;
}

export function phase(poll, now = Date.now()) {
  if (!poll || poll.abierto === false) return "cerrada";
  const start = instant(poll.abre), end = instant(poll.cierra);
  if (Number.isFinite(end) && now >= end) return "cerrada";
  if (!poll.abre?.toMillis || !poll.cierra?.toMillis || end <= start) return "sin horario";
  return now < start ? "programada" : "abierta";
}

export function displayTime(value) {
  const time = instant(value);
  if (!Number.isFinite(time)) return "";
  const iso = new Date(time - 180 * MINUTE).toISOString();
  return iso.slice(8,10) + "/" + iso.slice(5,7) + "/" + iso.slice(0,4) + " " + iso.slice(11,16);
}

export function parseTime(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(value.trim());
  if (match) {
    const [, day, month, year, hour, minute] = match;
    const date = new Date(Date.UTC(+year, +month-1, +day, +hour+3, +minute));
    if (displayTime(date) === value.trim()) return date;
  }
  throw new Error("Usá DD/MM/AAAA HH:MM, en hora de Uruguay.");
}

export function featuredPoll(polls) {
  return polls.find(p => phase(p) === "abierta") ||
    polls.filter(p => phase(p) === "programada").sort((a,b) => instant(a.abre)-instant(b.abre))[0] ||
    polls.filter(p => phase(p) === "cerrada").sort((a,b) => (instant(b.cerradoEn || b.cierra)||0)-(instant(a.cerradoEn || a.cierra)||0))[0] || null;
}
