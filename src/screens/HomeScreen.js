import { listenFeaturedPoll } from "../services/votacion";
import { loadFavoriteTeams, subscribeFavorites } from "../utils/favoritesStorage";
import { auth } from "../services/firebase";
import MatchCard, { scorerLabels } from "../components/MatchCard";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { APP_COLORS } from "../theme/colors";
import { getMatchesByDivision, listenMatchesByDivision } from "../services/matches";
import { getTeamsByDivision } from "../services/teams";
import { getNewsByDivision } from "../services/news";
import { getPlayersByDivision } from "../services/players";
import { safeImage, FALLBACK_TEAM } from "../utils/images";

const dateValue = (value) => {
  if (value?.toDate) return value.toDate().getTime();
  const parsed = Date.parse(value || "");
  return Number.isNaN(parsed) ? 0 : parsed;
};

const dateLabel = (value, round) => {
  if (!value) return round ? `Jornada ${round}` : "Fecha a confirmar";
  const text = typeof value === "string" ? value : "";
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const valueDate = value?.toDate ? value.toDate() : new Date(value);
  if (!Number.isNaN(valueDate.getTime()) && text.length < 32) return valueDate.toLocaleDateString("es-UY");
  return round ? `Jornada ${round}` : "Fecha a confirmar";
};

export default function HomeScreen({ navigation }) {
  const [division, setDivision] = useState("A");
  const [expandedRound, setExpandedRound] = useState(null);
  const [matches, setMatches] = useState([]);
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [news, setNews] = useState([]);
  const [poll,setPoll]=useState(null), [favorites,setFavorites]=useState([]);
  useEffect(()=>listenFeaturedPoll(division,setPoll,()=>setPoll(null)),[division]);
  useFocusEffect(useCallback(()=>{
    let active = true;
    const uid = auth.currentUser?.uid;
    const stop = subscribeFavorites(uid, setFavorites);
    loadFavoriteTeams(uid).then(rows => { if (active) setFavorites(rows); });
    return () => { active = false; stop(); };
  },[]));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [matchRows, teamRows, newsRows, playerRows] = await Promise.all([
        getMatchesByDivision(division),
        getTeamsByDivision(division),
        getNewsByDivision(division),
        getPlayersByDivision(division),
      ]);
      setMatches(matchRows);
      setTeams(teamRows);
      setPlayers(playerRows);
      setNews(newsRows);
    } catch (err) {
      console.error("Home load error", err);
      setError("No pudimos cargar la información.");
    } finally {
      setLoading(false);
    }
  }, [division]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useFocusEffect(useCallback(() => listenMatchesByDivision(division, setMatches, error => {
    console.error("Home live matches error", error);
    setError("No pudimos actualizar los resultados.");
  }), [division]));

  const teamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const playersById = useMemo(() => new Map(players.map((player) => [String(player.id), player])), [players]);
  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) =>
      (dateValue(a.dateIso) - dateValue(b.dateIso)) || Number(a.fechaNumero || 0) - Number(b.fechaNumero || 0)
    ),
    [matches]
  );
  const completedMatches = [...sortedMatches].filter((match) => match.hasResult).sort((a, b) =>
    Number(b.fechaNumero || 0) - Number(a.fechaNumero || 0) || (dateValue(b.dateIso) - dateValue(a.dateIso))
  );
  const latestRound = completedMatches[0]?.fechaNumero;
  const recentResults = latestRound != null
    ? completedMatches.filter((match) => Number(match.fechaNumero) === Number(latestRound))
    : completedMatches.slice(0, 5);
  const roundKey = `${division}-${latestRound ?? "recientes"}`;
  const expanded = expandedRound === roundKey;
  const orderedResults = [...recentResults].sort((a,b) => Number(favorites.includes(b.localId)||favorites.includes(b.visitanteId))-Number(favorites.includes(a.localId)||favorites.includes(a.visitanteId)));
  const visibleResults = expanded ? orderedResults : orderedResults.slice(0, 2);
  const currentPoll = poll?.divisionId === division ? poll : null;
  const pendingMatches = sortedMatches.filter((match) => !match.hasResult);
  const nextMatch = pendingMatches.find((match) => dateValue(match.dateIso) >= Date.now()) || pendingMatches[0];
  const leadNews = news[0];
  const teamName = (id, fallback) => teamsById.get(id)?.name || fallback || id || "Equipo";
  const openMatchDetail = (match) => navigation.navigate("ScoreDetail", { division, match, jugadores: players });

  const MatchFeature = ({ item }) => item ? (
    <MatchCard played={item.hasResult} live={item.enJuego === true} onPress={() => openMatchDetail(item)}
      date={[item.fechaNumero ? `Fecha ${item.fechaNumero}` : null, item.dateIso ? dateLabel(item.dateIso, item.fechaNumero) : "Día a confirmar"].filter(Boolean).join(" · ")}
      home={{ name: teamName(item.localId, item.localName), logo: safeImage(teamsById.get(item.localId)?.logoUrl, FALLBACK_TEAM), goals: item.golesLocal, scorers: scorerLabels(item, "local", playersById), onPress: () => navigation.navigate("TeamDetail", { division, teamId: item.localId }) }}
      away={{ name: teamName(item.visitanteId, item.visitanteName), logo: safeImage(teamsById.get(item.visitanteId)?.logoUrl, FALLBACK_TEAM), goals: item.golesVisitante, scorers: scorerLabels(item, "visitante", playersById), onPress: () => navigation.navigate("TeamDetail", { division, teamId: item.visitanteId }) }} />
  ) : null;

  const ResultRow = ({ item }) => {
    const local = teamName(item.localId, item.localName);
    const away = teamName(item.visitanteId, item.visitanteName);
    return (
      <MatchCard played live={item.enJuego === true} onPress={() => openMatchDetail(item)}
        home={{ name: local, onPress: () => navigation.navigate("TeamDetail", {division,teamId:item.localId}), logo: safeImage(teamsById.get(item.localId)?.logoUrl, FALLBACK_TEAM),
          goals: item.golesLocal, scorers: scorerLabels(item, "local", playersById) }}
        away={{ name: away, onPress: () => navigation.navigate("TeamDetail", {division,teamId:item.visitanteId}), logo: safeImage(teamsById.get(item.visitanteId)?.logoUrl, FALLBACK_TEAM),
          goals: item.golesVisitante, scorers: scorerLabels(item, "visitante", playersById) }} />
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.pageHeading}>
        <View style={{ flex: 1 }}>
          <Text style={styles.pageTitle}>Resultados</Text>
        </View>
        <Pressable onPress={load} style={styles.refreshIcon} accessibilityLabel="Actualizar resultados">
          <Ionicons name="refresh-outline" size={19} color={APP_COLORS.campo} />
        </Pressable>
      </View>

      <View style={styles.divisionRow}>
        {["A", "B"].map((item) => (
          <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: division === item }} onPress={() => setDivision(item)} style={[styles.divisionButton, division === item && styles.divisionActive]}>
            <Text style={[styles.divisionText, division === item && styles.divisionTextActive]}>División {item}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? <ActivityIndicator color={APP_COLORS.campo} style={{ marginVertical: 36 }} /> : error ? (
        <Pressable onPress={load} style={styles.emptyCard}><Text style={styles.emptyText}>{error} Tocá para volver a intentar.</Text></Pressable>
      ) : (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{latestRound != null ? `Fecha ${latestRound}` : "Resultados recientes"}</Text>
            <Pressable onPress={() => navigation.navigate("Matches", { division, section: "partidos" })}><Text style={styles.link}>Todas las fechas</Text></Pressable>
          </View>
          {recentResults.length ? visibleResults.map((item) => <ResultRow key={item.id} item={item} />) : (
            <View style={styles.emptyCard}><Text style={styles.emptyText}>Todavía no hay resultados cargados para esta división.</Text></View>
          )}

          {recentResults.length > 2 && (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
              style={styles.showRound} onPress={() => setExpandedRound(expanded ? null : roundKey)}>
              <Text style={styles.link}>{expanded ? "Mostrar menos partidos" : `Ver los ${recentResults.length} resultados`}</Text>
              <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={16} color={APP_COLORS.campo} />
            </Pressable>
          )}

          <Pressable style={styles.voteBanner} onPress={() => navigation.navigate("BestPlayer", { division, mode: "vote" })} accessibilityRole="button">
            <View style={styles.voteIcon}><Ionicons name="trophy-outline" size={22} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.voteTitle}>{currentPoll?.phase === "abierta" ? "¡Votá al jugador de la fecha!" : "Jugador de la fecha"}</Text>
              <Text style={styles.voteSubtitle}>{currentPoll?.phase === "abierta" ? `${currentPoll.fechaNumero ? `Fecha ${currentPoll.fechaNumero} · ` : ""}Elegí a tu favorito.` : currentPoll?.phase === "programada" ? "La votación está programada." : "Mirá los resultados de la votación."}</Text>
            </View>
            <Text style={styles.voteAction}>{currentPoll?.phase === "abierta" ? "VOTAR" : "VER"}</Text>
          </Pressable>

          <Pressable style={[styles.shortcutCard, { marginTop: 12 }]} onPress={() => navigation.navigate("Rankings")} accessibilityRole="button">
            <Ionicons name="podium-outline" size={23} color={APP_COLORS.campo} /><View style={{ flex: 1 }}><Text style={styles.shortcutTitle}>Ver rankings</Text><Text style={styles.shortcutSubtitle}>Jugadores, goleadores e hinchadas</Text></View><Ionicons name="chevron-forward" size={20} color="#758078" />
          </Pressable>
          {!favorites.length && <Pressable style={[styles.shortcutCard, { marginTop: 9 }]} onPress={() => navigation.navigate("FavoriteTeam")} accessibilityRole="button"><Ionicons name="star-outline" size={23} color={APP_COLORS.campo} /><View style={{ flex: 1 }}><Text style={styles.shortcutTitle}>Elegí tu equipo favorito</Text><Text style={styles.shortcutSubtitle}>Sumá tu estrella a la hinchada</Text></View><Ionicons name="chevron-forward" size={20} color="#758078" /></Pressable>}

          <View style={[styles.sectionHeader, { marginTop: 22 }]}>
            <Text style={styles.sectionTitle}>Próximos partidos</Text>
            <Pressable onPress={() => navigation.navigate("Matches", { division, section: "partidos" })}><Text style={styles.link}>Ver calendario</Text></Pressable>
          </View>
          <MatchFeature item={nextMatch} label="PRÓXIMO PARTIDO" />
          {!nextMatch ? <View style={styles.emptyCard}><Text style={styles.emptyText}>No hay partidos pendientes cargados.</Text></View> : null}

          <View style={[styles.sectionHeader, { marginTop: 22 }]}>
            <Text style={styles.sectionTitle}>Posiciones</Text>
            <Pressable onPress={() => navigation.navigate("Matches", { division, section: "posiciones" })}><Text style={styles.link}>Ver tabla</Text></Pressable>
          </View>
          <Pressable style={styles.shortcutCard} onPress={() => navigation.navigate("Matches", { division, section: "posiciones" })}>
            <Ionicons name="podium-outline" size={23} color={APP_COLORS.campo} />
            <View style={{ flex: 1 }}><Text style={styles.shortcutTitle}>Tabla de la División {division}</Text><Text style={styles.shortcutSubtitle}>Puntos y estadísticas por equipo</Text></View>
            <Ionicons name="chevron-forward" size={20} color="#758078" />
          </Pressable>

          <View style={[styles.sectionHeader, { marginTop: 22 }]}>
            <Text style={styles.sectionTitle}>Noticias</Text>
            <Pressable onPress={() => navigation.navigate("News")}><Text style={styles.link}>Ver todas</Text></Pressable>
          </View>
          {leadNews ? (
            <Pressable style={styles.newsCard} onPress={() => navigation.navigate("NewsDetail", { news: leadNews })}>
              {leadNews.imageUrl ? <Image source={{ uri: leadNews.imageUrl }} style={styles.newsImage} /> : <View style={[styles.newsImage, styles.newsPlaceholder]}><Ionicons name="newspaper-outline" size={34} color="#5D8A63" /></View>}
              <View style={styles.newsBody}>
                <Text style={styles.newsDate}>{dateLabel(leadNews.dateIso)}</Text>
                <Text style={styles.newsTitle} numberOfLines={2}>{leadNews.title || "Novedades del torneo"}</Text>
                {leadNews.body ? <Text style={styles.newsSnippet} numberOfLines={2}>{leadNews.body}</Text> : null}
              </View>
            </Pressable>
          ) : <View style={styles.emptyCard}><Text style={styles.emptyText}>Todavía no hay noticias para esta división.</Text></View>}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  voteRankingCard: { backgroundColor: "#0b4b98", borderRadius: 16, borderWidth: 1, borderColor: "#326dae", padding: 14, marginTop: 10 },
  voteRankingTitle: { color: "#fff", fontWeight: "800", fontSize: 16 },
  voteRankingSubtitle: { color: "#d5eaff", fontSize: 12, marginTop: 5 },
  voteRankingHeading: { color: "#fff", fontWeight: "800", fontSize: 14, marginTop: 16 },
  container: { flex: 1, backgroundColor: APP_COLORS.fondo },
  content: { padding: 16, paddingBottom: 32, maxWidth: 820, width: "100%", alignSelf: "center" },
  pageHeading: { flexDirection: "row", alignItems: "center", marginBottom: 11 },
  pageTitle: { color: APP_COLORS.texto, fontWeight: "900", fontSize: 29 },
  refreshIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: "#fff", borderWidth: 1, borderColor: "#dcecdf", alignItems: "center", justifyContent: "center" },
  divisionRow: { flexDirection: "row", gap: 9, marginBottom: 15 },
  divisionButton: { minHeight: 44, justifyContent: "center", paddingVertical: 9, paddingHorizontal: 15, borderWidth: 1, borderColor: "#cfe0d0", backgroundColor: "#fff", borderRadius: 18 },
  divisionActive: { backgroundColor: APP_COLORS.campo, borderColor: APP_COLORS.campo },
  divisionText: { color: APP_COLORS.texto, fontWeight: "700", fontSize: 12 },
  divisionTextActive: { color: "#fff" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 9 },
  sectionTitle: { color: APP_COLORS.texto, fontSize: 17, fontWeight: "800" },
  link: { color: APP_COLORS.campo, fontSize: 12, fontWeight: "800" },
  showRound: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  scorerShortcut: { backgroundColor: "#0b4b98", borderRadius: 16, borderWidth: 1, borderColor: "#326dae", padding: 14, marginTop: 9 },
  scorerHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  scorerHeading: { flexDirection: "row", alignItems: "center", gap: 9, flexShrink: 1 },
  scorerIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: "#edf7ee", alignItems: "center", justifyContent: "center" },
  scorerTitle: { color: "#fff", fontWeight: "800", fontSize: 15 },
  scorerColumns: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: "#e3ede5", marginTop: 14, paddingBottom: 7 },
  scorerColumnRank: { width: 29, color: "#d5eaff", fontSize: 10, fontWeight: "800", textAlign: "center" },
  scorerColumnPlayer: { flex: 1, color: "#d5eaff", fontSize: 10, fontWeight: "800", marginLeft: 8 },
  scorerColumnGoals: { width: 44, color: "#d5eaff", fontSize: 10, fontWeight: "800", textAlign: "center" },
  scorerRow: { flexDirection: "row", alignItems: "center", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: "#edf3ee" },
  scorerRank: { width: 29, textAlign: "center", color: "#d5eaff", fontWeight: "900", fontSize: 15 },
  scorerPlayer: { flex: 1, minWidth: 0, marginLeft: 8, paddingRight: 8 },
  scorerName: { color: "#fff", fontSize: 14, fontWeight: "800", lineHeight: 19 },
  scorerTeam: { color: "#586b5f", fontSize: 12, lineHeight: 17, marginTop: 1 },
  scorerGoals: { width: 44, textAlign: "center", color: "#fff", fontWeight: "900", fontSize: 18, fontVariant: ["tabular-nums"] },
  scorerEmpty: { color: "#d5eaff", fontSize: 13, marginTop: 14 },
  voteBanner: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#0b4a2c", borderRadius: 17, padding: 13, marginTop: 7 },
  voteIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.16)", alignItems: "center", justifyContent: "center" },
  voteTitle: { color: "#fff", fontSize: 17, fontWeight: "900" },
  voteSubtitle: { color: "#d5e8d8", fontSize: 13, lineHeight: 18, marginTop: 3 },
  voteAction: { color: "#092f20", backgroundColor: "#cceea3", borderRadius: 8, paddingVertical: 7, paddingHorizontal: 10, fontSize: 12, fontWeight: "900", letterSpacing: 0.5 },
  emptyCard: { backgroundColor: "#fff", borderRadius: 14, padding: 15, borderWidth: 1, borderColor: "#e0e9e0" },
  emptyText: { color: "#637268", textAlign: "center", fontSize: 12 },
  shortcutCard: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: "#dcecdf", padding: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  shortcutTitle: { color: APP_COLORS.texto, fontWeight: "800", fontSize: 13 },
  shortcutSubtitle: { color: "#718076", fontSize: 11, marginTop: 3 },
  newsCard: { backgroundColor: "#fff", borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: "#dcecdf" },
  newsImage: { width: "100%", height: 150, backgroundColor: "#e2efe4" },
  newsPlaceholder: { alignItems: "center", justifyContent: "center" },
  newsBody: { padding: 13 },
  newsDate: { color: APP_COLORS.campo, fontSize: 10, fontWeight: "700" },
  newsTitle: { color: APP_COLORS.texto, fontWeight: "800", fontSize: 15, marginTop: 4 },
  newsSnippet: { color: "#56655a", fontSize: 12, lineHeight: 17, marginTop: 5 },
});
