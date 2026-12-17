import { APP_COLORS } from "../theme/colors";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { getTeamsByDivision } from "../services/teams";
import { getTeamFavorites } from "../services/teamFavorites";
import { safeImage, FALLBACK_TEAM } from "../utils/images";

export default function FansRankingScreen() {
  const [division, setDivision] = useState("A"), [rows, setRows] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState(""), [countsError, setCountsError] = useState(false);
  useEffect(() => { let active = true; setLoading(true); setError(""); setCountsError(false); setRows([]);
    getTeamsByDivision(division).then(teams => { if (!active) return; setRows(teams.map(t => ({ ...t, stars: null }))); setLoading(false);
      getTeamFavorites(teams).then(counts => { const map = new Map(counts.map(c => [c.teamId, c.count])); if (active) setRows(teams.map(t => ({ ...t, stars: map.get(t.id) || 0 })).sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name))); }).catch(() => { if (active) setCountsError(true); });
    }).catch(() => { if (active) { setError("No pudimos cargar el ranking de hinchadas."); setLoading(false); } });
    return () => { active = false; };
  }, [division]);
  return <View style={s.container}><Text style={s.title}>Ranking de hinchadas</Text><Text style={s.hint}>Las estrellas que recibe cada equipo.</Text>
    <View style={s.divisions}>{["A", "B"].map(d => <Pressable accessibilityRole="button" accessibilityState={{ selected: d === division }} key={d} onPress={() => setDivision(d)} style={[s.div, d === division && s.active]}><Text style={[s.divText, d === division && s.activeText]}>División {d}</Text></Pressable>)}</View>
    {countsError && <Text style={s.hint}>No pudimos actualizar las estrellas.</Text>}
    {loading ? <ActivityIndicator color={APP_COLORS.campo} /> : error ? <Text style={s.hint}>{error}</Text> : <FlatList data={rows} keyExtractor={item => item.id} renderItem={({ item, index }) => <View style={s.row}><Text style={s.rank}>{item.stars == null ? "–" : index + 1}</Text><View style={s.crestWrap}><Image source={safeImage(item.logoUrl, FALLBACK_TEAM)} style={s.crest} resizeMode="contain" /></View><Text style={s.name}>{item.name}</Text><Text style={s.stars}>★ {item.stars ?? (countsError ? "—" : "…")}</Text></View>} />}
  </View>;
}
const s = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: APP_COLORS.fondo, width: "100%", maxWidth: 820, alignSelf: "center" },
  title: { color: APP_COLORS.texto, fontSize: 22, fontWeight: "900" },
  hint: { color: APP_COLORS.textoSecundario, marginTop: 5 },
  divisions: { flexDirection: "row", gap: 8, marginVertical: 15 },
  div: { backgroundColor: APP_COLORS.blanco, padding: 11, borderRadius: 15, borderWidth: 1, borderColor: APP_COLORS.borde },
  active: { backgroundColor: APP_COLORS.campo },
  divText: { color: APP_COLORS.texto, fontWeight: "700" },
  activeText: { color: APP_COLORS.blanco },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: APP_COLORS.blanco, borderWidth: 1, borderColor: APP_COLORS.borde, borderRadius: 15, marginBottom: 8 },
  rank: { color: APP_COLORS.campo, fontWeight: "800", width: 22, textAlign: "center" },
  crestWrap: { backgroundColor: APP_COLORS.suave, width: 44, height: 44, borderRadius: 22, justifyContent: "center", alignItems: "center" },
  crest: { width: 36, height: 36 },
  name: { color: APP_COLORS.texto, fontWeight: "800", flex: 1 },
  stars: { color: APP_COLORS.azulOscuro, fontWeight: "800", paddingVertical: 5, paddingHorizontal: 8, borderRadius: 8, backgroundColor: APP_COLORS.cielo },
});
