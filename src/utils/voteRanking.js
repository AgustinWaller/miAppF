import { NAMES } from "./season";
import { phase } from "./pollWindow";

export function pollRoundLabel(poll) {
  if (!poll) return "Fecha sin identificar";
  const value = poll.fechaNumero ?? poll.fecha ?? poll.round;
  const match = String(poll.id || "").match(/fecha[-_ ](\d+)/i);
  const number = Number(value || match?.[1]);
  return Number.isInteger(number) && number > 0 ? [NAMES[poll.competition], `Fecha ${number}`].filter(Boolean).join(" · ") : "Fecha sin identificar";
}

export function pollWinners(polls, votesByPoll, players, teams = []) {
  return (polls || []).filter(poll => phase(poll) === "cerrada").map(poll => {
    const counts = {};
    for (const vote of votesByPoll?.[poll.id] || []) if (vote.jugadorId) counts[vote.jugadorId] = (counts[vote.jugadorId] || 0) + (vote.count ?? 1);
    const maximum = Math.max(0, ...Object.values(counts));
    const winners = Object.entries(counts).filter(([, count]) => count === maximum).map(([id, votos]) => {
      const player = players.find(p => String(p.id) === id);
      const team = teams.find(t => t.id === player?.teamId);
      return { id, name: player?.name || "Jugador no disponible", teamId: player?.teamId, teamName: player?.teamName || team?.name || player?.teamId || "Equipo no disponible", votos };
    }).sort((a, b) => a.name.localeCompare(b.name));
    const label = pollRoundLabel(poll);
    return { id: poll.id, label, round: Number(label.match(/\d+/)?.[0]) || 0, winners };
  }).filter(row => row.winners.length).sort((a, b) => b.round - a.round || a.label.localeCompare(b.label));
}

export function currentVoteRanking(players, votes, teams = []) {
  const counts = {};
  for (const vote of votes || []) if (vote.jugadorId) counts[vote.jugadorId] = (counts[vote.jugadorId] || 0) + (vote.count ?? 1);
  const teamNames = new Map(teams.map(team => [team.id, team.name || team.nombre]));
  return players.filter(player => counts[player.id]).map(player => ({
    ...player, teamName: player.teamName || teamNames.get(player.teamId) || player.teamId || "Equipo", votos: counts[player.id],
  })).sort((a, b) => b.votos - a.votos || a.name.localeCompare(b.name));
}

export function historicVoteRankings(players, totals, teams = [], limit = 5) {
  const teamNames = new Map(teams.map(team => [team.id, team.name || team.nombre]));
  const rows = players.map(player => ({ ...player,
    teamName: player.teamName || teamNames.get(player.teamId) || player.teamId || "Equipo",
    ...(totals[player.id] || { votos: 0, premios: 0 }),
  })).filter(player => player.votos > 0);
  return {
    awards: [...rows].sort((a, b) => b.premios - a.premios || b.votos - a.votos || a.name.localeCompare(b.name)).slice(0, limit),
    votes: [...rows].sort((a, b) => b.votos - a.votos || b.premios - a.premios || a.name.localeCompare(b.name)).slice(0, limit),
  };
}
