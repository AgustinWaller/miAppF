// Prepara un plan local. No escribe, borra ni modifica documentos en Firebase.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const babel = require("@babel/core");
const { initializeApp } = require("firebase/app");
const { getFirestore, collection, getDocs } = require("firebase/firestore");

const env = {};
for (const line of fs.readFileSync(path.resolve(".env"), "utf8").split(/\r?\n/)) {
  const match = line.match(/^EXPO_PUBLIC_FIREBASE_([A-Z_]+)=(.*)$/);
  if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, "");
}
if (env.PROJECT_ID !== "miappf-2d9c0") throw new Error("El proyecto de Firebase no coincide con el esperado.");
const db = getFirestore(initializeApp({ apiKey: env.API_KEY, projectId: env.PROJECT_ID, appId: env.APP_ID }));
const source = fs.readFileSync(path.resolve("src/data/demoLeague.js"), "utf8");
const js = babel.transformSync(source, { configFile: false, babelrc: false, plugins: ["@babel/plugin-transform-modules-commonjs"] }).code;
const demo = {};
vm.runInNewContext(js, { exports: demo, Date, Number, String, Array, Math, Object });
const ids = {
  "San Carlos": "sancarlos", "Horqueta Wanderers": "horqueta", "Peñarol": "penarol", "Juventud": "juventud", "El General": "elgeneral", "Maracana": "maracana", "Progreso": "progreso", "Artesano": "artesano",
  "Nacional": "nacional", "Semillero": "semillero", "Barrio Sur": "barriosur", "Huracán": "huracan", "San Pedro": "sanpedro", "Sarandí": "sarandi", "Central": "central", "El Parque": "elparque",
};

async function main() {
  const [playerSnap, teamSnap, matchSnap, pollSnap] = await Promise.all(["players", "teams", "matches", "votacion"].map(name => getDocs(collection(db, name))));
  const existingPlayers = playerSnap.docs.map(d => ({ ...d.data(), id: d.id }));
  const existingTeams = new Map(teamSnap.docs.map(d => [d.id, d.data()]));
  const plan = { projectId: env.PROJECT_ID, simulation: true, explanation: "Plan de prueba; no aplica cambios ni contiene cuentas reales de usuarios.",
    existingCounts: { teams: teamSnap.size, players: playerSnap.size, matches: matchSnap.size, polls: pollSnap.size }, teams: [], newPlayers: [], existingPlayerUpdates: [], matches: [], polls: [], votes: [], favorites: [] };
  for (const division of ["A", "B"]) {
    const league = demo.createDemoLeague(division), playerIds = new Map(), teamIds = new Map();
    for (const team of league.teams) {
      const teamId = ids[team.name];
      if (!teamId) throw new Error(`Falta ID de ${team.name}`);
      teamIds.set(team.id, teamId);
      plan.teams.push({ id: teamId, name: team.name, divisionId: division, existing: existingTeams.has(teamId), simulatedTeam: !existingTeams.has(teamId) });
      const realPlayers = existingPlayers.filter(p => p.teamId === teamId).sort((a, b) => (a.id === "sancarlos_laclau" ? -1 : b.id === "sancarlos_laclau" ? 1 : a.id.localeCompare(b.id)));
      if (realPlayers.length > 20) throw new Error(`${team.name} tiene más de 20 jugadores; revisar antes de preparar.`);
      const generated = league.players.filter(p => p.teamId === team.id);
      const usedNames = new Set(realPlayers.map(p => (p.name || p.nombre || "").trim().toLocaleLowerCase()));
      let candidate = 0;
      for (let index = 0; index < generated.length; index++) {
        const real = realPlayers[index];
        if (real) {
          playerIds.set(generated[index].id, real.id);
          if ((real.divisionId || "A") !== division) plan.existingPlayerUpdates.push({ id: real.id, divisionId: division });
        } else {
          let name;
          do { const p = generated[candidate++ % generated.length]; name = p.name; if (candidate > generated.length * 2) name += ` ${candidate}`; } while (usedNames.has(name.toLocaleLowerCase()));
          usedNames.add(name.toLocaleLowerCase());
          const id = `prueba-${teamId}-${String(index + 1).padStart(2, "0")}`;
          playerIds.set(generated[index].id, id);
          plan.newPlayers.push({ id, name, teamId, divisionId: division, photoUrl: "", simulated: true });
        }
      }
    }
    for (const match of league.matches) {
      plan.matches.push({ ...match, id: `prueba-${match.id}`, localId: teamIds.get(match.localId), visitanteId: teamIds.get(match.visitanteId),
        resultadoCargado: match.hasResult, simulated: true,
        eventos: match.eventos.map(event => ({ ...event, jugadorId: playerIds.get(event.jugadorId) })) });
    }
    for (const poll of league.polls) {
      const pollId = `prueba-${poll.id}`;
      plan.polls.push({ id: pollId, divisionId: division, fechaNumero: poll.fechaNumero, abierto: poll.abierto, simulated: true,
        abreIso: poll.abre ? new Date(poll.abre.toMillis()).toISOString() : null, cierraIso: poll.cierra ? new Date(poll.cierra.toMillis()).toISOString() : null });
      for (const vote of league.votesByPoll[poll.id]) plan.votes.push({ pollId, id: `prueba-${vote.id}`, jugadorId: playerIds.get(vote.jugadorId), simulated: true });
    }
    for (const team of league.favorites) for (let i = 0; i < team.count; i++) plan.favorites.push({ teamId: teamIds.get(team.id), userId: `prueba-hincha-${division}-${team.id}-${i}`, divisionId: division, simulated: true });
  }
  if (plan.favorites.length !== 100 || plan.matches.length !== 72 || plan.polls.length !== 16 || plan.matches.some(m => !m.localId || !m.visitanteId || m.eventos.some(e => !e.jugadorId)) || plan.votes.some(v => !v.jugadorId)) throw new Error("El plan no pasó la validación de coherencia.");
  const output = path.resolve(".expo/plan-liga-prueba.json");
  fs.writeFileSync(output, JSON.stringify(plan, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({ output, existing: plan.existingCounts, simulatedNewTeam: plan.teams.filter(t => t.simulatedTeam).map(t => t.name), playersToAdd: plan.newPlayers.length, playerUpdates: plan.existingPlayerUpdates.length, matches: plan.matches.length, polls: plan.polls.length, votes: plan.votes.length, favorites: plan.favorites.length }));
}
main().then(() => process.exit(0)).catch(error => { console.error("No se pudo preparar el plan:", error.code || error.message); process.exit(1); });
