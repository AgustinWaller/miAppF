import { LEAGUES, YEAR, isRegular } from "./season.js";

export function parseFixtureDay(input) {
  const value = String(input || "").trim();
  if (!value) return "";
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (parts) {
    const [, day, month, year] = parts;
    const date = new Date(Number(year), Number(month) - 1, Number(day));
    if (date.getFullYear() === Number(year) && date.getMonth() === Number(month) - 1 && date.getDate() === Number(day)) {
      return `${year}-${month}-${day}`;
    }
  }
  throw new Error("Ingresá un día válido con el formato DD/MM/AAAA.");
}

export function maskFixtureDay(value) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

export function scheduleFields(day, time, venue) {
  const dateIso = parseFixtureDay(day);
  if (!dateIso || !dateIso.startsWith(YEAR + "-")) throw new Error("Ingresá el día del partido de la temporada " + YEAR + ".");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time || "")) throw new Error("Ingresá la hora de Uruguay en formato HH:MM.");
  if (!venue?.trim() || venue.trim().length > 100) throw new Error("Ingresá la cancha (hasta 100 caracteres).");
  return { dateIso, time, venue: venue.trim() };
}

// Ambos órdenes del mismo cruce comparten un documento, incluso desde dos celulares.
export function fixtureId(division, round, home, away) {
  return [division, Number(round), ...[home, away].sort()].map(encodeURIComponent).join(":");
}

export function prepareFixtures({ division, round, day, time, venue, games, teams, matches, competition }) {
  if (!LEAGUES.includes(competition)) throw new Error("Elegí Apertura o Clausura.");
  matches = matches.filter(m => m.season === YEAR && isRegular(m) && m.competition === competition);
  const roundNumber = Number(round);
  if (!["A", "B"].includes(division) || !Number.isSafeInteger(roundNumber) || roundNumber < 1) {
    throw new Error("Ingresá un número de fecha mayor a cero.");
  }
  if (!games.length) throw new Error("Agregá al menos un partido.");
  const when = scheduleFields(day, time, venue);
  const teamIds = new Set(teams.map(team => team.id));
  const usedIds = new Set(matches.filter(match => Number(match.fechaNumero) === roundNumber)
    .map(match => fixtureId(division, roundNumber, match.localId, match.visitanteId)));
  const usedTeams = new Set(matches.filter(match => Number(match.fechaNumero) === roundNumber && match.deleted !== true)
    .flatMap(match => [match.localId, match.visitanteId]).filter(Boolean));
  return games.map(({ localId, visitanteId }, index) => {
    if (!teamIds.has(localId) || !teamIds.has(visitanteId) || localId === visitanteId) {
      throw new Error(`Elegí dos cuadros distintos de la división para el partido ${index + 1}.`);
    }
    const id = fixtureId(division, roundNumber, localId, visitanteId);
    if (usedIds.has(id)) throw new Error(`El cruce del partido ${index + 1} ya figura en esta fecha.`);
    if (usedTeams.has(localId) || usedTeams.has(visitanteId)) throw new Error(`Un equipo del partido ${index + 1} ya tiene un partido en esta fecha.`);
    usedIds.add(id);
    usedTeams.add(localId);
    usedTeams.add(visitanteId);
    return { id: [YEAR, competition, id].join(":"), data: { season: YEAR, competition, stage: "regular", divisionId: division, fechaNumero: roundNumber, ...when, localId, visitanteId, eventos: [], resultadoCargado: false } };
  });
}
