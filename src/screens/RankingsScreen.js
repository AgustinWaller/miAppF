import { APP_COLORS } from "../theme/colors";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import VoteDivisionChoices from "./VoteDivisionChoices";

const items = [
  { title: "Jugador de la fecha", subtitle: "Resultados y ganadores de cada fecha", icon: "trophy-outline", route: "BestPlayer", params: { mode: "round" } },
  { title: "Jugador del año", subtitle: "Veces elegido y votos acumulados", icon: "medal-outline", route: "BestPlayer", params: { mode: "year" } },
  { title: "Goleadores", subtitle: "Los máximos anotadores", icon: "football-outline", route: "Scorers" },
  { title: "Hinchadas", subtitle: "Los equipos con más estrellas", icon: "star-outline", route: "FansRanking" },
];
export default function RankingsScreen({ navigation }) {
  return <ScrollView style={s.background} contentContainerStyle={s.content}>
    <Text style={s.title}>Rankings</Text><Text style={s.hint}>Los destacados de la liga, en un solo lugar.</Text>
    <VoteDivisionChoices onSelect={(division, mode) => navigation.navigate("BestPlayer", { division, mode })} />
    <View style={s.card}>{items.map(item => <Pressable accessibilityRole="button" key={item.title} style={s.row} onPress={() => navigation.navigate(item.route, item.params)}><View style={s.icon}><Ionicons name={item.icon} size={22} color={APP_COLORS.azulOscuro} /></View><View style={{ flex: 1 }}><Text style={s.rowTitle}>{item.title}</Text><Text style={s.rowSub}>{item.subtitle}</Text></View><Ionicons name="chevron-forward" size={19} color={APP_COLORS.textoSecundario} /></Pressable>)}</View>
  </ScrollView>;
}
const s = StyleSheet.create({ background: { flex: 1, backgroundColor: APP_COLORS.suave }, content: { padding: 16, paddingBottom: 32, maxWidth: 820, width: "100%", alignSelf: "center" }, title: { color: APP_COLORS.texto, fontSize: 25, fontWeight: "900" }, hint: { color: APP_COLORS.textoSecundario, marginTop: 5 }, vote: { backgroundColor: APP_COLORS.azulOscuro, borderRadius: 17, padding: 16, marginTop: 16 }, voteTitle: { color: "#fff", fontWeight: "900", fontSize: 18 }, voteInfo: { color: APP_COLORS.textoClaro, marginTop: 6, fontSize: 13 }, voteAction: { color: APP_COLORS.texto, backgroundColor: APP_COLORS.cielo, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, alignSelf: "flex-start", marginTop: 12, fontWeight: "800" }, card: { backgroundColor: "#fff", borderColor: APP_COLORS.suave, borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, marginTop: 16 }, row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, borderBottomWidth: 1, borderColor: APP_COLORS.suave }, icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: "#eaf3fd", alignItems: "center", justifyContent: "center" }, rowTitle: { color: APP_COLORS.texto, fontWeight: "800", fontSize: 15 }, rowSub: { color: APP_COLORS.textoSecundario, fontSize: 12, marginTop: 3 } });
