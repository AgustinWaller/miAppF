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
  throw new Error("Ingresá un día válido con el formato DD/MM/AAAA o dejalo a confirmar.");
}

export function maskFixtureDay(value) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
}

// Ambos órdenes del mismo cruce comparten un documento, incluso desde dos celulares.
export function fixtureId(division, round, home, away) {
  return [division, Number(round), ...[home, away].sort()].map(encodeURIComponent).join(":");
}

export function prepareFixtures({ division, round, day, games, teams, matches }) {
  const roundNumber = Number(round);
  if (!["A", "B"].includes(division) || !Number.isSafeInteger(roundNumber) || roundNumber < 1) {
    throw new Error("Ingresá un número de fecha mayor a cero.");
  }
  if (!games.length) throw new Error("Agregá al menos un partido.");
  const dateIso = parseFixtureDay(day);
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
    return { id, data: { divisionId: division, fechaNumero: roundNumber, dateIso, localId, visitanteId, eventos: [], resultadoCargado: false } };
  });
}
