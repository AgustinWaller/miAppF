import { APP_COLORS } from "../theme/colors";
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

function TeamSide({ team, away }) {
  return (
    <View style={[styles.teamSide, away && styles.awaySide]}>
      {!away && <Pressable disabled={!team.onPress} onPress={team.onPress} accessibilityRole="button" accessibilityLabel={`Ver equipo ${team.name}`} style={styles.crestCircle}><Image source={team.logo} resizeMode="contain" style={styles.crest} /></Pressable>}
      <Text style={[styles.name, away && styles.alignRight]}>{team.name}</Text>
      {away && <Pressable disabled={!team.onPress} onPress={team.onPress} accessibilityRole="button" accessibilityLabel={`Ver equipo ${team.name}`} style={styles.crestCircle}><Image source={team.logo} resizeMode="contain" style={styles.crest} /></Pressable>}
    </View>
  );
}

export function scorerLabels(match, side, playersById) {
  const local = side === "local";
  const teamId = local ? match.localId : match.visitanteId;
  const names = [];
  for (const event of match.eventos || []) {
    if (!String(event?.tipo || event?.type || "").toLowerCase().includes("gol")) continue;
    const player = playersById.get(String(event.jugadorId || event.playerId || ""));
    const credited = local ? event.golLocal === true : event.golVisitante === true;
    const creditedTeam = event.autogol === true ? (local ? match.visitanteId : match.localId) : teamId;
    const legacy = event.golLocal !== true && event.golVisitante !== true &&
      !!player && String(player.teamId || "").trim().toLowerCase() === String(creditedTeam || "").trim().toLowerCase();
    if (!credited && !legacy) continue;
    const name = (player?.name || player?.nombre || event.jugadorNombre || event.nombre || "Jugador no identificado") + (event.autogol === true ? " (autogol)" : "");
    names.push(name);
  }
  return names.join("\n");
}

export default function MatchCard({ home, away, played, live, date, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Abre el detalle del partido y los comentarios"
      onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <LinearGradient colors={[APP_COLORS.azulOscuro, APP_COLORS.azulMedio]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cardInner}>
      <View style={styles.meta}>
        <Text style={styles.status}>{live ? "En juego" : played ? "Finalizado" : "Por jugar"}</Text>
        {!!date && <Text style={styles.date}>{date}</Text>}
        <Ionicons name="chevron-forward" size={16} color={APP_COLORS.textoClaro} />
      </View>
      <View style={styles.scoreRow}>
        <TeamSide team={home} />
        <Text style={styles.score}>{played ? `${home.goals} - ${away.goals}` : "vs"}</Text>
        <TeamSide team={away} away />
      </View>
      {played && (home.goals > 0 || away.goals > 0) && <View style={styles.scorersRow}>
        <Text style={styles.scorers}>{home.scorers || (home.goals > 0 ? "Goleadores pendientes" : "")}</Text>
        <View style={styles.scorerSpacer} />
        <Text style={[styles.scorers, styles.alignRight]}>{away.scorers || (away.goals > 0 ? "Goleadores pendientes" : "")}</Text>
      </View>}
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderColor: APP_COLORS.bordeOscuro, borderWidth: 1, borderRadius: 16, marginBottom: 9, overflow: "hidden" },
  cardInner: { paddingHorizontal: 12, paddingBottom: 12 },
  pressed: { opacity: 0.85 },
  meta: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 10, marginBottom: 1 },
  status: { color: APP_COLORS.textoClaro, fontSize: 12, fontWeight: "700", minWidth: 68 },
  date: { color: APP_COLORS.textoClaro, fontSize: 12, flex: 1, textAlign: "right" },
  scoreRow: { flexDirection: "row", alignItems: "center", minHeight: 48, paddingVertical: 8 },
  teamSide: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 },
  awaySide: { justifyContent: "flex-end" },
  crestCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  crest: { width: 32, height: 32 },
  name: { color: "#fff", fontSize: 14, fontWeight: "700", flexShrink: 1 },
  score: { width: 70, textAlign: "center", color: "#fff", fontSize: 20, fontWeight: "800", fontVariant: ["tabular-nums"] },
  scorersRow: { flexDirection: "row", alignItems: "flex-start", borderTopWidth: 1, borderColor: APP_COLORS.bordeOscuro, paddingTop: 7 },
  scorers: { flex: 1, minWidth: 0, color: APP_COLORS.textoClaro, fontSize: 12, lineHeight: 18 },
  scorerSpacer: { width: 20 },
  alignRight: { textAlign: "right" },
});
