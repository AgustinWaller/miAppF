import { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { doc, onSnapshot, runTransaction, serverTimestamp } from "firebase/firestore";
import { db, auth } from "./firebase";
import { getTeamsByDivision } from "./teams";
import { listenMatchesByDivision, normalizeMatch } from "./matches";
import { YEAR, seasonPlan, validGroups, validCrosses } from "../utils/season";
import { scheduleFields } from "../utils/fixture";

const seasonRef = () => doc(db, "seasons", String(YEAR));
export function useSeason() {
  const [config, setConfig] = useState(null);
  const [teams, setTeams] = useState(null);
  const [matches, setMatches] = useState(null);
  const [error, setError] = useState("");
  useFocusEffect(useCallback(() => {
    let active = true;
    setError("");
    const failed = () => { if (active) setError("No se pudo cargar la temporada. Revisá la conexión."); };
    getTeamsByDivision("AB").then(rows => { if (active) setTeams(rows); }).catch(failed);
    const stop = onSnapshot(seasonRef(), s => s.exists() ? setConfig(s.data()) : failed(), failed);
    const stopMatches = listenMatchesByDivision(null, setMatches, failed);
    return () => { active = false; stop(); stopMatches(); };
  }, []));
  const plan = useMemo(() => config && teams && matches ? seasonPlan(config,teams,matches) : null, [config,teams,matches]);
  return {config, teams, matches, plan, error};
}

export async function saveSeason({config,teams,matches}, changes) {
  if (changes.groups && (!validGroups(changes.groups,teams) || matches.some(m=>m.competition==="copa"))) {
    throw new Error("Completá las cuatro series antes de programar partidos de la Copa.");
  }
  if (changes.crosses && (!validCrosses(changes.crosses) || matches.some(m=>m.stage==="quarter"))) {
    throw new Error("Asigná cada segundo a un primero de otra serie antes de los cuartos.");
  }
  await runTransaction(db, async tx => {
    const ref = seasonRef();
    const snap = await tx.get(ref);
    if (snap.data()?.revision !== config.revision) throw new Error("La temporada cambió. Volvé a revisar la configuración.");
    tx.update(ref, {...changes, revision: config.revision+1, updatedAt:serverTimestamp(), updatedBy:auth.currentUser.uid});
  });
}

export async function publishSlot({config,teams,matches}, proposed, day, time, venue, reverse) {
  const when = scheduleFields(day,time,venue);
  const ref = doc(db,"matches",proposed.slot);
  await runTransaction(db, async tx => {
    const [season,existing,...games] = await Promise.all([
      tx.get(seasonRef()), tx.get(ref), ...matches.map(m=>tx.get(doc(db,"matches",m.id))),
    ]);
    if (existing.exists() && !existing.data().deleted) throw new Error("Este partido ya está publicado.");
    if (season.data()?.revision !== config.revision) throw new Error("La configuración cambió. Revisá el cruce.");
    const plan = seasonPlan(season.data(),teams,games.filter(g=>g.exists()).map(g=>normalizeMatch(g.data(),g.id)));
    const slot = plan.slots.find(s => s.slot === proposed.slot);
    if (!slot || slot.match || slot.localId !== proposed.localId || slot.visitanteId !== proposed.visitanteId || plan.conflicts.length) {
      throw new Error("Los clasificados cambiaron. Revisá los cruces antes de publicar.");
    }
    const {match, conflict, ...data} = slot;
    if (reverse) [data.localId,data.visitanteId] = [data.visitanteId,data.localId];
    tx.set(ref, {...data,...when, eventos:[],resultadoCargado:false,scheduledAt:serverTimestamp(),scheduledBy:auth.currentUser.uid});
  });
}
