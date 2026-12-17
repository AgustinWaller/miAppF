import { pollRoundLabel } from "../utils/voteRanking";
import { APP_COLORS } from "../theme/colors";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../services/firebase";
import { listenFeaturedPoll, listenMyVote } from "../services/votacion";

export default function VoteDivisionChoices({ onSelect }) {
  const [user, setUser] = useState(auth.currentUser);
  const [polls, setPolls] = useState({});
  const [votes, setVotes] = useState({});
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    const stops = ["A", "B"].map(division => listenFeaturedPoll(division,
      poll => setPolls(current => ({ ...current, [division]: { poll } })),
      () => setPolls(current => ({ ...current, [division]: { error: true } }))));
    return () => stops.forEach(stop => stop());
  }, []);
  const a = polls.A?.poll, b = polls.B?.poll;
  useEffect(() => {
    setVotes({});
    if (!user?.uid) return undefined;
    const stops = [["A", a], ["B", b]].filter(([, poll]) => poll?.phase === "abierta").map(([division, poll]) =>
      listenMyVote(poll.id, user.uid,
        voted => setVotes(current => ({ ...current, [division]: { pollId: poll.id, uid: user.uid, voted } })),
        () => setVotes(current => ({ ...current, [division]: { pollId: poll.id, uid: user.uid, error: true } }))));
    return () => stops.forEach(stop => stop());
  }, [a?.id, a?.phase, b?.id, b?.phase, user?.uid]);

  return <View style={s.card}>
    <Text style={s.title}>Jugador de la fecha</Text>
    <Text style={s.subtitle}>Podés votar una vez en cada división.</Text>
    {["A", "B"].map(division => {
      const entry = polls[division], poll = entry?.poll;
      const myVote = votes[division];
      let status = "Cargando…";
      if (entry?.error) status = "No se pudo consultar";
      else if (entry && !poll) status = "Sin votación";
      else if (poll?.phase === "cerrada") status = "Ver resultados";
      else if (poll?.phase === "programada") status = "Próximamente";
      else if (poll?.phase === "abierta") {
        if (!user?.uid) status = "Iniciá sesión para votar";
        else if (myVote?.pollId === poll.id && myVote?.uid === user.uid) status = myVote.error ? "Consultar votación" : myVote.voted ? "Ya votaste ✓" : "Votar";
      }
      const disabled = !poll;
      return <Pressable key={division} accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
        onPress={() => onSelect(division, poll.phase === "abierta" ? "vote" : "round")}
        style={[s.choice, disabled && s.disabled]}>
        <View style={s.division}><Text style={s.divisionText}>División {division}</Text>{poll?.fechaNumero ? <Text style={s.round}>{pollRoundLabel(poll)}</Text> : null}</View>
        <Text style={s.status}>{status}</Text>
      </Pressable>;
    })}
  </View>;
}

const s = StyleSheet.create({
  card: { backgroundColor: APP_COLORS.azulOscuro, borderRadius: 17, padding: 16, marginTop: 16 },
  title: { color: "#fff", fontWeight: "900", fontSize: 18 },
  subtitle: { color: APP_COLORS.textoClaro, marginTop: 5, marginBottom: 10, fontSize: 14 },
  choice: { minHeight: 55, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, backgroundColor: APP_COLORS.suave, marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  disabled: { opacity: 0.65 },
  division: { flex: 1 }, divisionText: { color: APP_COLORS.texto, fontWeight: "800", fontSize: 15 },
  round: { color: APP_COLORS.campo, fontSize: 12, marginTop: 2 },
  status: { color: APP_COLORS.texto, fontWeight: "800", fontSize: 13, textAlign: "right", flexShrink: 1 },
});
