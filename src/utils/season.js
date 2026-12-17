export const YEAR = 2027;
export const LEAGUES = ["apertura", "clausura"];
export const CUPS = ["supercopa", "copa", "recopa"];
export const SERIES = ["A", "B", "C", "D"];
export const NAMES = {
  supercopa: "Supercopa de Colonia", copa: "Copa Colonia",
  apertura: "Apertura", clausura: "Clausura", finales: "Finales", recopa: "Recopa de Colonia",
};
export const ORDER = Object.keys(NAMES);
export const isRegular = m => LEAGUES.includes(m.competition) && m.stage === "regular";
export const finished = m => Boolean(m && !m.deleted && !m.enJuego && (m.hasResult ?? m.resultadoCargado)
  && Number.isInteger(m.golesLocal) && Number.isInteger(m.golesVisitante));

export function matchLabel(m) {
  return [NAMES[m.competition], m.label || (m.fechaNumero ? `Fecha ${m.fechaNumero}` : "")].filter(Boolean).join(" · ");
}
export function matchSchedule(m) {
  return [m.dateIso ? String(m.dateIso).split("-").reverse().join("/") : "Día a confirmar", m.time && m.time + " h", m.venue].filter(Boolean).join(" · ");
}
export function resolution(m) {
  if (!finished(m)) return "";
  if (m.advantage && m.golesLocal === m.golesVisitante) return "Ventaja deportiva";
  if (m.penalties) return `Penales ${m.penalties[0]}–${m.penalties[1]}`;
  return m.extraTime ? "Alargue" : "";
}
export function winner(m) {
  if (!finished(m)) return null;
  if (m.golesLocal !== m.golesVisitante) return m.golesLocal > m.golesVisitante ? m.localId : m.visitanteId;
  if (m.advantage && [m.localId, m.visitanteId].includes(m.advantage)) return m.advantage;
  const [a,b] = m.penalties || [];
  return Number.isInteger(a) && Number.isInteger(b) && a !== b ? (a > b ? m.localId : m.visitanteId) : null;
}
export function tieBreak(match, home, away, live, extraTime, penalties) {
  if (live || ["regular","group"].includes(match.stage) || match.advantage) return { extraTime: false, penalties: null };
  const tied = home === away;
  const required = LEAGUES.includes(match.competition) && match.stage === "final";
  if (tied && required && !extraTime) throw new Error("Si siguen empatados después del alargue, marcá Alargue y cargá los penales.");
  if (tied && (penalties?.length !== 2 || !penalties.every(n => /^\d{1,2}$/.test(String(n))) || Number(penalties[0]) === Number(penalties[1]))) {
    throw new Error("Ingresá el resultado de la tanda de penales para definir al ganador.");
  }
  return { extraTime: !!extraTime, penalties: tied ? penalties.map(Number) : null };
}

export function standings(matches, teams) {
  const rows = new Map(teams.map(t => [t.id, { teamId:t.id, name:t.name, pj:0, pg:0, pe:0, pp:0, gf:0, gc:0, dg:0, pts:0 }]));
  for (const m of matches.filter(finished)) {
    const a = rows.get(m.localId), b = rows.get(m.visitanteId);
    if (!a || !b) continue;
    for (const [team, gf, gc] of [[a,m.golesLocal,m.golesVisitante],[b,m.golesVisitante,m.golesLocal]]) {
      team.pj++; team.gf += gf; team.gc += gc; team.dg += gf - gc;
      if (gf > gc) { team.pg++; team.pts += 3; }
      else if (gf === gc) { team.pe++; team.pts++; }
      else team.pp++;
    }
  }
  return [...rows.values()].sort((a,b) => b.pts-a.pts || b.dg-a.dg || b.gf-a.gf || a.name.localeCompare(b.name));
}

export function validGroups(groups, teams) {
  const all = SERIES.flatMap(g => groups?.[g] || []);
  return SERIES.every(g => groups?.[g]?.length === 4) && new Set(all).size === 16
    && teams.length === 16 && teams.every(t => all.includes(t.id));
}
export function validCrosses(crosses) {
  return SERIES.every(g => SERIES.includes(crosses?.[g]) && crosses[g] !== g)
    && new Set(SERIES.map(g => crosses[g])).size === 4;
}

// Las victorias del primer cruce no descuentan finales contra el campeón anual.
export function definition(apertura, clausura, annual, play) {
  if (!apertura || !clausura || !annual) return null;
  const first = apertura === clausura ? apertura : play("cruce", "Apertura vs. Clausura", apertura, clausura, 1);
  if (!first || first === annual) return first;
  const favored = apertura === clausura ? first : [apertura, clausura].includes(annual) ? annual : null;
  const final = play("final", "Final del campeonato", first, annual, 2);
  if (!final || !favored || final === favored) return final;
  return play("extra", "Final decisiva", first, annual, 3);
}

// Una clasificación se invalida al corregir un resultado. Nunca se desempata por nombre.
export function seedSignature(games) {
  return JSON.stringify(games.map(m => [m.id,m.localId,m.visitanteId,m.golesLocal,m.golesVisitante]).sort((a,b)=>a[0].localeCompare(b[0])));
}
function ranking(key, games, teams, count, config, automatic) {
  const table = standings(games, teams);
  const ready = automatic && games.length > 0 && games.every(finished) && teams.length >= count
    && table.every(row => row.pj > 0 && row.pj === table[0].pj);
  const signature = seedSignature(games);
  const saved = config.seeds?.[key];
  const ordered = saved?.signature === signature && saved.order?.length === teams.length
    && new Set(saved.order).size === teams.length && saved.order.every((id,i) => table.find(r=>r.teamId===id)?.pts === table[i].pts);
  const tied = table.slice(0,count).some((r,i) => r.pts === table[i+1]?.pts);
  const rows = ordered ? saved.order.map(id => table.find(r => r.teamId === id)) : table;
  const confirmed = ready && (ordered || !tied);
  return {key, rows, signature, ready, confirmed, tied, top: confirmed ? rows.slice(0,count).map(r=>r.teamId) : []};
}

export function seasonPlan(config, teams, matches) {
  const year = config.year;
  const games = matches.filter(m => !m.deleted && m.season === year);
  const bySlot = new Map(games.filter(m => m.slot).map(m => [m.slot,m]));
  const slots = [], tables = {}, champions = {}, divisions = {};
  const make = (competition,divisionId) => (key,label,localId,visitanteId,fechaNumero,stage=key,attrs={}) => {
    if (!localId || !visitanteId || localId === visitanteId) return null;
    const slot = [year,competition,divisionId,key].join(":");
    const match = bySlot.get(slot);
    const conflict = match && (![match.localId,match.visitanteId].includes(localId)
      || ![match.localId,match.visitanteId].includes(visitanteId) || (match.advantage || "") !== (attrs.advantage || ""));
    const data = {season:year,competition,divisionId,slot,stage,label,localId,visitanteId,fechaNumero,...attrs};
    slots.push({ ...data, match, conflict: !!conflict });
    return conflict ? null : winner(match);
  };
  champions.supercopa = make("supercopa","AB")("final","Final",config.previous.copa,config.previous.A,1);
  const cup = make("copa","AB");
  if (validGroups(config.groups,teams)) {
    for (const group of SERIES) {
      const ids = config.groups[group];
      const rounds = [[[0,3],[1,2]],[[2,0],[3,1]],[[0,1],[2,3]]];
      rounds.forEach((pairs,r) => pairs.forEach(([a,b],i) =>
        cup(group+"-"+r+"-"+i,`Serie ${group} · Fecha ${r+1}`,ids[a],ids[b],r+1,"group",{group})));
      const groupGames = slots.filter(s=>s.group===group && !s.conflict && s.match).map(s=>s.match);
      tables["copa"+group] = ranking("copa"+group,groupGames,teams.filter(t=>ids.includes(t.id)),2,config,groupGames.length===6);
      if (groupGames.length !== 6) Object.assign(tables["copa"+group],{ready:false,confirmed:false,top:[]});
    }
    if (validCrosses(config.crosses)) {
      const q = SERIES.map((g,i) => cup("q"+i,`Cuartos ${i+1}`,tables["copa"+g].top[0],
        tables["copa"+config.crosses[g]].top[1],4,"quarter"));
      const s1 = cup("s1","Semifinal 1",q[0],q[1],5,"semi");
      const s2 = cup("s2","Semifinal 2",q[2],q[3],5,"semi");
      champions.copa = cup("final","Final",s1,s2,6);
    }
  }
  for (const d of ["A","B"]) {
    const league = teams.filter(t => t.divisionId === d);
    const regular = games.filter(m=>m.divisionId === d && isRegular(m));
    const titles = {};
    for (const comp of LEAGUES) {
      const group = regular.filter(m=>m.competition === comp);
      const key = comp+d;
      const pairs = new Set(group.map(m=>[m.localId,m.visitanteId].sort().join(":")));
      const ids = new Set(league.map(t=>t.id));
      const full = pairs.size === league.length*(league.length-1)/2 && group.length === pairs.size
        && group.every(m => m.localId !== m.visitanteId && ids.has(m.localId) && ids.has(m.visitanteId));
      const table = tables[key] = ranking(key,group,league,4,config,full);
      const [one,two,three,four] = table.top;
      const play = make(comp,d);
      const x = play("s1","Semifinal 1",one,four,1,"semi",{advantage:one});
      const y = play("s2","Semifinal 2",two,three,1,"semi",{advantage:two});
      titles[comp] = play("final","Final · Cancha neutral",x,y,2,"final",{neutral:true});
    }
    const annual = tables["anual"+d] = ranking("anual"+d,regular,league,1,config,true);
    if (!LEAGUES.every(c => tables[c+d].confirmed)) Object.assign(annual,{ready:false,confirmed:false,top:[]});
    titles.anual = annual.top[0];
    titles.finales = definition(titles.apertura,titles.clausura,titles.anual,make("finales",d));
    divisions[d] = titles;
  }
  champions.recopa = make("recopa","AB")("final","Final",divisions.A.finales,divisions.B.finales,1);
  const conflicts = games.filter(m => m.slot && !slots.some(s=>s.slot===m.slot && !s.conflict));
  const status = {};
  for (const c of ORDER) {
    const list = games.filter(m=>m.competition===c);
    const complete = CUPS.includes(c) ? champions[c] : divisions.A[c] && divisions.B[c];
    status[c] = complete ? "Finalizada" : list.some(m=>m.hasResult || m.resultadoCargado || m.enJuego) ? "En disputa"
      : list.length ? "Programada" : "Pendiente";
  }
  const current = ORDER.find(c=>status[c]==="En disputa") || ORDER.find(c=>status[c]==="Programada")
    || ORDER.find(c=>status[c]==="Pendiente") || "recopa";
  return {slots, tables, champions, divisions, conflicts, status, current};
}
