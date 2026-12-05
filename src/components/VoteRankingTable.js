import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { safeImage, FALLBACK_TEAM } from "../utils/images";

// Las columnas usan proporciones para mantenerse visibles también en celulares.
export default function VoteRankingTable({ rows, showAwards = false, dark = false, teams = [] }) {
  const textColor = "#ffffff";
  const mutedColor = "#d6e9ff";
  const borderColor = "#527ca9";
  if (!rows.length) return <Text style={[styles.empty, { color: mutedColor }]}>Todavía no hay votos registrados.</Text>;
  return <View accessibilityRole="table" style={styles.table}>
    <View style={[styles.row, styles.header, { borderColor }]}>
      <Text style={[styles.rank, styles.headerText, { color: mutedColor }]}>#</Text>
      <Text style={[styles.player, styles.headerText, { color: mutedColor }]}>Jugador</Text>
      <Text style={[styles.team, styles.headerText, { color: mutedColor, textAlign: "center" }]}>Equipo</Text>
      {showAwards && <Text style={[styles.number, styles.headerText, { color: mutedColor }]}>Veces elegido</Text>}
      <Text style={[styles.number, styles.headerText, { color: mutedColor }]}>Votos</Text>
    </View>
    {rows.map((player, index) => {
      const logo = player.teamLogo || teams.find(team => team.id === player.teamId)?.logoUrl;
      const teamName = player.teamName || player.equipo || "Equipo";
      return <View key={player.id} style={[styles.row, { borderColor }]}>
      <Text style={[styles.rank, styles.value, { color: textColor }]}>{index + 1}</Text>
      <Text style={[styles.player, styles.value, { color: textColor }]}>{player.name || player.nombre || "Jugador"}</Text>
      <View style={styles.team}>{logo && logo !== FALLBACK_TEAM ? <Image accessibilityLabel={teamName} source={safeImage(logo, FALLBACK_TEAM)} resizeMode="contain" style={styles.teamCrest} /> : <Text style={[styles.teamText, { color: textColor, textAlign: "center" }]}>{teamName}</Text>}</View>
      {showAwards && <Text style={[styles.number, styles.value, { color: textColor }]}>{player.premios || 0}</Text>}
      <Text style={[styles.number, styles.value, { color: textColor }]}>{player.votos || 0}</Text>
    </View>})}
  </View>;
}

const styles = StyleSheet.create({
  table: { backgroundColor: "#155aa5", borderRadius: 12, paddingHorizontal: 8, marginTop: 6 },
  row: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, paddingVertical: 9 },
  header: { marginTop: 8, paddingVertical: 6 },
  rank: { width: 22, textAlign: "center" },
  player: { flex: 3, minWidth: 0, paddingHorizontal: 4 },
  team: { flex: 2, minWidth: 0, paddingHorizontal: 4 },
  teamCrest: { width: 28, height: 28, alignSelf: "center" },
  number: { flex: 1.25, minWidth: 0, textAlign: "center", paddingHorizontal: 2 },
  headerText: { fontSize: 11, fontWeight: "700" },
  value: { fontSize: 13, fontWeight: "700" },
  teamText: { fontSize: 12 },
  empty: { fontSize: 13, marginTop: 10 },
});
