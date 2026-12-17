import { phase } from './pollWindow';

// Se admiten totales anónimos y votos locales de la demo; los empates comparten el premio.
export function calculateVoteHistory(polls, votesByPoll) {
  const totals = {};
  for (const poll of polls) {
    const counts = {};
    for (const vote of votesByPoll[poll.id] || []) {
      if (!vote.jugadorId) continue;
      const id = String(vote.jugadorId);
      counts[id] = (counts[id] || 0) + (vote.count ?? 1);
      if (!totals[id]) totals[id] = { votos: 0, premios: 0 };
      totals[id].votos += vote.count ?? 1;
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
