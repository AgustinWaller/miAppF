import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, FlatList, StyleSheet, ActivityIndicator, TouchableOpacity, Image, Alert, Platform, Modal, Pressable, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { APP_COLORS } from "../theme/colors";
import { getPlayersByDivision } from "../services/players";
import { getTeamsByDivision } from "../services/teams";
import { listenBallot, listenFeaturedPoll, listenVotesForVotacion, voteForPlayer } from "../services/votacion";
import { auth } from "../services/firebase";
import { useVoteHistory } from "../services/useVoteHistory";
import VoteRankingTable from "../components/VoteRankingTable";
import PollWinners from "../components/PollWinners";
import { pollRoundLabel, currentVoteRanking, historicVoteRankings } from "../utils/voteRanking";
import { scheduleVoteReminder, cancelVoteReminder } from "../utils/notifications";
import { TEAMS_MAP } from "../data/teamsMap";
import { safeImage, FALLBACK_PLAYER, FALLBACK_TEAM } from "../utils/images";
import { displayTime } from "../utils/pollWindow";
import VoteDivisionChoices from "./VoteDivisionChoices";

const normalizeKey = (value) => {
  const raw = String(value || "");
  if (typeof raw.normalize === "function") {
    return raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }
  return raw.toLowerCase();
};

export default function BestPlayerScreen({ route, navigation }) {
  const initialDivision = route?.params?.division ?? "A";
  const mode = route?.params?.mode || "vote";
  const [division, setDivision] = useState(initialDivision);
  const [loading, setLoading] = useState(true);
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [error, setError] = useState(null);
  const [activePoll, setActivePoll] = useState(undefined);
  const [voteList, setVoteList] = useState(null);
  const [pollError, setPollError] = useState(null);
  const [retry, setRetry] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState("");
  const history = useVoteHistory(division, mode === "round" || mode === "year");
  const userId = auth.currentUser?.uid;
  const votacion = activePoll?.divisionId === division ? activePoll : null;
  const pollId = votacion?.id;
  const canVote = votacion?.phase === "abierta";
  const votes = pollId && voteList?.pollId === pollId ? voteList.rows : null;
  const reminderRef = useRef({ votacionId: null, notificationId: null });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const loadRosters = async () => {
      const [playersList, teamsList] = await Promise.all([
        getPlayersByDivision(division, { order: "asc" }),
        getTeamsByDivision(division),
      ]);
      if (!active) return;
      console.log(`[best-player] div=${division} players=${playersList.length} teams=${teamsList.length}`);
      const teamLookup = new Map(teamsList.map((team) => [normalizeKey(team.id), team]));
      const playersWithTeam = playersList.map((player) => {
        const normalized = normalizeKey(player.teamId);
        const teamDoc = teamLookup.get(normalized);
        const teamName =
          player.teamName ||
          teamDoc?.name ||
          TEAMS_MAP[normalized] ||
          player.teamId ||
          "";
        const teamLogo = safeImage(
          teamDoc?.logoUrl || teamDoc?.logoURL || teamDoc?.logo || "",
          FALLBACK_TEAM
        );
        return { ...player, teamName, teamLogo };
      });
      setPlayers(playersWithTeam);
      setTeams(teamsList);
      setSelectedTeam(null);
    };
    loadRosters().catch(e => { if (active) setError(e); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [division, retry]);

  useEffect(() => {
    setDivision(initialDivision);
  }, [initialDivision]);

  useEffect(() => {
    setActivePoll(undefined);
    setPollError(null);
    setFeedback(null);
    return listenFeaturedPoll(division, setActivePoll, setPollError);
  }, [division, retry]);

  useEffect(() => {
    setVoteList(null);
    if (!pollId) return;
    return listenVotesForVotacion(pollId, rows => setVoteList({ pollId, rows }), setPollError);
  }, [pollId, retry]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!votacion?.id || votacion.phase !== "abierta") {
        if (reminderRef.current.notificationId) {
          await cancelVoteReminder(reminderRef.current.notificationId);
          if (mounted) reminderRef.current = { votacionId: null, notificationId: null };
        }
        return;
      }
      if (reminderRef.current.votacionId === votacion.id) return;
      if (reminderRef.current.notificationId) {
        await cancelVoteReminder(reminderRef.current.notificationId);
      }
      const notificationId = await scheduleVoteReminder({
        votacionId: votacion.id,
        division,
        cierra: votacion.cierra,
      });
      if (mounted) {
        reminderRef.current = { votacionId: votacion.id, notificationId };
      }
    })();

    return () => { mounted = false; };
  }, [votacion, division]);

  useEffect(() => () => {
    if (reminderRef.current.notificationId) {
      cancelVoteReminder(reminderRef.current.notificationId).catch(() => {});
    }
  }, []);

  const [ballot,setBallot] = useState(null);
  useEffect(()=>{
    if (!pollId || !userId) return;
    return listenBallot(pollId,userId,value=>setBallot({pollId,userId,value}),setPollError);
  },[pollId,userId,retry]);
  const ballotReady = !!ballot && ballot.pollId===pollId && ballot.userId===userId;
  const myVote = ballotReady && ballot.value;

  const votosPorJugador = useMemo(() => {
    const acc = {};
    (votes || []).forEach((v) => { acc[v.jugadorId] = (acc[v.jugadorId] || 0) + v.count; });
    return acc;
  }, [votes]);

  const currentRanking = useMemo(() => currentVoteRanking(players, votes, teams), [players, votes, teams]);
  const currentRows = votacion?.phase === "cerrada" ? currentRanking.filter(p => p.votos === currentRanking[0]?.votos) : currentRanking.slice(0, 5);

  const rankings = useMemo(() => historicVoteRankings(players, history.totals, teams, showAllHistory ? Infinity : 5), [players, history.totals, teams, showAllHistory]);

  const filteredPlayers = useMemo(() => {
    if (!selectedTeam) return [];
    return players.filter((player) => (player.teamId || player.team_id) === selectedTeam);
  }, [players, selectedTeam]);

  const onVote = async (jugadorId) => {
    if (!pollId || !canVote || myVote || !ballotReady || !votes || submitting) return;
    setFeedback(null);
    try {
      setSubmitting(jugadorId);
      const created = await voteForPlayer(pollId, jugadorId, division);
      setFeedback({ pollId, message: created ? "Tu voto ya está registrado." : "Esta cuenta ya votó en esta fecha." });
    } catch (e) {
      const message = e.code === "permission-denied" ? "Firebase rechazó el voto. Pedile al organizador que revise los permisos de esta votación."
        : e.code === "unavailable" ? "Revisá tu conexión y volvé a intentar."
        : e.message || "No se pudo registrar el voto.";
      setFeedback({ pollId, message });
      if (Platform.OS !== "web") Alert.alert("No se pudo registrar tu voto", message);
    } finally {
      setSubmitting("");
    }
  };

  if (loading || (activePoll === undefined && !error && !pollError)) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <ActivityIndicator size="large" color={APP_COLORS.campo} />
      </View>
    );
  }

  if (error || pollError) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <Text style={styles.emptyCard} onPress={() => setRetry(value => value + 1)}>
          {(error || pollError)?.code === "permission-denied" ? "Firebase no permitió leer los datos de la votación." : "No se pudo cargar la votación."} Tocá para reintentar.
        </Text>
      </View>
    );
  }

  const selected = teams.find(team => team.id === selectedTeam);
  const totalVotes = votes?.reduce((sum,row)=>sum+row.count,0) || 0;
  const statusMessage = pollId && feedback?.pollId === pollId ? feedback : null;
  const choosing = mode === "vote" && canVote && !myVote;
  const showCurrentResults = mode === "round" || mode === "vote";
  const showHistory = mode === "year";

  const headerComponent = (
    <>
      <VoteDivisionChoices onSelect={(nextDivision, nextMode) => {
        if (mode === nextMode) setDivision(nextDivision);
        else navigation.push("BestPlayer", { division: nextDivision, mode: nextMode });
      }} />
      <View style={styles.divRow}>
        {["A", "B"].map(d => (
          <TouchableOpacity key={d} accessibilityRole="button" accessibilityState={{ selected: division === d }}
            onPress={() => setDivision(d)} style={[styles.divBtn, division === d && styles.selectedDiv]}>
            <Text style={[styles.divText, division === d && styles.white]}>División {d}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.voteHeader}>
        <View style={styles.headingRow}>
          <Ionicons name="trophy-outline" color={APP_COLORS.textoClaro} size={25} />
          <Text style={styles.heading}>{votacion ? pollRoundLabel(votacion) : "Jugador de la fecha"}</Text>
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.status}>{!votacion ? "Todavía no hay una votación para esta división."
          : statusMessage?.message || (myVote ? "Tu voto ya está registrado." : canVote ? `Votación abierta${votacion.cierra ? ` · Cierra ${displayTime(votacion.cierra)}` : ""}` : votacion.phase === "programada" ? "Votación programada" : "Votación cerrada")}</Text>
        {choosing && <TouchableOpacity accessibilityRole="button" onPress={() => navigation.push("BestPlayer", { division, mode: "round" })} style={styles.liveLink}>
          <Text style={styles.liveLinkText}>Ver cómo va la votación en vivo</Text>
        </TouchableOpacity>}
      </View>
      {choosing && <><Text style={styles.label}>1. Seleccioná el equipo del jugador</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: pickerOpen, disabled: !teams.length }}
        disabled={!teams.length} style={styles.picker} onPress={() => setPickerOpen(true)}>
        <Ionicons name="shield-outline" color={APP_COLORS.campo} size={20} />
        <Text style={styles.teamName}>{selected?.name || selected?.nombre || "Elegir equipo"}</Text>
        <Ionicons name="chevron-down" color={APP_COLORS.campo} size={18} />
      </TouchableOpacity>
      {selectedTeam && <Text style={styles.label}>2. Elegí al jugador de la fecha</Text>}</>}
    </>
  );

  const footerComponent = <>
      {showCurrentResults && votes && <View style={styles.historyCard}>
        <Text style={styles.historyTitle}>{votacion?.phase === "cerrada" ? `Jugador de la ${pollRoundLabel(votacion).toLowerCase()}` : `Votación en vivo · ${pollRoundLabel(votacion)}`}</Text>
        <Text style={styles.historyDescription}>{totalVotes} {totalVotes === 1 ? "voto" : "votos"}{canVote ? " · Top 5 actualizado automáticamente" : ""}</Text>
        <VoteRankingTable rows={currentRows} teams={teams} />
      </View>}
      {showHistory && <View style={styles.historyCard}>
        <Text style={styles.historyTitle}>Ranking acumulado</Text>
        <Text style={styles.historyDescription}>Todas las fechas de la división</Text>
        {history.loading ? <Text style={styles.historyDescription}>Cargando historial…</Text> : history.error ? <Text style={styles.historyDescription}>No se pudo cargar el historial de votos.</Text> : <>
          <Text style={styles.historyHeading}>Más veces jugador de la fecha</Text>
          <VoteRankingTable rows={rankings.awards} showAwards teams={teams} />
          <Text style={styles.historyHeading}>Más votos acumulados</Text>
          <VoteRankingTable rows={rankings.votes} teams={teams} />
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAllHistory }} onPress={() => setShowAllHistory(value => !value)} style={{ paddingVertical: 14 }}>
            <Text style={{ color: APP_COLORS.campo, fontWeight: "800" }}>{showAllHistory ? "Mostrar top 5" : "Ver todos los jugadores votados"}</Text>
          </Pressable>
        </>}
      </View>}
      {mode === "round" && !history.loading && !history.error && <PollWinners history={history} players={players} teams={teams} />}
    </>;

  return (
    <View style={styles.container}>
      <FlatList data={choosing && selectedTeam ? filteredPlayers : []} keyExtractor={item => item.id} ListHeaderComponent={headerComponent} ListFooterComponent={footerComponent}
        contentContainerStyle={styles.content} ListEmptyComponent={choosing && selectedTeam ? <Text style={styles.emptyCard}>No hay jugadores cargados en este plantel.</Text> : null}
        renderItem={({ item }) => {
          const playerVotes = votosPorJugador[item.id] || 0;
          return (
            <View style={styles.card}>
              <Image source={safeImage(item.photoUrl || item.photoURL, FALLBACK_PLAYER)} style={styles.avatar} />
              <View style={styles.flex}>
                <Text style={styles.name}>{item.name}</Text>
                {votacion && <Text style={styles.sub}>{playerVotes} {playerVotes === 1 ? "voto" : "votos"}</Text>}
              </View>
              {votacion && (myVote ? myVote.jugadorId === item.id && <Text style={styles.myVote}>✓ Tu voto</Text> : canVote ? (
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Votar por ${item.name}`}
                  style={styles.voteBtn} disabled={!!submitting || !ballotReady || !votes} onPress={() => onVote(item.id)}>
                  <Text style={styles.voteText}>{submitting === item.id ? "Enviando…" : "Votar"}</Text>
                </TouchableOpacity>
              ) : null)}
            </View>
          );
        }}
      />
      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.overlay}>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar selector" style={StyleSheet.absoluteFill} onPress={() => setPickerOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Elegí un equipo</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.close} onPress={() => setPickerOpen(false)}>
                <Ionicons name="close" size={22} color={APP_COLORS.texto} />
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
              {teams.map(team => (
                <TouchableOpacity key={team.id} accessibilityRole="button" accessibilityState={{ selected: team.id === selectedTeam }}
                  style={[styles.option, team.id === selectedTeam && styles.selectedOption]}
                  onPress={() => { setSelectedTeam(team.id); setPickerOpen(false); }}>
                  <Image source={safeImage(team.logoUrl, FALLBACK_TEAM)} resizeMode="contain" style={styles.smallLogo} />
                  <Text style={styles.teamName}>{team.name || team.nombre || team.id}</Text>
                  {team.id === selectedTeam && <Ionicons name="checkmark" size={19} color={APP_COLORS.texto} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  liveLink: { alignSelf: "flex-start", marginTop: 14, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: APP_COLORS.bordeOscuro },
  liveLinkText: { color: APP_COLORS.suave, fontWeight: "800", fontSize: 14 },
  historyCard: { backgroundColor: APP_COLORS.blanco, borderRadius: 18, padding: 16, marginTop: 16, borderWidth: 1, borderColor: APP_COLORS.borde },
  historyTitle: { fontWeight: "800", fontSize: 19, color: APP_COLORS.azulOscuro },
  historyHeading: { fontWeight: "800", fontSize: 15, color: APP_COLORS.texto, marginTop: 16, marginBottom: 6 },
  historyDescription: { color: APP_COLORS.textoSecundario, fontSize: 13, marginTop: 3 },
  historyRow: { flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: APP_COLORS.suave, paddingVertical: 9 },
  historyPosition: { width: 27, fontWeight: "800", color: APP_COLORS.campo },
  historyName: { color: APP_COLORS.texto, fontWeight: "700", fontSize: 14 },
  container: { flex: 1, width: "100%", maxWidth: 820, alignSelf: "center", backgroundColor: APP_COLORS.fondo },
  centerContent: { justifyContent: "center", alignItems: "center" },
  content: { padding: 16, paddingBottom: 32 },
  flex: { flex: 1, minWidth: 0 },
  divRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  divBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderWidth: 1, borderColor: APP_COLORS.borde, borderRadius: 18, backgroundColor: "#fff" },
  selectedDiv: { backgroundColor: APP_COLORS.campo, borderColor: APP_COLORS.campo },
  divText: { color: APP_COLORS.texto, fontWeight: "700" },
  white: { color: "#fff" },
  voteHeader: { backgroundColor: APP_COLORS.azulOscuro, borderRadius: 18, padding: 16 },
  headingRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  heading: { flex: 1, color: "#fff", fontSize: 21, fontWeight: "800" },
  status: { color: APP_COLORS.suave, fontSize: 14, lineHeight: 20, marginTop: 7 },
  rankingToggle: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, borderTopWidth: 1, borderColor: APP_COLORS.campo, marginTop: 12 },
  rankingLabel: { flex: 1, color: APP_COLORS.suave, fontSize: 14, fontWeight: "700" },
  rankRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  rank: { color: APP_COLORS.textoClaro, fontWeight: "800", minWidth: 18 },
  rankName: { color: "#fff", fontWeight: "700", fontSize: 15 },
  rankTeam: { color: APP_COLORS.suave, fontSize: 13 },
  smallLogo: { width: 26, height: 26 },
  label: { marginTop: 18, marginBottom: 7, fontSize: 17, fontWeight: "800", color: APP_COLORS.texto },
  picker: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, backgroundColor: "#fff", borderWidth: 1, borderColor: APP_COLORS.bordeOscuro, paddingHorizontal: 13, borderRadius: 12, marginBottom: 12 },
  teamName: { flex: 1, color: APP_COLORS.texto, fontSize: 15, fontWeight: "700" },
  card: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, padding: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: APP_COLORS.borde, marginBottom: 8 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: APP_COLORS.suave },
  name: { fontSize: 16, fontWeight: "700", color: APP_COLORS.texto },
  sub: { fontSize: 13, color: APP_COLORS.campo, marginTop: 3 },
  voteBtn: { backgroundColor: APP_COLORS.campo, justifyContent: "center", minHeight: 44, paddingHorizontal: 14, borderRadius: 10 },
  voteText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  myVote: { color: APP_COLORS.campo, fontWeight: "700" },
  emptyCard: { color: APP_COLORS.campo, padding: 16, textAlign: "center" },
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20, backgroundColor: APP_COLORS.sombra },
  sheet: { width: "100%", maxWidth: 420, maxHeight: "78%", borderRadius: 20, backgroundColor: "#fff", padding: 16 },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  sheetTitle: { fontSize: 19, fontWeight: "800", color: APP_COLORS.texto },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  option: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 10, borderRadius: 10 },
  selectedOption: { backgroundColor: APP_COLORS.suave },
});




