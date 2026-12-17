import { APP_COLORS } from "../theme/colors";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { auth } from "../services/firebase";
import { getTeamsByDivision } from "../services/teams";
import { getFavoriteTeam, setTeamFavorite } from "../services/teamFavorites";
import { addFavoriteTeam } from "../utils/favoritesStorage";
import { safeImage, FALLBACK_TEAM } from "../utils/images";

export default function FavoriteTeamScreen() {
  const [division, setDivision] = useState("A"), [teams, setTeams] = useState([]), [selected, setSelected] = useState(null), [loading, setLoading] = useState(true), [saving, setSaving] = useState(false), [message, setMessage] = useState("");
  const uid = auth.currentUser?.uid;
  useEffect(() => {
    let active = true; setLoading(true); setMessage("");
    Promise.all([getTeamsByDivision(division), getFavoriteTeam(uid)]).then(([rows, favorite]) => { if (active) { setTeams(rows); setSelected(favorite); } }).catch(() => { if (active) setMessage("No pudimos cargar tu equipo favorito."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [division, uid]);
  const choose = async team => {
    if (!uid || saving || selected === team.id) return;
    setSaving(true); setMessage("");
    try { await setTeamFavorite({ teamId: team.id, userId: uid, divisionId: division, favorite: true }); await addFavoriteTeam(uid, team.id); setSelected(team.id); setMessage(`${team.name} es tu equipo favorito.`); }
    catch (error) { setMessage(error?.code === "permission-denied" ? "Firebase no permitió guardar el cambio de equipo." : "No pudimos guardar tu elección. Probá de nuevo."); }
    finally { setSaving(false); }
  };
  return <ScrollView style={s.background} contentContainerStyle={s.content}>
    <Text style={s.title}>Mi equipo favorito</Text><Text style={s.hint}>Elegí el cuadro al que apoyás. Cada cuenta suma una estrella; podés cambiar tu elección.</Text>
    <View style={s.divisions}>{["A", "B"].map(d => <Pressable accessibilityRole="button" accessibilityState={{ selected: d === division }} key={d} onPress={() => setDivision(d)} style={[s.div, d === division && s.active]}><Text style={[s.divText, d === division && s.activeText]}>División {d}</Text></Pressable>)}</View>
    {!!message && <Text accessibilityLiveRegion="polite" style={s.message}>{message}</Text>}
    {loading ? <ActivityIndicator color={APP_COLORS.campo} /> : teams.map(team => <Pressable accessibilityRole="button" accessibilityState={{ selected: selected === team.id, disabled: saving }} disabled={saving} key={team.id} onPress={() => choose(team)} style={s.row}>
      <View style={s.crestWrap}><Image source={safeImage(team.logoUrl, FALLBACK_TEAM)} style={s.crest} resizeMode="contain" /></View><Text style={s.name}>{team.name}</Text><Text style={s.action}>{selected === team.id ? "★ Tu equipo" : "Elegir"}</Text>
    </Pressable>)}
  </ScrollView>;
}
const s = StyleSheet.create({ background: { flex: 1, backgroundColor: APP_COLORS.suave }, content: { padding: 16, width: "100%", maxWidth: 820, alignSelf: "center", paddingBottom: 32 }, title: { color: APP_COLORS.texto, fontSize: 23, fontWeight: "900" }, hint: { color: APP_COLORS.textoSecundario, fontSize: 14, lineHeight: 20, marginTop: 7 }, divisions: { flexDirection: "row", gap: 8, marginVertical: 16 }, div: { backgroundColor: "#fff", padding: 11, borderRadius: 15, borderWidth: 1, borderColor: APP_COLORS.borde }, active: { backgroundColor: APP_COLORS.campo }, divText: { color: APP_COLORS.texto, fontWeight: "700" }, activeText: { color: "#fff" }, message: { color: APP_COLORS.texto, marginBottom: 10 }, row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: APP_COLORS.azulOscuro, borderRadius: 15, marginBottom: 8 }, crestWrap: { backgroundColor: "#fff", width: 44, height: 44, borderRadius: 22, justifyContent: "center", alignItems: "center" }, crest: { width: 36, height: 36 }, name: { color: "#fff", fontWeight: "800", flex: 1 }, action: { color: "#d8edff", fontWeight: "800" } });
