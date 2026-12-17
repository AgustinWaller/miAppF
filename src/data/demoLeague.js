import {YEAR, SERIES, seasonPlan} from "../utils/season.js";
// Datos ficticios y determinísticos, separados por completo de Firebase.
const clubs = {
  A: ["San Carlos", "Horqueta Wanderers", "Peñarol", "Juventud", "El General", "Maracana", "Progreso", "Artesano"],
  B: ["Nacional", "Semillero", "Barrio Sur", "Huracán", "San Pedro", "Sarandí", "Central", "El Parque"],
};
const given = ["Martín", "Facundo", "Nicolás", "Juan", "Matías", "Federico", "Agustín", "Santiago", "Lucas", "Diego", "Sebastián", "Ignacio", "Gonzalo", "Bruno", "Leandro", "Pablo", "Emiliano", "Thiago", "Andrés", "Rodrigo"];
const surnames = ["Pereira", "Rodríguez", "Fernández", "González", "Silva", "García", "López", "Sosa", "Martínez", "Suárez", "Díaz", "Cabrera", "Ramos", "Vera", "Moreira", "Acosta", "Pintos", "Mora", "Olivera", "Castro"];

export function createDemoLeague(division = "A") {
  const nextSunday = new Date();
  nextSunday.setHours(15, 0, 0, 0);
  nextSunday.setDate(nextSunday.getDate() + ((7 - nextSunday.getDay()) % 7 || 7));
  const nextDate = `${nextSunday.getFullYear()}-${String(nextSunday.getMonth() + 1).padStart(2, "0")}-${String(nextSunday.getDate()).padStart(2, "0")}`;
  const teams = clubs[division].map((name, i) => ({ id: `${division}-club-${i}`, name, divisionId: division }));
  const favoriteCounts = division === "A" ? [11, 10, 9, 8, 7, 6, 5, 4] : [10, 8, 6, 5, 4, 3, 2, 2];
  const favorites = teams.map((team, index) => ({ ...team, count: favoriteCounts[index] }));
  const players = teams.flatMap((team, club) => Array.from({ length: 20 }, (_, index) => ({
    id: `${team.id}-p${index}`, teamId: team.id, teamName: team.name, divisionId: division,
    name: `${given[(index + club * 3) % 20]} ${surnames[(index * 3 + club) % 20]}`,
  })));
  const polls = [], votesByPoll = {}, matches = [];
  for (let round = 1; round <= 7; round++) {
    const rotation = (round - 1) % 7;
    const order = [0, ...Array.from({ length: 7 }, (_, i) => 1 + ((i + rotation) % 7))];
    for (let pair = 0; pair < 4; pair++) {
      let home = order[pair], away = order[7 - pair];
      if (Math.floor((round - 1) / 7) % 2) [home, away] = [away, home];
      if (home >= teams.length || away >= teams.length) continue;
      const goalsHome = (round * 3 + pair + home) % 4, goalsAway = (round + pair * 2 + away) % 4;
      const eventos = [];
      for (const [team, goals, local] of [[home, goalsHome, true], [away, goalsAway, false]]) {
        for (let g = 0; g < goals; g++) eventos.push({ tipo: "gol", jugadorId: players[team * 20 + ((round + pair + g) % 20)].id, golLocal: local, golVisitante: !local, autogol: false });
      }
      matches.push({ id: `${division}-${round}-${pair}`, fechaNumero: round, localId: teams[home].id, visitanteId: teams[away].id,
        golesLocal: round <= 7 ? goalsHome : null, golesVisitante: round <= 7 ? goalsAway : null,
        hasResult: round <= 7, eventos: round <= 7 ? eventos : [], dateIso: round === 7 ? nextDate : "", divisionId: division });
    }
    if (round <= 7) {
      const id = `${division}-fecha-${round}`, winner = division === "A" && round <= 7 ? players[0] : players[20 * (1 + ((round - 1) % (teams.length - 1))) + (round % 20)];
      const runner = players[20 * ((round + 2) % teams.length) + (round % 20)];
      const votes = [];
      for (let i = 0; i < 25 + round; i++) votes.push({ jugadorId: winner.id, id: `${id}-w${i}` });
      for (let i = 0; i < 10 + (round % 7); i++) votes.push({ jugadorId: runner.id, id: `${id}-r${i}` });
      const open = round === 7;
      const start = Date.now() - 86400000, end = Date.now() + 7 * 86400000;
      polls.push({ id, divisionId: division, fechaNumero: round, abierto: open,
        ...(open ? { abre: { toMillis: () => start }, cierra: { toMillis: () => end } } : {}) });
      votesByPoll[id] = votes;
    }
  }
  const news = teams.map(team => ({ id: `news-${team.id}`, teamId: team.id, title: `${team.name} prepara la próxima fecha`, body: `Noticia ficticia: ${team.name} trabaja con su plantel de cara a la siguiente jornada.` }));
  return { teams, players, matches, polls, votesByPoll, news, favorites };
}

// El partido elegido cierra la séptima fecha. Las demás canchas ya terminaron.
export function demoRound(division, state) {
  const league=createDemoLeague(division);
  const match=league.matches.find(m=>m.fechaNumero===7);
  const goals=state.goals || [];
  match.eventos=goals.map(local=>({
    tipo:"gol",golLocal:local,golVisitante:!local,jugadorId:(local?match.localId:match.visitanteId)+"-p0"
  }));
  match.golesLocal=goals.filter(Boolean).length;
  match.golesVisitante=goals.length-match.golesLocal;
  match.enJuego=!state.closed;
  const active=league.polls.at(-1);
  if (!state.closed) {
    league.polls.pop();
    delete league.votesByPoll[active.id];
  } else if(state.vote) league.votesByPoll[active.id].push({jugadorId:state.vote});
  return {...league,match};
}

// Ejemplo completo independiente de la práctica de marcador, con el motor oficial.
export function demoSeason() {
  const teams=["A","B"].flatMap(d=>createDemoLeague(d).teams);
  const ids=teams.map(t=>t.id);
  const groups=Object.fromEntries(SERIES.map((g,i)=>[g,[ids[i],ids[i+4],ids[i+8],ids[i+12]]]));
  const config={year:YEAR,groups,crosses:{A:"B",B:"A",C:"D",D:"C"},previous:{copa:ids[3],A:ids[0]}};
  const games=[];
  for(const divisionId of ["A","B"]) for(const competition of ["apertura","clausura"]) {
    const clubs=teams.filter(t=>t.divisionId===divisionId);
    clubs.forEach((a,i)=>clubs.slice(i+1).forEach(b=>games.push({
      id:competition+a.id+b.id,stage:"regular",competition,divisionId,season:YEAR,
      localId:a.id,visitanteId:b.id,golesLocal:2,golesVisitante:0,hasResult:true
    })));
  }
  for(let pass=0;pass<12;pass++){
    const plan=seasonPlan(config,teams,games);
    const pending=plan.slots.filter(s=>!s.match);
    if(!pending.length) return {plan,teams};
    for(const slot of pending) {
      const awayWins=(slot.competition==="clausura" && slot.stage==="final") || slot.stage==="cruce"
        || (slot.stage==="group" && ids.indexOf(slot.localId)>ids.indexOf(slot.visitanteId));
      games.push({...slot,id:slot.slot,hasResult:true,golesLocal:awayWins?1:2,golesVisitante:awayWins?2:1});
    }
  }
  throw Error("No se completó la simulación");
}
