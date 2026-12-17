import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { auth } from "../services/firebase";
import { listenProfile } from "../services/profile";
import { APP_COLORS } from "../theme/colors";
import InstallAppButton from "../components/InstallAppButton";

import {YEAR} from "../utils/season";
const ITEMS = [
  { title: "Modo demostración", subtitle: "Probá goles y votaciones con datos ficticios", route: "Demo", icon: "play-circle-outline" },
  { title: "Temporada "+YEAR, subtitle: "Competencias, series y programación", route: "Season", icon: "trophy-outline" },
  { title: "Noticias", subtitle: "Comunicados y novedades", route: "News", icon: "newspaper-outline" },
  { title: "Resumen", subtitle: "Estadísticas del torneo", route: "Extras", icon: "stats-chart-outline" },
  { title: "Mi perfil", subtitle: "Tus datos y preferencias", route: "Profile", icon: "person-circle-outline" },
  { title: "Mi equipo favorito", subtitle: "Elegí o cambiá tu equipo", route: "FavoriteTeam", icon: "star-outline" },
];

function MenuRow({ item, onPress }) {
  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">
      <View style={styles.iconWrap}><Ionicons name={item.icon} size={21} color={APP_COLORS.campo} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{item.title}</Text>
        <Text style={styles.rowSubtitle}>{item.subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={APP_COLORS.textoSecundario} />
    </Pressable>
  );
}

export default function MoreScreen({ navigation }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(useCallback(() => {
    if (!auth.currentUser?.uid) { setProfile(null); setLoading(false); return; }
    setLoading(true);
    return listenProfile(auth.currentUser.uid, value => {
      setProfile(value);
      setLoading(false);
    });
  }, []));

  const hasResultAccess = profile?.role === "admin" || profile?.role === "corresponsal";
  const isAdmin = profile?.role === "admin";

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Más opciones</Text>
      <Text style={styles.subtitle}>Tu cuenta y otras secciones de la liga.</Text>

      {hasResultAccess ? (
        <View style={styles.adminSection}>
          <Text style={styles.sectionLabel}>HERRAMIENTAS DE CANCHA</Text>
          <MenuRow
            item={{ title: "Partidos y goles", subtitle: isAdmin ? "Programar fechas y cargar resultados" : "Cargar resultados del club asignado", route: "ResultsEntry", icon: "calendar-outline" }}
            onPress={() => navigation.navigate("ResultsEntry")}
          />
          {isAdmin ? <MenuRow item={{ title: "Gestionar votaciones", subtitle: "Programar apertura y cierre", icon: "trophy-outline" }} onPress={() => navigation.navigate("PollManagement")} /> : null}
          {isAdmin ? <MenuRow
            item={{ title: "Corresponsales", subtitle: "Dar o quitar acceso de carga", route: "Correspondents", icon: "people-outline" }}
            onPress={() => navigation.navigate("Correspondents")}
          /> : null}
        </View>
      ) : loading ? <ActivityIndicator color={APP_COLORS.campo} style={{ margin: 18 }} /> : null}

      <View style={styles.menuCard}>
        {ITEMS.map((item) => <MenuRow key={item.route} item={item} onPress={() => navigation.navigate(item.route)} />)}
        <MenuRow item={{ title: "Cerrar sesión", subtitle: "Salir de tu cuenta", icon: "log-out-outline" }} onPress={() => navigation.navigate("Logout")} />
      </View>
      <InstallAppButton compact />
      {!loading && !profile?.role ? (
        <Text style={styles.note}>Para cargar resultados, el administrador debe habilitar tu perfil como corresponsal.</Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: APP_COLORS.fondo },
  content: { padding: 16, paddingBottom: 32, maxWidth: 780, width: "100%", alignSelf: "center" },
  title: { color: APP_COLORS.texto, fontWeight: "900", fontSize: 24 },
  subtitle: { color: APP_COLORS.textoSecundario, fontSize: 12, marginTop: 4, marginBottom: 18 },
  adminSection: { backgroundColor: APP_COLORS.suave, borderRadius: 18, padding: 10, marginBottom: 14, borderWidth: 1, borderColor: APP_COLORS.borde },
  sectionLabel: { color: APP_COLORS.textoSecundario, fontSize: 9, fontWeight: "900", letterSpacing: 1, paddingHorizontal: 8, paddingTop: 4, paddingBottom: 4 },
  menuCard: { backgroundColor: "#fff", borderRadius: 18, borderWidth: 1, borderColor: APP_COLORS.suave, paddingHorizontal: 12 },
  row: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: APP_COLORS.suave, paddingVertical: 9 },
  iconWrap: { width: 38, height: 38, borderRadius: 12, backgroundColor: APP_COLORS.fondo, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: APP_COLORS.texto, fontSize: 13, fontWeight: "800" },
  rowSubtitle: { color: APP_COLORS.textoSecundario, fontSize: 10, marginTop: 3 },
  note: { marginTop: 14, color: APP_COLORS.textoSecundario, fontSize: 11, lineHeight: 16, textAlign: "center" },
});
