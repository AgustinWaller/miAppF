import { useSeason } from "../services/season";
import { NAMES, LEAGUES } from "../utils/season";
import CompetitionPicker from "../components/CompetitionPicker";
// src/screens/StandingsScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  Pressable,
  useWindowDimensions,
  Image,
  ScrollView,
} from "react-native";
import { shareContent } from "../utils/share";
import { showMessage } from "../utils/userMessage";
import { APP_COLORS } from "../theme/colors";
import { safeImage, FALLBACK_TEAM } from "../utils/images";

const normalizeKey = (value) => {
  const raw = String(value || "");
  if (typeof raw.normalize === "function") {
    return raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }
  return raw.toLowerCase();
};

const STAT_FIELDS = [
  { key: "pj", label: "PJ" },
  { key: "pg", label: "PG" },
  { key: "pe", label: "PE" },
  { key: "pp", label: "PP" },
  { key: "gf", label: "GF" },
  { key: "gc", label: "GC" },
  { key: "dg", label: "DG" },
  { key: "pts", label: "PTS" },
];
const STAT_CELL_WIDTH = 54;

export default function StandingsScreen({ route }) {
  const { width } = useWindowDimensions();
  const compact = width < 560;
  const [division, setDivision] = useState(route?.params?.division==="B"?"B":"A");
  useEffect(() => { if (["A","B"].includes(route?.params?.division)) setDivision(route.params.division); }, [route?.params?.division]);
  const [view,setView] = useState("anual");
  const {plan,teams,error} = useSeason();
  const teamDocs = teams || [];
  const loading = !plan && !error;
  const rows = plan?.tables[view+division]?.rows || [];
  const title = (NAMES[view] || "Anual") + " · División " + division;
  const teamsLookup = useMemo(() => {
    const map = new Map();
    teamDocs.forEach((team) => {
      map.set(team.id, team);
      map.set(normalizeKey(team.id), team);
    });
    return map;
  }, [teamDocs]);

  const shareStandings = useCallback(() => {
    if (!rows.length) return;
    const payload = rows
      .slice(0, 10)
      .map(
        (team, idx) =>
          `${idx + 1}. ${team.name} - ${team.pts} pts (PJ ${team.pj}, GF ${team.gf}, GC ${team.gc})`
      )
      .join("\n");
    shareContent({
      title: `${title}`,
      message: `${title}\n${payload}`,
    }).catch(() => showMessage("Error", "No se pudo compartir la tabla."));
  }, [rows, title]);

  const renderRow = ({ item, index }) => {
    const doc =
      teamsLookup.get(item.teamId) ||
      teamsLookup.get(normalizeKey(item.teamId));
    const logo = safeImage(
      doc?.logoUrl || doc?.logoURL || doc?.logo || "",
      FALLBACK_TEAM
    );
    return (
      <View style={[styles.row, index % 2 === 0 ? styles.rowEven : styles.rowOdd]}>
        <View style={styles.teamCol}>
          <Image source={logo} style={styles.teamLogo} />
          <View style={{ flex: 1 }}>
            <Text style={styles.teamName} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.teamPos}>#{index + 1}</Text>
          </View>
        </View>
        {STAT_FIELDS.map((field, idx) => (
          <View
            key={field.key}
            style={[
              styles.statCellWrapper,
              idx > 0 && styles.statSeparator,
              field.key === "pts" && styles.pointsWrapper,
            ]}
          >
            <Text style={[styles.statCell, field.key === "pts" && styles.pointsCell]}>
              {item[field.key]}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  const renderCompactRow = ({ item, index }) => {
    const doc = teamsLookup.get(item.teamId) || teamsLookup.get(normalizeKey(item.teamId));
    const logo = safeImage(doc?.logoUrl || doc?.logoURL || doc?.logo || "", FALLBACK_TEAM);
    return (
      <View
        style={styles.compactCard}
      >
        <View style={styles.compactMainRow}>
          <Text style={styles.compactPosition}>{index + 1}</Text>
          <Image source={logo} style={styles.compactLogo} />
          <Text style={styles.compactTeamName} numberOfLines={1}>{item.name}</Text>
          <View style={styles.compactPoints}>
            <Text style={styles.compactPointsValue}>{item.pts}</Text>
            <Text style={styles.compactPointsLabel}>PTS</Text>
          </View>
        </View>
        <View style={styles.compactStats}>
            {STAT_FIELDS.filter((field) => field.key !== "pts").map((field) => (
              <View key={field.key} style={styles.compactStat}>
                <Text style={styles.compactStatValue}>{item[field.key]}</Text>
                <Text style={styles.compactStatLabel}>{field.label}</Text>
              </View>
            ))}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.divRow}>
        {["A", "B"].map((d) => (
          <TouchableOpacity
            key={d}
            style={[styles.divBtn, division === d && styles.divBtnActive]}
            onPress={() => setDivision(d)}
          >
            <Text style={[styles.divText, division === d && styles.divTextActive]}>{d}</Text>
          </TouchableOpacity>
        ))}

        <TouchableOpacity style={styles.shareBtn} onPress={shareStandings} disabled={!rows.length}>
          <Text style={styles.shareText}>Compartir</Text>
        </TouchableOpacity>
      </View>

      <CompetitionPicker items={["anual",...LEAGUES]} value={view} onChange={setView}/>
      {loading ? (
        <ActivityIndicator size="large" color={APP_COLORS.campo} style={{ marginTop: 24 }} />
      ) : error ? (
        <Text style={styles.empty}>
          {error}
        </Text>
      ) : (
        compact ? (
          <>
            <View style={styles.compactHeader}>
              <Text style={styles.compactTitle}>{title}</Text>
              <Text style={styles.compactSubtitle}>PJ: jugados · PG: ganados · PE: empatados · PP: perdidos{"\n"}GF: goles a favor · GC: goles en contra · DG: diferencia</Text>
            </View>
            <FlatList
              data={rows}
              keyExtractor={(r) => r.teamId}
              renderItem={renderCompactRow}
              ListEmptyComponent={<Text style={styles.empty}>Todavía no hay equipos o resultados.</Text>}
              contentContainerStyle={{ paddingBottom: 24 }}
            />
          </>
        ) : (
          <View style={styles.tableCard}>
            <Text style={styles.tableTitle}>{title}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.tableInner}>
                <View style={styles.headerRow}>
                  <Text style={[styles.headerCell, styles.headerTeam]}>Equipo</Text>
                  {STAT_FIELDS.map((field, idx) => (
                    <View
                      key={field.key}
                      style={[
                        styles.headerStatCell,
                        idx > 0 && styles.headerDivider,
                        field.key === "pts" && styles.pointsHeaderCell,
                      ]}
                    >
                      <Text style={[styles.headerCell, field.key === "pts" && styles.pointsCell]}>
                        {field.label}
                      </Text>
                    </View>
                  ))}
                </View>
                <FlatList
                  data={rows}
                  keyExtractor={(r) => r.teamId}
                  renderItem={renderRow}
                  ListEmptyComponent={<Text style={styles.empty}>Sin datos.</Text>}
                  contentContainerStyle={{ paddingBottom: 24 }}
                />
              </View>
            </ScrollView>
          </View>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: APP_COLORS.fondo },
  divRow: { flexDirection: "row", gap: 12, marginBottom: 12, alignItems: "center" },
  divBtn: {
    borderWidth: 1,
    borderColor: APP_COLORS.campo,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: APP_COLORS.blanco,
  },
  divBtnActive: { backgroundColor: APP_COLORS.campo },
  divText: { color: APP_COLORS.texto, fontWeight: "700" },
  divTextActive: { color: APP_COLORS.blanco },
  shareBtn: {
    marginLeft: "auto",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: APP_COLORS.campo,
    backgroundColor: APP_COLORS.blanco,
  },
  shareText: { color: APP_COLORS.campo, fontWeight: "700" },
  tableCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: APP_COLORS.borde,
    backgroundColor: APP_COLORS.blanco,
    padding: 12,
  },
  tableInner: { paddingRight: 16, minWidth: 680 },
  tableTitle: {
    textAlign: "center",
    color: APP_COLORS.azulOscuro,
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: APP_COLORS.suave,
    borderRadius: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 6,
    columnGap: 6,
  },
  headerCell: { color: APP_COLORS.azulOscuro, fontWeight: "800", fontSize: 12 },
  headerTeam: { width: 220, textAlign: "left" },
  headerStatCell: {
    minWidth: STAT_CELL_WIDTH,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    borderRadius: 6,
  },
  headerDivider: { borderLeftWidth: 0.5, borderColor: APP_COLORS.borde },
  pointsHeaderCell: { backgroundColor: APP_COLORS.cielo },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    marginBottom: 4,
    columnGap: 6,
  },
  rowEven: { backgroundColor: APP_COLORS.blanco },
  rowOdd: { backgroundColor: APP_COLORS.fondo },
  teamCol: { flexDirection: "row", alignItems: "center", gap: 8, width: 220, flexShrink: 0 },
  teamLogo: { width: 36, height: 36, borderRadius: 18, backgroundColor: APP_COLORS.blanco },
  teamName: { color: APP_COLORS.texto, fontWeight: "700", fontSize: 14, maxWidth: 170 },
  teamPos: { color: APP_COLORS.textoSecundario, fontSize: 11 },
  statCellWrapper: {
    minWidth: STAT_CELL_WIDTH,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  statSeparator: { borderLeftWidth: 0.5, borderColor: APP_COLORS.borde },
  statCell: {
    textAlign: "center",
    color: APP_COLORS.texto,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  pointsWrapper: { backgroundColor: APP_COLORS.cielo, borderRadius: 6 },
  pointsCell: { color: APP_COLORS.azulOscuro, fontWeight: "800" },
  empty: { textAlign: "center", marginTop: 32, color: APP_COLORS.texto },
  compactHeader: { paddingVertical: 10, paddingHorizontal: 4 },
  compactTitle: { color: APP_COLORS.texto, fontSize: 20, fontWeight: "800" },
  compactSubtitle: { color: APP_COLORS.textoSecundario, marginTop: 3, fontSize: 12 },
  compactCard: { backgroundColor: APP_COLORS.blanco, borderRadius: 16, padding: 12, marginBottom: 9, borderWidth: 1, borderColor: APP_COLORS.borde },
  compactMainRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  compactPosition: { width: 22, color: APP_COLORS.campo, fontWeight: "800", textAlign: "center" },
  compactLogo: { width: 36, height: 36, borderRadius: 18, backgroundColor: APP_COLORS.blanco },
  compactTeamName: { flex: 1, color: APP_COLORS.texto, fontWeight: "800", fontSize: 14 },
  compactPoints: { minWidth: 48, alignItems: "center", borderRadius: 11, backgroundColor: APP_COLORS.cielo, paddingVertical: 5, paddingHorizontal: 8 },
  compactPointsValue: { color: APP_COLORS.campo, fontSize: 18, fontWeight: "900" },
  compactPointsLabel: { color: APP_COLORS.textoSecundario, fontSize: 9, fontWeight: "800" },
  compactHint: { color: APP_COLORS.textoSecundario, fontSize: 10, marginTop: 6, marginLeft: 32 },
  compactStats: { flexDirection: "row", justifyContent: "space-between", marginTop: 10, borderTopWidth: 1, borderColor: APP_COLORS.borde, paddingTop: 9 },
  compactStat: { alignItems: "center", minWidth: 30 },
  compactStatValue: { color: APP_COLORS.texto, fontWeight: "800", fontSize: 13, fontVariant: ["tabular-nums"] },
  compactStatLabel: { color: APP_COLORS.textoSecundario, fontSize: 11, marginTop: 2 },
});
