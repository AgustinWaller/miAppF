import { YEAR, LEAGUES, isRegular, finished } from "../utils/season";
import { getMatchesByDivision } from "./matches";
import { collection, doc, query, where, getDocs, onSnapshot, runTransaction, serverTimestamp, increment, Timestamp } from "firebase/firestore";
import { featuredPoll, instant, phase } from "../utils/pollWindow";
import { auth, db } from "./firebase";

/** Votaciones abiertas de una división, ordenadas por fecha de cierre */
export async function getOpenVotacionesByDivision(divisionId = "A") {
  try {
    // Evitar índices compuestos: traemos por división o todo y filtramos
    const base = query(collection(db, "votacion"), where("divisionId", "==", divisionId));
    const snap = await getDocs(base);
    const docs = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    return docs.filter(v => v.season===YEAR && !v.cancelada && phase(v) === "abierta");
  } catch (e) {
    console.error("getOpenVotacionesByDivision error:", e);
    return [];
  }
}

// El reloj también cambia el estado cuando no hay escrituras en Firestore.
export function listenPolls(division, cb, onError) {
  let timer, rows = [], stopped = false;
  const emit = () => {
    if (stopped) return;
    clearTimeout(timer);
    cb([...rows]);
    const now = Date.now();
    const boundaries = rows.filter(p => p.abierto === true).flatMap(p => [instant(p.abre), instant(p.cierra)]).filter(t => t > now);
    if (boundaries.length) timer = setTimeout(emit, Math.min(2147483647, Math.min(...boundaries) - now + 1));
  };
  const unsubscribe = onSnapshot(query(collection(db, "votacion"), where("divisionId", "==", division)), snap => {
    rows = snap.docs.map(d => ({ ...d.data(), id: d.id })).filter(p=>p.season===YEAR && !p.cancelada);
    emit();
  }, onError);
  return () => { stopped = true; clearTimeout(timer); unsubscribe(); };
}

export function listenFeaturedPoll(division, cb, onError) {
  return listenPolls(division, rows => {
    const poll = featuredPoll(rows);
    cb(poll ? { ...poll, phase: phase(poll) } : null);
  }, onError);
}

export function listenOpenVotacionByDivision(division, cb, onError) {
  return listenFeaturedPoll(division, poll => cb(poll?.phase === "abierta" ? poll : null), onError);
}

export async function savePollWindow({ division, competition, round, existing, start, end, close = false }) {
  if (!["A","B"].includes(division) || !Number.isSafeInteger(round) || round < 1) throw new Error("Elegí una fecha de la división.");
  if (!close && (!start || !end || end <= start || end <= new Date())) throw new Error("El cierre debe ser posterior a la apertura y estar en el futuro.");
  if (!LEAGUES.includes(competition)) throw new Error("Elegí Apertura o Clausura.");
  const fixture = doc(db,"fixtureCalendars",[YEAR,competition,division,round].join(":"));
  const id = existing?.id || doc(collection(db,"votacion")).id;
  const matches = close ? [] : (await getMatchesByDivision(division)).filter(m=>isRegular(m) && m.competition===competition && m.fechaNumero===round);
  if (!close && (!matches.length || !matches.every(finished))) throw new Error("Primero finalizá todos los partidos de la fecha.");
  const ref = doc(db, "votacion", id);
  const calendar = doc(db, "pollCalendars", division);
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Iniciá sesión para gestionar la votación.");
  return runTransaction(db, async tx => {
    const [snap, book, schedule, ...checked] = await Promise.all([tx.get(ref), tx.get(calendar), tx.get(fixture),...matches.map(m=>tx.get(doc(db,"matches",m.id)))]);
    const data = schedule.data();
    const ids = new Set(Object.values(data?.slots || {}));
    if (!data || (data.pollId || null) !== (existing?.id || null) || (!close && (ids.size!==matches.length || matches.some(m=>!ids.has(m.id))))) {
      throw new Error("El calendario cambió. Volvé a seleccionar la fecha.");
    }
    if (!checked.every(m=>m.exists() && !m.data().deleted && finished(m.data()))) throw new Error("La fecha cambió. Revisá los resultados.");
    const current = snap.data();
    if (snap.exists() !== Boolean(existing) || (current?.revision || 0) !== (existing?.revision || 0)) throw new Error("Otra persona cambió esta votación. Volvé a seleccionarla.");
    if (current?.cancelada || current?.cerradoEn || (current?.revision && phase(current) === "cerrada")) throw new Error("La votación ya terminó.");
    const revision = (current?.revision || 0) + 1;
    const slots = (book.data()?.slots || []).filter(s => s.id !== id && instant(s.end) > Date.now());
    if (close) {
      if (!current) throw new Error("No hay votación para cerrar.");
      tx.update(ref, { abierto: false, cerradoEn: serverTimestamp(), notificarEn: serverTimestamp(), avisoPendiente: true, revision, updatedBy: uid });
    } else {
      if (slots.some(s => instant(s.start) < end.getTime() && instant(s.end) > start.getTime())) throw new Error("El horario se superpone con otra fecha de esta división.");
      const abre = Timestamp.fromDate(start), cierra = Timestamp.fromDate(end);
      slots.push({ id, start: abre, end: cierra });
      tx.update(fixture,{pollId:id,updatedAt:serverTimestamp(),updatedBy:uid});
      tx.set(ref, { season:YEAR, calendarId:fixture.id, competition, matchIds:matches.map(m=>m.id), divisionId: division, fechaNumero: round, abre, cierra, abierto: true, notificarEn: cierra, avisoPendiente: true, revision, updatedBy: uid }, { merge: true });
    }
    tx.set(calendar, { slots });
  });
}

/** Listener (RT) de los votos de una votación. Devuelve unsubscribe. */
export function listenVotesForVotacion(votacionId, cb, onError) {
  if (!votacionId) return () => {};
  const votesCol = collection(db, "votacion", String(votacionId), "totals");
  return onSnapshot(votesCol, (snap) => {
    cb(snap.docs.map(d => ({ jugadorId:d.id, count:d.data().count })));
  }, (err) => {
    console.error("listenVotesForVotacion error:", err);
    if (onError) onError(err);
    else cb([]);
  });
}

/** Estado del voto propio sin descargar los votos de toda la fecha. */
export function listenBallot(pollId, uid, cb, onError) {
  return onSnapshot(doc(db, "votacion", pollId, "votes", uid), snap=>cb(snap.data() || null), onError);
}

export function listenMyVote(votacionId, uid, cb, onError) {
  return onSnapshot(doc(db, "votacion", String(votacionId), "votes", uid), snap => cb(snap.exists()), onError);
}

export async function voteForPlayer(pollId, jugadorId, divisionId) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Iniciá sesión para votar.");
  const poll = doc(db, "votacion", pollId);
  const vote = doc(poll, "votes", uid);
  return runTransaction(db, async transaction => {
    const existing = await transaction.get(vote);
    if (existing.exists()) return false;
    const current = await transaction.get(poll);
    if (!current.exists() || phase(current.data()) !== "abierta" || current.get("divisionId") !== divisionId) {
      throw new Error("Esta votación ya no está abierta para la división seleccionada.");
    }
    transaction.set(doc(poll,"totals",jugadorId),{count:increment(1)},{merge:true});
    transaction.set(vote, { jugadorId, usuarioId: uid, createdAt: serverTimestamp() });
    return true;
  });
}
