// src/services/matches.js
import { db } from "./firebase";
import {
  collection,
  doc,
  getDocs, query, where,
  serverTimestamp,
  onSnapshot,
  runTransaction,
} from "firebase/firestore";
import { finished, YEAR, tieBreak, isRegular } from "../utils/season";
import { scheduleFields, prepareFixtures } from "../utils/fixture";

export function normalizeMatch(raw, id) {
  const r = { ...raw, id };
  const dateIso = r.scheduledAt ? r.dateIso || null : r.dateIso || r.date_iso || r.fechaCalendario || r.fecha || null;
  const divisionId = r.divisionId || r.divisionalId || r.division || null;
  const localId = r.localId || r.local || r.homeId || r.home || "";
  const visitanteId = r.visitanteId || r.visitante || r.awayId || r.away || "";
  const localName = r.localName || r.local || r.homeName || "";
  const visitanteName = r.visitanteName || r.visitante || r.awayName || "";
  const rawGolesLocal = r.golesLocal ?? r.gl;
  const rawGolesVisitante = r.golesVisitante ?? r.gv;
  const parsedGolesLocal = rawGolesLocal === "" || rawGolesLocal == null ? null : Number(rawGolesLocal);
  const parsedGolesVisitante = rawGolesVisitante === "" || rawGolesVisitante == null ? null : Number(rawGolesVisitante);
  const hasResult = typeof r.resultadoCargado === "boolean"
    ? r.resultadoCargado
    : Number.isInteger(parsedGolesLocal) && Number.isInteger(parsedGolesVisitante);
  const golesLocal = hasResult ? parsedGolesLocal : null;
  const golesVisitante = hasResult ? parsedGolesVisitante : null;
  const eventos = Array.isArray(r.eventos) ? r.eventos : [];
  const fechaNumero = r.fechaNumero ?? r.round ?? r.fecha_numero ?? null;
  return {
    ...r,
    divisionId,
    dateIso,
    localId,
    visitanteId,
    localName,
    visitanteName,
    golesLocal,
    golesVisitante,
    hasResult,
    resultUpdatedAt: r.resultUpdatedAt || null,
    resultUpdatedBy: r.resultUpdatedBy || null,
    resultUpdatedByName: r.resultUpdatedByName || "",
    eventos,
    fechaNumero,
  };
}

const normalizeTeamId = (value) => String(value || "").trim().toLowerCase();

function resultSignature(match) {
  const fields = [match.localId, match.visitanteId, match.hasResult, match.enJuego === true, match.golesLocal, match.golesVisitante, match.resultUpdatedAt, match.extraTime, match.penalties, match.eventos];
  // Los eventos pueden llegar con sus campos en distinto orden desde la caché.
  return JSON.stringify(fields, (_, value) => {
    if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
}

export async function updateMatchResult(
  matchId,
  { golesLocal, golesVisitante, localId, visitanteId, eventos = [], jugadores = [], original, enJuego = false, extraTime = false, penalties = null },
  user
) {
  if (!matchId) throw new Error("Falta identificar el partido.");
  if (!user?.uid) throw new Error("Iniciá sesión para cargar resultados.");
  const home = Number(golesLocal);
  const away = Number(golesVisitante);
  if (
    !Number.isInteger(home) ||
    !Number.isInteger(away) ||
    home < 0 ||
    away < 0 ||
    home > 50 ||
    away > 50
  ) {
    throw new Error("Ingresá goles enteros entre 0 y 50.");
  }

  const goalEvents = (Array.isArray(eventos) ? eventos : []).filter((event) =>
    String(event?.tipo || event?.type || "").toLowerCase().includes("gol")
  );
  if (goalEvents.length !== home + away || goalEvents.filter(event => event.golLocal === true).length !== home) {
    throw new Error("La cantidad de goleadores debe coincidir con los goles del marcador.");
  }
  const playersById = new Map(jugadores.map((player) => [String(player.id), player]));
  for (const event of goalEvents) {
    const isHomeGoal = event.golLocal === true;
    const isAwayGoal = event.golVisitante === true;
    if (isHomeGoal === isAwayGoal) {
      throw new Error("Indicá si cada gol lo hizo el equipo local o el visitante.");
    }
    if (event.autogol != null && typeof event.autogol !== "boolean") {
      throw new Error("El tipo de gol indicado no es válido.");
    }
    const player = playersById.get(String(event.jugadorId || ""));
    const expectedTeamId = isHomeGoal
      ? (event.autogol === true ? visitanteId : localId)
      : (event.autogol === true ? localId : visitanteId);
    if (!player || normalizeTeamId(player.teamId) !== normalizeTeamId(expectedTeamId)) {
      throw new Error(event.autogol === true
        ? "En un autogol, elegí al jugador del equipo que marcó en su propio arco."
        : "Cada goleador debe pertenecer al equipo al que se le asignó el gol.");
    }
  }

  if (!original || original.id !== matchId) throw new Error("Volvé a abrir el partido antes de guardar.");
  const ref = doc(db, "matches", String(matchId));
  await runTransaction(db, async transaction => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("Este partido ya no está en el calendario.");
    const current = normalizeMatch(snap.data(), snap.id);
    if (current.deleted === true) throw new Error("Este partido fue eliminado. Actualizá la lista.");
    if (resultSignature(original) !== resultSignature(current)) {
      const error = new Error("Otra persona actualizó este partido. Revisá la última carga antes de corregirla.");
      error.latestMatch = current;
      throw error;
    }
    if (enJuego && finished(current) && isRegular(current)) {
      const calendar = await transaction.get(roundCalendar(current));
      if (calendar.data()?.pollId) throw new Error("La fecha ya tiene votación. No se puede volver a poner en juego.");
    }
    transaction.update(ref, {
      golesLocal: home, golesVisitante: away, eventos, resultadoCargado: true, enJuego,
      ...tieBreak(current, home, away, enJuego, extraTime, penalties),
      resultUpdatedAt: serverTimestamp(), resultUpdatedBy: user.uid,
      resultUpdatedByName: user.displayName || "Corresponsal",
    });
  });
}

function roundCalendar(m) {
  return doc(db, "fixtureCalendars", [m.season,m.competition,m.divisionId,m.fechaNumero].join(":"));
}

export function listenMatch(id, onChange, onError) {
  return onSnapshot(doc(db,"matches",id), snap => {
    onChange(snap.exists() && !snap.data().deleted ? normalizeMatch(snap.data(),snap.id) : null);
  }, onError);
}

const seasonMatches = () => query(collection(db, "matches"),where("season","==",YEAR));

function divisionMatches(snap, divisionId, order = "asc") {
  const all = snap.docs.map(d => normalizeMatch(d.data(), d.id));
  const filtered = all.filter(m => m.deleted !== true && m.season === YEAR && (!divisionId || m.divisionId === divisionId));
  return filtered.sort((a, b) => String(a.dateIso).localeCompare(String(b.dateIso)) * (order === "desc" ? -1 : 1));
}

export async function getMatchesByDivision(divisionId = "A", { order = "asc" } = {}) {
  return divisionMatches(await getDocs(seasonMatches()), divisionId, order);
}

export function listenMatchesByDivision(division, onMatches, onError) {
  return onSnapshot(seasonMatches(), snap => onMatches(divisionMatches(snap, division)), onError);
}

export async function createRoundMatches(draft, user) {
  if (!user?.uid) throw new Error("Iniciá sesión para programar partidos.");
  const latestMatches = (await getMatchesByDivision(draft.division)).filter(m => isRegular(m) && m.competition === draft.competition);
  const fixtures = prepareFixtures({ ...draft, matches: latestMatches });
  const calendarRef = doc(db, "fixtureCalendars", `${YEAR}:${draft.competition}:${draft.division}:${Number(draft.round)}`);
  await runTransaction(db, async transaction => {
    const refs = fixtures.map(item => doc(db, "matches", item.id));
    const [calendar, ...existing] = await Promise.all([transaction.get(calendarRef), ...refs.map(ref => transaction.get(ref))]);
    if (existing.some(snap => snap.exists() && snap.data().deleted !== true)) throw new Error("Uno de los cruces ya fue publicado. Revisá los partidos de la fecha.");
    if (calendar.data()?.pollId) throw new Error("Esta fecha ya tiene votación. No se pueden agregar partidos.");
    const slots = { ...(calendar.data()?.slots || {}) };
    latestMatches.filter(match => Number(match.fechaNumero) === Number(draft.round)).forEach(match => {
      if (match.localId && !slots[match.localId]) slots[match.localId] = match.id;
      if (match.visitanteId && !slots[match.visitanteId]) slots[match.visitanteId] = match.id;
    });
    for (const fixture of fixtures) {
      const { localId, visitanteId } = fixture.data;
      if (slots[localId] || slots[visitanteId]) throw new Error("Uno de los equipos ya fue programado en esta fecha. Actualizá la lista.");
      slots[localId] = fixture.id; slots[visitanteId] = fixture.id;
    }
    transaction.set(calendarRef, { slots, updatedBy: user.uid, updatedAt: serverTimestamp() });
    fixtures.forEach((fixture, index) => transaction.set(refs[index], {
      ...fixture.data, scheduledBy: user.uid, scheduledAt: serverTimestamp(),
    }));
  });
}

// Conserva el documento y sus comentarios para poder auditar el cambio.
export async function removeMatch(match, user) {
  if (!match?.id || !user?.uid) throw new Error("Iniciá sesión y elegí un partido.");
  const ref = doc(db, "matches", String(match.id));
  await runTransaction(db, async transaction => {
    const snap = await transaction.get(ref);
    if (!snap.exists() || snap.data().deleted === true) throw new Error("El partido ya fue eliminado.");
    const current = normalizeMatch(snap.data(), snap.id);
    if (resultSignature(match) !== resultSignature(current)) throw new Error("El partido cambió. Actualizá la lista antes de eliminarlo.");
    const round = Number(current.fechaNumero);
    const calendarRef = isRegular(current) && ["A", "B"].includes(current.divisionId) && Number.isSafeInteger(round) && round > 0
      ? doc(db, "fixtureCalendars", `${current.season}:${current.competition}:${current.divisionId}:${round}`) : null;
    const calendar = calendarRef ? await transaction.get(calendarRef) : null;
    if (calendar?.exists()) {
      const pollId = calendar.data().pollId;
      if (pollId) {
        const pollRef = doc(db,"votacion",pollId);
        const bookRef = doc(db,"pollCalendars",current.divisionId);
        const [poll,book] = await Promise.all([transaction.get(pollRef),transaction.get(bookRef)]);
        if (poll.exists()) transaction.update(pollRef,{
          abierto:false, cancelada:true, cerradoEn:serverTimestamp(), avisoPendiente:false,
          updatedBy:user.uid, revision:(poll.data().revision || 0)+1,
        });
        transaction.set(bookRef,{slots:(book.data()?.slots || []).filter(s=>s.id!==pollId)});
      }
      const slots = { ...(calendar.data().slots || {}) };
      for (const teamId of [current.localId, current.visitanteId]) if (slots[teamId] === match.id) delete slots[teamId];
      transaction.set(calendarRef, { slots, updatedBy: user.uid, updatedAt: serverTimestamp() });
    }
    transaction.update(ref, { deleted: true, deletedAt: serverTimestamp(), deletedBy: user.uid });
  });
}

export async function changeMatchDay(match, day, time, venue, user) {
  if (!user?.uid) throw new Error("Iniciá sesión para cambiar el día.");
  const when = scheduleFields(day, time, venue);
  const ref = doc(db, "matches", match.id);
  await runTransaction(db, async transaction => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("Este partido ya no está en el calendario.");
    const current = normalizeMatch(snap.data(), snap.id);
    if (current.deleted || current.hasResult || ["dateIso","time","venue","localId","visitanteId"].some(k => current[k] !== match[k])) {
      throw new Error("El partido cambió. Volvé a abrirlo para revisar el día y el resultado.");
    }
    transaction.update(ref, { ...when, scheduledBy: user.uid, scheduledAt: serverTimestamp() });
  });
}
