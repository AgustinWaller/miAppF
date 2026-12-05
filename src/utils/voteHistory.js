import { phase } from './pollWindow';

// Cada documento de voto representa un voto; los empates comparten el premio.
export function calculateVoteHistory(polls, votesByPoll) {
  const totals = {};
  for (const poll of polls) {
    const counts = {};
    for (const vote of votesByPoll[poll.id] || []) {
      if (!vote.jugadorId) continue;
      const id = String(vote.jugadorId);
      counts[id] = (counts[id] || 0) + 1;
      if (!totals[id]) totals[id] = { votos: 0, premios: 0 };
      totals[id].votos += 1;
    }
    const max = Math.max(0, ...Object.values(counts));
    if (max && phase(poll) === 'cerrada') {
      for (const [id, count] of Object.entries(counts)) {
        if (count === max) totals[id].premios += 1;
      }
    }
  }
  return totals;
}
