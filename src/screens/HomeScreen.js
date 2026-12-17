import { LinearGradient } from "expo-linear-gradient";
import {useSeason} from "../services/season";
import {YEAR, NAMES, matchLabel, matchSchedule, resolution, ORDER} from "../utils/season";
import { listenFeaturedPoll, listenMyVote } from "../services/votacion";
import { loadFavoriteTeams, subscribeFavorites } from "../utils/favoritesStorage";
import { auth } from "../services/firebase";
import MatchCard, { scorerLabels } from "../components/MatchCard";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { onAuthStateChanged } from "firebase/auth";
import { APP_COLORS } from "../theme/colors";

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
  const {plan, matches:seasonMatches, teams:seasonTeams, error:seasonError} = useSeason();
  const current = plan?.current || "supercopa";
  const matches = useMemo(()=>(seasonMatches || []).filter(m=>m.divisionId===division || m.divisionId==="AB"),[seasonMatches,division]);
  const teams = seasonTeams || [];
  const [players, setPlayers] = useState([]);
  const [news, setNews] = useState([]);
  const [poll,setPoll]=useState(null), [favorites,setFavorites]=useState([]);
  const [userId, setUserId] = useState(() => auth.currentUser?.uid);
  const [myVote, setMyVote] = useState(null);
  const currentPoll = poll?.divisionId === division ? poll : null;
  const openPollId = currentPoll?.phase === "abierta" ? currentPoll.id : null;

  useEffect(() => onAuthStateChanged(auth, user => setUserId(user?.uid)), []);
  useEffect(()=>listenFeaturedPoll(division,setPoll,()=>setPoll(null)),[division]);
  useEffect(() => {
    if (!openPollId || !userId) return;
    const updateVote = voted => setMyVote({ pollId: openPollId, userId, voted });
    return listenMyVote(openPollId, userId, updateVote, () => updateVote(null));
  }, [openPollId, userId]);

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
      const [newsRows, playerRows] = await Promise.all([
        getNewsByDivision(division),
        getPlayersByDivision("AB"),
      ]);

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
  const teamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const playersById = useMemo(() => new Map(players.map((player) => [String(player.id), player])), [players]);
  const sortedMatches = useMemo(
    () => [...matches].sort((a, b) =>
      (dateValue(a.dateIso) - dateValue(b.dateIso)) || String(a.time).localeCompare(String(b.time)) || Number(a.fechaNumero || 0) - Number(b.fechaNumero || 0)
    ),
    [matches]
  );
  const completedMatches = [...sortedMatches].filter((match) => match.hasResult).sort((a, b) =>
    Number(!!b.enJuego)-Number(!!a.enJuego) || dateValue(b.dateIso) - dateValue(a.dateIso) || ORDER.indexOf(b.competition)-ORDER.indexOf(a.competition) || b.fechaNumero-a.fechaNumero
  );
  const latestRound = completedMatches[0]?.fechaNumero;
  const latest = completedMatches[0];
  const recentLabel = latest?.stage==="group" ? "Copa Colonia · Fecha "+latestRound
    : latest?.stage==="semi" ? NAMES[latest.competition]+" · Semifinales"
    : latest?.stage==="quarter" ? "Copa Colonia · Cuartos de final" : latest && matchLabel(latest);
  const recentResults = latestRound != null
    ? completedMatches.filter((match) => match.competition===completedMatches[0].competition && match.stage===completedMatches[0].stage && Number(match.fechaNumero) === Number(latestRound))
    : completedMatches.slice(0, 5);
  const roundKey = `${division}-${completedMatches[0]?.competition}-${latestRound ?? "recientes"}`;
  const expanded = expandedRound === roundKey;
  const orderedResults = [...recentResults].sort((a,b) => Number(favorites.includes(b.localId)||favorites.includes(b.visitanteId))-Number(favorites.includes(a.localId)||favorites.includes(a.visitanteId)));
  const visibleResults = expanded ? orderedResults : orderedResults.slice(0, 2);
  const voted = myVote?.pollId === openPollId && myVote?.userId === userId ? myVote.voted : null;
  const canVote = Boolean(openPollId) && voted === false;
  const voteTitle = voted ? "Ya votaste" : canVote ? "¡Votá al jugador de la fecha!" : "Jugador de la fecha";
  let voteSubtitle = "Mirá los resultados de la votación.";
  if (openPollId) {
    const round = currentPoll.fechaNumero ? matchLabel(currentPoll)+" · " : "";
    const status = voted ? "Tu voto está registrado." : canVote ? "Elegí a tu favorito." : "Consultá la votación.";
    voteSubtitle = round + status;
  } else if (currentPoll?.phase === "programada") {
    voteSubtitle = "La votación está programada.";
  }
  const pendingMatches = sortedMatches.filter((match) => !match.hasResult);
  const nextMatch = pendingMatches.find(m=>Date.parse(m.dateIso+"T"+m.time+":00-03:00")>=Date.now()) || pendingMatches[0];
  const leadNews = news[0];
  const featured = matches.find(m=>m.competition===current && m.enJuego)
    || pendingMatches.find(m=>m.competition===current)
    || plan?.slots.find(s=>s.competition===current && !s.match && (s.divisionId==="AB" || s.divisionId===division))
    || completedMatches.find(m=>m.competition===current);
  const kickoff = current==="supercopa" && !featured?.hasResult;
  const teamName = (id, fallback) => teamsById.get(id)?.name || fallback || id || "Equipo";
  const openMatchDetail = (match) => navigation.navigate("ScoreDetail", { division:match.divisionId, match, jugadores: players });

  const MatchFeature = ({ item }) => item ? (
    <MatchCard played={item.hasResult} live={item.enJuego === true} onPress={() => openMatchDetail(item)}
      date={[matchLabel(item),matchSchedule(item)].join(" · ")}
      home={{ name: teamName(item.localId, item.localName), logo: safeImage(teamsById.get(item.localId)?.logoUrl, FALLBACK_TEAM), goals: item.golesLocal, scorers: scorerLabels(item, "local", playersById), onPress: () => navigation.navigate("TeamDetail", {division:teamsById.get(item.localId)?.divisionId,teamId:item.localId}) }}
      away={{ name: teamName(item.visitanteId, item.visitanteName), logo: safeImage(teamsById.get(item.visitanteId)?.logoUrl, FALLBACK_TEAM), goals: item.golesVisitante, scorers: scorerLabels(item, "visitante", playersById), onPress: () => navigation.navigate("TeamDetail", {division:teamsById.get(item.visitanteId)?.divisionId,teamId:item.visitanteId}) }} />
  ) : null;

  const ResultRow = ({ item }) => {
    const local = teamName(item.localId, item.localName);
    const away = teamName(item.visitanteId, item.visitanteName);
    return (
      <MatchCard played date={resolution(item)} live={item.enJuego === true} onPress={() => openMatchDetail(item)}
        home={{ name: local, onPress: () => navigation.navigate("TeamDetail", {division:teamsById.get(item.localId)?.divisionId,teamId:item.localId}), logo: safeImage(teamsById.get(item.localId)?.logoUrl, FALLBACK_TEAM),
          goals: item.golesLocal, scorers: scorerLabels(item, "local", playersById) }}
        away={{ name: away, onPress: () => navigation.navigate("TeamDetail", {division:teamsById.get(item.visitanteId)?.divisionId,teamId:item.visitanteId}), logo: safeImage(teamsById.get(item.visitanteId)?.logoUrl, FALLBACK_TEAM),
          goals: item.golesVisitante, scorers: scorerLabels(item, "visitante", playersById) }} />
    );
  };

  return (
    <LinearGradient colors={["#AFD5FF","#DBEBFF","#F3F8FF"]} style={{flex:1}}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {[0,1,2,3].map(i=><View key={i} style={{position:"absolute",width:i%2?12:65,height:"210%",top:"-55%",left:(i*27+6)+"%",transform:[{rotate:"34deg"}],backgroundColor:"rgba(255,255,255,0.16)"}}/>)}
    </View>
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.pageHeading}>
        <View style={styles.leagueCrestWrap}>
          <Image source={require("../../assets/escudo-liga-colonia.png")} resizeMode="contain" style={styles.leagueCrest} />
        </View>
        <View style={styles.headingCopy}>
          <Text style={styles.leagueName}>Liga de Fútbol de Colonia</Text>
          <Text accessibilityRole="header" style={[styles.pageTitle,{fontSize:20}]}>Temporada {YEAR}</Text>
        </View>
        <Pressable onPress={load} style={styles.refreshIcon} accessibilityRole="button" accessibilityLabel="Actualizar resultados">
          <Ionicons name="refresh-outline" size={20} color={APP_COLORS.blanco} />
        </Pressable>
      </View>

      <Pressable accessibilityRole="button" onPress={()=>navigation.navigate("Season",{division,competition:current})}>
        <LinearGradient start={{x:0,y:0}} end={{x:1,y:1}} colors={["#102D69","#18499C","#2676CD"]} style={styles.hero}>
          {[0,1].map(i=><View key={i} style={{position:"absolute",right:i?8:108,top:-100,width:i?70:27,height:480,transform:[{rotate:"34deg"}],backgroundColor:"#ffffff0c"}}/>)}
          <Text style={styles.kicker}>{featured?.enJuego ? "EN JUEGO" : kickoff ? "INICIO DE TEMPORADA" : (plan?.status[current] || "Temporada").toUpperCase()}</Text>
          <Text style={styles.heroTitle}>{NAMES[current]}</Text>
          {featured && <View style={styles.faceoff}>
            {[featured.localId,featured.visitanteId].map((id,index)=><React.Fragment key={id}>
              {index===1 && <Text style={styles.vs}>{featured.hasResult ? featured.golesLocal+" – "+featured.golesVisitante : "VS"}</Text>}
              <View style={{flex:1,alignItems:"center",gap:9}}>
                <View style={styles.crestCircle}><Image source={safeImage(teamsById.get(id)?.logoUrl,FALLBACK_TEAM)} resizeMode="contain" style={{width:45,height:45}}/></View>
                <Text style={styles.club}>{teamName(id)}</Text>
              </View>
            </React.Fragment>)}
          </View>}
          <View style={styles.heroBottom}>
            <Text style={{color:"#EEF6FF",flex:1,fontSize:13,lineHeight:18}}>{seasonError || (featured?.dateIso ? matchSchedule(featured) : featured ? "Fecha y cancha a confirmar" : "Competencias y cruces")}</Text>
            <Text style={{fontSize:13,color:"white",fontWeight:"800"}}>Ver torneo  ›</Text>
          </View>
        </LinearGradient>
      </Pressable>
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
          {recentResults.length>0 && <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{latestRound != null ? recentLabel : "Resultados recientes"}</Text>
            <Pressable onPress={() => navigation.navigate("Matches", { division:completedMatches[0]?.divisionId || division, competition:completedMatches[0]?.competition || "all", section:"partidos" })}><Text style={styles.link}>Todas las fechas</Text></Pressable>
          </View>}
          {visibleResults.map((item) => <ResultRow key={item.id} item={item} />)}

          {recentResults.length > 2 && (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
              style={styles.showRound} onPress={() => setExpandedRound(expanded ? null : roundKey)}>
              <Text style={styles.link}>{expanded ? "Mostrar menos partidos" : `Ver los ${recentResults.length} resultados`}</Text>
              <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={16} color={APP_COLORS.campo} />
            </Pressable>
          )}

          {currentPoll && <Pressable style={styles.voteBanner} onPress={() => navigation.navigate("BestPlayer", { division, mode: voted ? "round" : "vote" })} accessibilityRole="button">
            <View style={styles.voteIcon}><Ionicons name="trophy-outline" size={22} color={APP_COLORS.campo} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.voteTitle} accessibilityLiveRegion="polite">{voteTitle}</Text>
              <Text style={styles.voteSubtitle}>{voteSubtitle}</Text>
            </View>
            <Text style={styles.voteAction}>{canVote ? "VOTAR" : "VER"}</Text>
          </Pressable>}

          <Pressable style={[styles.shortcutCard, { marginTop: 12 }]} onPress={() => navigation.navigate("Rankings")} accessibilityRole="button">
            <Ionicons name="podium-outline" size={23} color={APP_COLORS.campo} /><View style={{ flex: 1 }}><Text style={styles.shortcutTitle}>Ver rankings</Text><Text style={styles.shortcutSubtitle}>Jugadores, goleadores e hinchadas</Text></View><Ionicons name="chevron-forward" size={20} color={APP_COLORS.textoSecundario} />
          </Pressable>
          {!favorites.length && <Pressable style={[styles.shortcutCard, { marginTop: 9 }]} onPress={() => navigation.navigate("FavoriteTeam")} accessibilityRole="button"><Ionicons name="star-outline" size={23} color={APP_COLORS.campo} /><View style={{ flex: 1 }}><Text style={styles.shortcutTitle}>Elegí tu equipo favorito</Text><Text style={styles.shortcutSubtitle}>Sumá tu estrella a la hinchada</Text></View><Ionicons name="chevron-forward" size={20} color={APP_COLORS.textoSecundario} /></Pressable>}

          {nextMatch && nextMatch.id!==featured?.id && <><View style={[styles.sectionHeader, { marginTop: 22 }]}>
            <Text style={styles.sectionTitle}>Próximos partidos</Text>
            <Pressable onPress={() => navigation.navigate("Matches", { division:nextMatch?.divisionId || division, competition:nextMatch?.competition || "all", section:"partidos" })}><Text style={styles.link}>Ver calendario</Text></Pressable>
          </View>
          <MatchFeature item={nextMatch} label="PRÓXIMO PARTIDO" />
          </>}

          <View style={[styles.sectionHeader, { marginTop: 22 }]}>
            <Text style={styles.sectionTitle}>Posiciones</Text>
            <Pressable onPress={() => navigation.navigate("Matches", { division, section: "posiciones" })}><Text style={styles.link}>Ver tabla</Text></Pressable>
          </View>
          <Pressable style={styles.shortcutCard} onPress={() => navigation.navigate("Matches", { division, section: "posiciones" })}>
            <Ionicons name="podium-outline" size={23} color={APP_COLORS.campo} />
            <View style={{ flex: 1 }}><Text style={styles.shortcutTitle}>Tabla de la División {division}</Text><Text style={styles.shortcutSubtitle}>Puntos y estadísticas por equipo</Text></View>
            <Ionicons name="chevron-forward" size={20} color={APP_COLORS.textoSecundario} />
          </Pressable>

          {leadNews && <><View style={[styles.sectionHeader, { marginTop: 22 }]}>
            <Text style={styles.sectionTitle}>Noticias</Text>
            <Pressable onPress={() => navigation.navigate("News")}><Text style={styles.link}>Ver todas</Text></Pressable>
          </View>
            <Pressable style={styles.newsCard} onPress={() => navigation.navigate("NewsDetail", { news: leadNews })}>
              {leadNews.imageUrl ? <Image source={{ uri: leadNews.imageUrl }} style={styles.newsImage} /> : <View style={[styles.newsImage, styles.newsPlaceholder]}><Ionicons name="newspaper-outline" size={34} color={APP_COLORS.campo} /></View>}
              <View style={styles.newsBody}>
                <Text style={styles.newsDate}>{dateLabel(leadNews.dateIso)}</Text>
                <Text style={styles.newsTitle} numberOfLines={2}>{leadNews.title || "Novedades del torneo"}</Text>
                {leadNews.body ? <Text style={styles.newsSnippet} numberOfLines={2}>{leadNews.body}</Text> : null}
              </View>
            </Pressable>
          </>}
        </>
      )}
    </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  voteRankingCard: { backgroundColor: APP_COLORS.azulOscuro, borderRadius: 16, borderWidth: 1, borderColor: APP_COLORS.bordeOscuro, padding: 14, marginTop: 10 },
  voteRankingTitle: { color: "#fff", fontWeight: "800", fontSize: 16 },
  voteRankingSubtitle: { color: APP_COLORS.textoClaro, fontSize: 12, marginTop: 5 },
  voteRankingHeading: { color: "#fff", fontWeight: "800", fontSize: 14, marginTop: 16 },
  container: { flex: 1, backgroundColor: "transparent" },
  hero:{padding:18,borderRadius:21,marginBottom:16,overflow:"hidden"},
  kicker:{color:"#BEDCFF",fontSize:11,fontWeight:"900",letterSpacing:1.4},
  heroTitle:{fontSize:23,fontWeight:"900",color:"white",marginTop:4},
  faceoff:{flexDirection:"row",alignItems:"center",marginVertical:19},
  crestCircle:{height:62,width:62,backgroundColor:"white",borderRadius:40,alignItems:"center",justifyContent:"center"},
  vs:{fontWeight:"900",fontSize:19,color:"#C9E6FF",paddingBottom:20},
  club:{color:"white",fontWeight:"800",fontSize:15,textAlign:"center"},
  heroBottom:{flexDirection:"row",gap:12,alignItems:"center",borderTopWidth:1,borderTopColor:"#ffffff44",paddingTop:13},
  content: { padding: 16, paddingBottom: 32, maxWidth: 820, width: "100%", alignSelf: "center" },
  pageHeading: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 15, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: APP_COLORS.borde, backgroundColor: APP_COLORS.blanco },
  leagueCrestWrap: { width: 55, height: 60, borderRadius: 12, backgroundColor: APP_COLORS.suave, alignItems: "center", justifyContent: "center" },
  leagueCrest: { width: 41, height: 48 },
  headingCopy: { flex: 1, minWidth: 0 },
  leagueName: { color: APP_COLORS.rojoEscudo, fontWeight: "700", fontSize: 13, lineHeight: 18 },
  pageTitle: { color: APP_COLORS.azulOscuro, fontWeight: "900", fontSize: 26, lineHeight: 32 },
  refreshIcon: { width: 44, height: 44, borderRadius: 13, backgroundColor: APP_COLORS.campo, alignItems: "center", justifyContent: "center" },
  divisionRow: { flexDirection: "row", gap: 9, marginBottom: 15 },
  divisionButton: { minHeight: 44, justifyContent: "center", paddingVertical: 9, paddingHorizontal: 15, borderWidth: 1, borderColor: APP_COLORS.borde, backgroundColor: "#fff", borderRadius: 18 },
  divisionActive: { backgroundColor: APP_COLORS.campo, borderColor: APP_COLORS.campo },
  divisionText: { color: APP_COLORS.texto, fontWeight: "700", fontSize: 12 },
  divisionTextActive: { color: "#fff" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 9 },
  sectionTitle: { color: APP_COLORS.texto, fontSize: 17, fontWeight: "800" },
  link: { color: APP_COLORS.campo, fontSize: 12, fontWeight: "800" },
  showRound: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  scorerShortcut: { backgroundColor: APP_COLORS.azulOscuro, borderRadius: 16, borderWidth: 1, borderColor: APP_COLORS.bordeOscuro, padding: 14, marginTop: 9 },
  scorerHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  scorerHeading: { flexDirection: "row", alignItems: "center", gap: 9, flexShrink: 1 },
  scorerIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: APP_COLORS.fondo, alignItems: "center", justifyContent: "center" },
  scorerTitle: { color: "#fff", fontWeight: "800", fontSize: 15 },
  scorerColumns: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: APP_COLORS.suave, marginTop: 14, paddingBottom: 7 },
  scorerColumnRank: { width: 29, color: APP_COLORS.textoClaro, fontSize: 10, fontWeight: "800", textAlign: "center" },
  scorerColumnPlayer: { flex: 1, color: APP_COLORS.textoClaro, fontSize: 10, fontWeight: "800", marginLeft: 8 },
  scorerColumnGoals: { width: 44, color: APP_COLORS.textoClaro, fontSize: 10, fontWeight: "800", textAlign: "center" },
  scorerRow: { flexDirection: "row", alignItems: "center", paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: APP_COLORS.suave },
  scorerRank: { width: 29, textAlign: "center", color: APP_COLORS.textoClaro, fontWeight: "900", fontSize: 15 },
  scorerPlayer: { flex: 1, minWidth: 0, marginLeft: 8, paddingRight: 8 },
  scorerName: { color: "#fff", fontSize: 14, fontWeight: "800", lineHeight: 19 },
  scorerTeam: { color: APP_COLORS.textoSecundario, fontSize: 12, lineHeight: 17, marginTop: 1 },
  scorerGoals: { width: 44, textAlign: "center", color: "#fff", fontWeight: "900", fontSize: 18, fontVariant: ["tabular-nums"] },
  scorerEmpty: { color: APP_COLORS.textoClaro, fontSize: 13, marginTop: 14 },
  voteBanner: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: APP_COLORS.suave, borderWidth: 1, borderColor: APP_COLORS.borde, borderRadius: 17, padding: 13, marginTop: 7 },
  voteIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: APP_COLORS.cielo, alignItems: "center", justifyContent: "center" },
  voteTitle: { color: APP_COLORS.azulOscuro, fontSize: 17, fontWeight: "900" },
  voteSubtitle: { color: APP_COLORS.textoSecundario, fontSize: 13, lineHeight: 18, marginTop: 3 },
  voteAction: { color: APP_COLORS.blanco, backgroundColor: APP_COLORS.campo, borderRadius: 8, paddingVertical: 7, paddingHorizontal: 10, fontSize: 12, fontWeight: "900", letterSpacing: 0.5 },
  emptyCard: { backgroundColor: "#fff", borderRadius: 14, padding: 15, borderWidth: 1, borderColor: APP_COLORS.suave },
  emptyText: { color: APP_COLORS.textoSecundario, textAlign: "center", fontSize: 12 },
  shortcutCard: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: APP_COLORS.suave, padding: 14, flexDirection: "row", alignItems: "center", gap: 12 },
  shortcutTitle: { color: APP_COLORS.texto, fontWeight: "800", fontSize: 13 },
  shortcutSubtitle: { color: APP_COLORS.textoSecundario, fontSize: 11, marginTop: 3 },
  newsCard: { backgroundColor: "#fff", borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: APP_COLORS.suave },
  newsImage: { width: "100%", height: 150, backgroundColor: APP_COLORS.suave },
  newsPlaceholder: { alignItems: "center", justifyContent: "center" },
  newsBody: { padding: 13 },
  newsDate: { color: APP_COLORS.campo, fontSize: 10, fontWeight: "700" },
  newsTitle: { color: APP_COLORS.texto, fontWeight: "800", fontSize: 15, marginTop: 4 },
  newsSnippet: { color: APP_COLORS.textoSecundario, fontSize: 12, lineHeight: 17, marginTop: 5 },
});
