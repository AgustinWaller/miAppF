import { useEffect, useState } from "react";
import { listenPolls, listenVotesForVotacion } from "../services/votacion";
import { calculateVoteHistory } from "../utils/voteHistory";

export function useVoteHistory(division, enabled = true) {
  const [state, setState] = useState({ loading: true, error: null, totals: {} });
  useEffect(() => {
    if (!enabled) { setState({ loading: false, error: null, totals: {} }); return; }
    let active = true, polls = [], listeners = new Map(), votes = {};
    setState({ loading: true, error: null, totals: {} });
    const fail = error => { if (active) setState({ loading: false, error, totals: {} }); };
    const emit = () => {
      if (!active || polls.some(p => !(p.id in votes))) return;
      setState({ loading: false, error: null, totals: calculateVoteHistory(polls, votes), polls: [...polls], votesByPoll: { ...votes } });
    };
    const stopPolls = listenPolls(division, rows => {
      polls = rows;
      const ids = new Set(rows.map(p => p.id));
      for (const [id, stop] of listeners) {
        if (!ids.has(id)) { stop(); listeners.delete(id); delete votes[id]; }
      }
      for (const poll of rows) {
        if (!listeners.has(poll.id)) {
          const id = poll.id;
          listeners.set(id, listenVotesForVotacion(id, rows => { votes[id] = rows; emit(); }, fail));
        }
      }
      emit();
    }, fail);
    return () => { active = false; stopPolls(); listeners.forEach(stop => stop()); };
  }, [division, enabled]);
  return state;
}
