import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getTeamsByDivision } from "../services/teams";
import { safeImage, FALLBACK_TEAM } from "../utils/images";
import { APP_COLORS } from "../theme/colors";

export default function TeamsScreen({ navigation }) {
  const [division, setDivision] = useState("A"), [teams, setTeams] = useState([]), [error, setError] = useState(""), [loading, setLoading] = useState(true), [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true; setLoading(true); setError("");
    getTeamsByDivision(division).then(rows => { if (active) setTeams(rows); }).catch(() => { if (active) setError("No pudimos cargar los equipos."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [division, retry]);
  const renderTeam = useCallback(({ item }) => <Pressable accessibilityRole="button" style={s.row} onPress={() => navigation.navigate("TeamDetail", { division, teamId: item.id })}>
    <View style={s.crestWrap}><Image source={safeImage(item.logoUrl, FALLBACK_TEAM)} style={s.crest} resizeMode="contain" /></View>
    <View style={{ flex: 1 }}><Text style={s.name}>{item.name}</Text><Text style={s.sub}>Plantel, partidos y noticias</Text></View><Ionicons name="chevron-forward" size={20} color="#cfe5ff" />
  </Pressable>, [navigation, division]);
  return <View style={s.container}>
    <Text style={s.title}>Equipos</Text><Text style={s.hint}>Elegí un cuadro para conocer su plantel y sus partidos.</Text>
    <View style={s.divisions}>{["A", "B"].map(d => <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: d === division }} onPress={() => setDivision(d)} style={[s.div, d === division && s.active]}><Text style={[s.divText, d === division && s.activeText]}>División {d}</Text></Pressable>)}</View>
    {loading ? <ActivityIndicator color={APP_COLORS.campo} style={{ marginTop: 30 }} /> : error ? <Text onPress={() => setRetry(v => v + 1)} style={s.hint}>{error} Tocá para reintentar.</Text> : <FlatList data={teams} keyExtractor={item => item.id} renderItem={renderTeam} ListEmptyComponent={<Text style={s.hint}>Todavía no hay equipos en esta división.</Text>} contentContainerStyle={{ paddingBottom: 24 }} />}
  </View>;
}
const s = StyleSheet.create({
  container: { flex: 1, width: "100%", maxWidth: 820, alignSelf: "center", backgroundColor: APP_COLORS.fondo, padding: 16 },
  title: { color: APP_COLORS.texto, fontSize: 24, fontWeight: "900" }, hint: { color: APP_COLORS.textoSecundario, fontSize: 13, marginTop: 5 },
  divisions: { flexDirection: "row", gap: 8, marginVertical: 14 }, div: { padding: 11, borderRadius: 16, borderWidth: 1, borderColor: APP_COLORS.borde, backgroundColor: "#fff" }, active: { backgroundColor: APP_COLORS.campo, borderColor: APP_COLORS.campo }, divText: { color: APP_COLORS.texto, fontWeight: "700" }, activeText: { color: "#fff" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 13, borderRadius: 16, marginBottom: 9, backgroundColor: APP_COLORS.azulOscuro }, crestWrap: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }, crest: { width: 40, height: 40 }, name: { color: "#fff", fontSize: 16, fontWeight: "800" }, sub: { color: APP_COLORS.textoClaro, fontSize: 12, marginTop: 3 },
});
