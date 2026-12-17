import { APP_COLORS } from "../theme/colors";
import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { safeImage, FALLBACK_TEAM } from "../utils/images";

// Las columnas usan proporciones para mantenerse visibles también en celulares.
export default function VoteRankingTable({ rows, showAwards = false, teams = [] }) {
  if (!rows.length) return <Text style={styles.empty}>Todavía no hay votos registrados.</Text>;
  return <View accessibilityRole="table" style={styles.table}>
    <View style={[styles.row, styles.header]}>
      <Text style={[styles.rank, styles.headerText]}>#</Text>
      <Text style={[styles.player, styles.headerText]}>Jugador</Text>
      <Text style={[styles.team, styles.headerText, styles.center]}>Equipo</Text>
      {showAwards && <Text style={[styles.number, styles.headerText]}>Veces elegido</Text>}
      <Text style={[styles.number, styles.headerText]}>Votos</Text>
    </View>
    {rows.map((player, index) => {
      const logo = player.teamLogo || teams.find(team => team.id === player.teamId)?.logoUrl;
      const teamName = player.teamName || player.equipo || "Equipo";
      return <View key={player.id} style={[styles.row, styles.bodyRow, index % 2 === 1 && styles.alternate]}>
        <Text style={[styles.rank, styles.value]}>{index + 1}</Text>
        <Text style={[styles.player, styles.value]}>{player.name || player.nombre || "Jugador"}</Text>
        <View style={styles.team}>
          {logo && logo !== FALLBACK_TEAM
            ? <Image accessibilityLabel={teamName} source={safeImage(logo, FALLBACK_TEAM)} resizeMode="contain" style={styles.teamCrest} />
            : <Text style={styles.teamText}>{teamName}</Text>}
        </View>
        {showAwards && <Text style={[styles.number, styles.value]}>{player.premios || 0}</Text>}
        <View style={styles.number}><Text style={[styles.value, styles.voteCount]}>{player.votos || 0}</Text></View>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  table: { backgroundColor: APP_COLORS.blanco, borderWidth: 1, borderColor: APP_COLORS.borde, borderRadius: 12, overflow: "hidden", marginTop: 10 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 40, paddingVertical: 8, paddingHorizontal: 7 },
  header: { backgroundColor: APP_COLORS.suave },
  bodyRow: { borderTopWidth: 1, borderColor: APP_COLORS.borde },
  alternate: { backgroundColor: APP_COLORS.fondo },
  rank: { width: 22, textAlign: "center" },
  player: { flex: 3, minWidth: 0, paddingHorizontal: 4 },
  team: { flex: 2, minWidth: 0, paddingHorizontal: 4 },
  teamCrest: { width: 28, height: 28, alignSelf: "center" },
  number: { flex: 1.25, minWidth: 0, textAlign: "center", paddingHorizontal: 2 },
  center: { textAlign: "center" },
  headerText: { color: APP_COLORS.azulOscuro, fontSize: 12, fontWeight: "800" },
  value: { color: APP_COLORS.texto, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  voteCount: { alignSelf: "center", textAlign: "center", minWidth: 28, paddingVertical: 3, paddingHorizontal: 5, borderRadius: 8, backgroundColor: APP_COLORS.cielo, color: APP_COLORS.azulOscuro },
  teamText: { color: APP_COLORS.textoSecundario, fontSize: 12, textAlign: "center" },
  empty: { color: APP_COLORS.textoSecundario, fontSize: 13, marginTop: 10 },
});
