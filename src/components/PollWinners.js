import { APP_COLORS } from "../theme/colors";
import React from "react";
import { View, Text, StyleSheet, Image } from "react-native";
import { pollWinners } from "../utils/voteRanking";
import { safeImage, FALLBACK_TEAM } from "../utils/images";

export default function PollWinners({ history, players, teams }) {
  const rows = pollWinners(history.polls, history.votesByPoll, players, teams);
  return <View style={styles.container}>
    <Text style={styles.title}>Ganadores por fecha</Text>
    {rows.length ? rows.map(row => <View key={row.id} style={styles.row}>
      <Text style={styles.round}>{row.label}</Text><View style={styles.winner}>
        {row.winners.map(player => {
          const logo = teams.find(team => team.id === player.teamId)?.logoUrl;
          return <View key={player.id} style={styles.playerRow}>{logo ? <Image accessibilityLabel={player.teamName} source={safeImage(logo, FALLBACK_TEAM)} resizeMode="contain" style={styles.crest} /> : <Text style={styles.fallbackTeam}>{player.teamName}</Text>}<Text style={styles.name}>{player.name} · {player.votos} votos</Text></View>;
        })}
      </View>
    </View>) : <Text style={styles.empty}>Todavía no hay ganadores registrados.</Text>}
  </View>;
}
const styles = StyleSheet.create({
  container: { backgroundColor: APP_COLORS.blanco, borderColor: APP_COLORS.borde, borderWidth: 1, borderRadius: 16, padding: 14, marginTop: 12 },
  title: { color: APP_COLORS.azulOscuro, fontWeight: "800", fontSize: 16, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "flex-start", borderTopWidth: 1, borderColor: APP_COLORS.borde, paddingVertical: 9 },
  round: { width: 72, fontWeight: "800", color: APP_COLORS.campo, fontSize: 13 },
  winner: { flex: 1 },
  playerRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  crest: { width: 26, height: 26 },
  fallbackTeam: { color: APP_COLORS.textoSecundario, fontSize: 11, maxWidth: 80 },
  name: { color: APP_COLORS.texto, fontSize: 13, flex: 1 },
  empty: { color: APP_COLORS.textoSecundario, fontSize: 13, marginTop: 8 },
});
