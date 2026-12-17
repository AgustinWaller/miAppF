import { matchLabel, matchSchedule, resolution, winner } from "../utils/season";
﻿import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import { captureRef } from "react-native-view-shot";
import { APP_COLORS } from "../theme/colors";
import CommentThread from "../components/CommentThread";
import { auth } from "../services/firebase";
import { listenMatch } from "../services/matches";
import { listenProfile } from "../services/profile";
import { listenMatchComments, addMatchComment } from "../services/comments";
import { safeImage, FALLBACK_TEAM } from "../utils/images";
import { getTeamsByDivision } from "../services/teams";
import { showMessage } from "../utils/userMessage";
import { shareContent } from "../utils/share";

const normalizeKey = (value) => {
  const raw = String(value || "");
  if (typeof raw.normalize === "function") {
    return raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }
  return raw.toLowerCase();
};

export default function ScoreScreen({ route }) {
  const initial = route?.params?.match;
  const [live,setLive] = useState(null);
  useEffect(() => {
    if (!initial?.id) return;
    const id = initial.id;
    return listenMatch(id, match=>setLive({id,match}), ()=>setLive({id,error:true}));
  }, [initial?.id]);
  const current = live && live.id === initial?.id ? live : {match:initial};
  if (!current.match) return <View style={styles.container}><Text style={styles.title}>
    {current.error ? "No se pudo actualizar el marcador. Volvé a abrir el partido." : "Este partido ya no está disponible."}
  </Text></View>;
  return <MatchDetail route={route} key={current.match.id} match={current.match} />;
}

function MatchDetail({route, match}) {
  const division = route?.params?.division ?? "A";
  const jugadores = route?.params?.jugadores || [];

  const [user, setUser] = useState(() => auth.currentUser);
  const [profile, setProfile] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentsError, setCommentsError] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [sending, setSending] = useState(false);
  const [teamDocs, setTeamDocs] = useState([]);
  const shareCardRef = useRef(null);
  const eventsListRef = useRef(null);
  const [sharing, setSharing] = useState(false);

  const appName = Constants.expoConfig?.name || "MiAppF";
  const shareLink = Constants.expoConfig?.extra?.shareLink || (Platform.OS === "web" ? window.location.origin : "");

  const playerMap = useMemo(() => {
    return new Map(
      jugadores.map((player) => [String(player.id || "").trim(), player.name || player.nombre || player.displayName])
    );
  }, [jugadores]);

  const playerTeamMap = useMemo(() => {
    return new Map(
      jugadores.map((player) => [
        String(player.id || "").trim(),
        player.teamId || player.team_id || player.equipoId || player.equipo || "",
      ])
    );
  }, [jugadores]);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (!user?.uid) {
      setProfile(null);
      return;
    }
    return listenProfile(user.uid, (doc) => setProfile(doc));
  }, [user?.uid]);

  useEffect(() => {
    if (!match?.id) return;
    setCommentsError(false);
    return listenMatchComments(match.id, (rows) => setComments(rows), () => setCommentsError(true));
  }, [match?.id]);

  useEffect(() => {
    let mounted = true;
    getTeamsByDivision(division)
      .then((docs) => mounted && setTeamDocs(docs || []))
      .catch(() => mounted && setTeamDocs([]));
    return () => {
      mounted = false;
    };
  }, [division]);


  const teamsLookup = useMemo(() => {
    const map = new Map();
    teamDocs.forEach((teamDoc) => {
      map.set(teamDoc.id, teamDoc);
      map.set(normalizeKey(teamDoc.id), teamDoc);
    });
    return map;
  }, [teamDocs]);

  const resolveTeamDoc = (id, name) => {
    return (
      teamsLookup.get(id) ||
      teamsLookup.get(normalizeKey(id)) ||
      teamsLookup.get(name) ||
      teamsLookup.get(normalizeKey(name)) ||
      null
    );
  };

  const localDoc = resolveTeamDoc(match.localId, match.local);
  const visitanteDoc = resolveTeamDoc(match.visitanteId, match.visitante);
  const local = localDoc?.name || localDoc?.nombre || match.localName || match.local || "";
  const visitante =
    visitanteDoc?.name || visitanteDoc?.nombre || match.visitanteName || match.visitante || "";

  const localLogo = safeImage(
    localDoc?.logoUrl || localDoc?.logoURL || localDoc?.logo || "",
    FALLBACK_TEAM
  );
  const visitanteLogo = safeImage(
    visitanteDoc?.logoUrl || visitanteDoc?.logoURL || visitanteDoc?.logo || "",
    FALLBACK_TEAM
  );
  const localKeywords = useMemo(
    () =>
      [match.localName, match.local, match.localId, localDoc?.name, localDoc?.shortName]
        .map((value) => normalizeKey(value))
        .filter(Boolean),
    [match.localName, match.local, match.localId, localDoc]
  );
  const visitanteKeywords = useMemo(
    () =>
      [
        match.visitanteName,
        match.visitante,
        match.visitanteId,
        visitanteDoc?.name,
        visitanteDoc?.shortName,
      ]
        .map((value) => normalizeKey(value))
        .filter(Boolean),
    [match.visitanteName, match.visitante, match.visitanteId, visitanteDoc]
  );

  const cleanGoalText = (text = "") => {
    let output = String(text || "").replace(/\*/g, "").trim();
    if (!output) return "";
    const separators = [" - ", " â€“ ", " â€” ", "-", ":", "|"];
    separators.forEach((sep) => {
      if (output.includes(sep)) {
        output = output.split(sep).pop().trim();
      }
    });
    output = output.replace(/^gol(es)?\s+de\s+/i, "").replace(/^gol(es)?\s+/i, "");
    return output.trim();
  };

  const getEventPlayerId = (event) => {
    const candidateIds = [
      event?.jugadorId,
      event?.jugador,
      event?.playerId,
      event?.player,
      event?.idJugador,
    ];
    for (const candidate of candidateIds) {
      if (candidate == null) continue;
      const asString = String(candidate);
      if (asString.trim()) return asString;
    }
    return null;
  };

  const getEventPlayerTeamId = (event) => {
    const pid = getEventPlayerId(event);
    if (!pid) return null;
    return playerTeamMap.get(pid) || playerTeamMap.get(String(pid)) || null;
  };

  const getNombreJugador = (event) => {
    if (!event) return "";
    const pid = getEventPlayerId(event);
    if (pid) {
      const fromMap = playerMap.get(pid) || playerMap.get(String(pid));
      if (fromMap) return fromMap;
    }
    const textCandidates = [
      event.jugadorNombre,
      event.nombre,
      event.description,
      event.descripcion,
      event.detalle,
      event.texto,
      pid || "",
    ];
    const fallback = textCandidates.find((value) => value && String(value).trim().length);
    const cleaned = cleanGoalText(fallback || "");
    return cleaned || "Gol";
  };

  const processedEvents = useMemo(() => {
    const events = Array.isArray(match.eventos) ? match.eventos : [];
    const glTotal = Number(match.golesLocal ?? 0);
    const gvTotal = Number(match.golesVisitante ?? 0);
    let glAssigned = 0;
    let gvAssigned = 0;

    return events.map((item) => {
      const type = String(item.tipo || "");
      const isGoal = type.toLowerCase().includes("gol");
      const playerTeamId = getEventPlayerTeamId(item);

      let teamKey = normalizeKey(item.teamId || item.team || item.equipo || "");
      if (!teamKey && playerTeamId) {
        teamKey = normalizeKey(playerTeamId);
      }

      let teamSide = null;
      if (item.golLocal === true) teamSide = "local";
      else if (item.golVisitante === true) teamSide = "visitante";
      else if (teamKey) {
        if (localKeywords.includes(teamKey)) teamSide = "local";
        else if (visitanteKeywords.includes(teamKey)) teamSide = "visitante";
      }
      if (!teamSide && playerTeamId) {
        const normalizedPlayerTeam = normalizeKey(playerTeamId);
        if (localKeywords.includes(normalizedPlayerTeam)) {
          teamSide = "local";
        } else if (visitanteKeywords.includes(normalizedPlayerTeam)) {
          teamSide = "visitante";
        }
      }
      if (!teamSide) {
        const hintText = [
          type,
          item.descripcion,
          item.description,
          item.detalle,
          item.texto,
          item.text,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (hintText) {
          if (localKeywords.some((token) => token && hintText.includes(token))) {
            teamSide = "local";
          } else if (visitanteKeywords.some((token) => token && hintText.includes(token))) {
            teamSide = "visitante";
          }
        }
      }

      if (!teamSide && isGoal) {
        const remainingLocal = Math.max(glTotal - glAssigned, 0);
        const remainingVisit = Math.max(gvTotal - gvAssigned, 0);
        if (remainingLocal === 0 && remainingVisit > 0) teamSide = "visitante";
        else if (remainingVisit === 0 && remainingLocal > 0) teamSide = "local";
        else if (remainingLocal > remainingVisit) teamSide = "local";
        else if (remainingVisit > remainingLocal) teamSide = "visitante";
        else teamSide = "visitante";
      }

      if (isGoal && teamSide === "local") glAssigned += 1;
      if (isGoal && teamSide === "visitante") gvAssigned += 1;

      return { item, teamSide };
    });
  }, [match.eventos, match.golesLocal, match.golesVisitante, localKeywords, visitanteKeywords, playerTeamMap, playerMap]);

  const eventsList = useMemo(
    () => (Array.isArray(match.eventos) ? match.eventos : []),
    [match.eventos]
  );

  const renderEventRow = (item, index) => {
    const type = String(item.tipo || "");
    const isGoal = type.toLowerCase().includes("gol");
    const minute = item.minuto || item.minute || item.time || "";
    const playerLabel = getNombreJugador(item);
    const eventPlayerLabel = item.autogol === true ? `${playerLabel} (autogol)` : playerLabel;
    const teamSide = processedEvents[index]?.teamSide || null;

    if (isGoal && (teamSide === "local" || teamSide === "visitante")) {
      const isLocalEvent = teamSide === "local";
      const gradientColors = isLocalEvent ? [APP_COLORS.azulMedio, APP_COLORS.azulProfundo] : [APP_COLORS.azulProfundo, APP_COLORS.azulMedio];
      return (
        <LinearGradient
          key={`${match.id}-ev-${index}`}
          colors={gradientColors}
          start={{ x: isLocalEvent ? 0 : 1, y: 0 }}
          end={{ x: isLocalEvent ? 1 : 0, y: 0 }}
          style={[styles.goalRow, isLocalEvent ? styles.goalRowLeft : styles.goalRowRight]}
        >
          {isLocalEvent ? (
            <>
              <Ionicons name="football" size={20} color="#fff" style={styles.goalIconLeft} />
              <View style={styles.goalInfo}>
                <Text style={styles.goalPlayer}>{eventPlayerLabel}</Text>
                {minute ? <Text style={styles.goalMinute}>{minute}'</Text> : null}
              </View>
            </>
          ) : (
            <>
              <View style={[styles.goalInfo, styles.goalInfoRight]}>
                <Text style={[styles.goalPlayer, styles.goalPlayerRight]}>{eventPlayerLabel}</Text>
                {minute ? <Text style={styles.goalMinute}>{minute}'</Text> : null}
              </View>
              <Ionicons name="football" size={20} color="#fff" style={styles.goalIconRight} />
            </>
          )}
        </LinearGradient>
      );
    }

    return (
      <View key={`${match.id}-ev-${index}`} style={styles.eventRow}>
        <Text style={styles.eventType}>{item.tipo}</Text>
        <Text style={styles.eventInfo}>{playerLabel}</Text>
      </View>
    );
  };

  const formatCommentDate = (value) => {
    if (!value) return "";
    const date = value?.toDate ? value.toDate() : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const hh = String(date.getHours()).padStart(2, "0");
    const min = String(date.getMinutes()).padStart(2, "0");
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
  };

  const handleSend = async () => {
    const body = commentText.trim();
    if (!body) return;
    if (!match?.id || !user?.uid) {
      showMessage("Sesión requerida", "Iniciá sesión nuevamente para comentar.");
      return;
    }
    setSending(true);
    try {
      const displayName = profile?.displayName || user.displayName || "Hincha";
      await addMatchComment({
        matchId: match.id,
        text: body,
        userId: user.uid,
        displayName,
        photoUrl: profile?.photoUrl || user.photoURL || "",
        division,
      });
      setCommentText("");
    } catch (err) {
      showMessage("Error", err?.message || "No se pudo enviar el comentario.");
    } finally {
      setSending(false);
    }
  };

  const headerComponent = (
    <>
      <View style={styles.scoreWrapper}>
        <View ref={shareCardRef} collapsable={false}>
          <LinearGradient
            colors={[APP_COLORS.azulProfundo, APP_COLORS.azulMedio]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.scoreCard}
          >
            <Text style={styles.scoreLeague}>{appName}</Text>
            <View style={styles.scoreRow}>
              <View style={styles.scoreTeamLeft}>
                <Image source={localLogo} resizeMode="contain" style={styles.scoreLogo} />
                <Text style={styles.scoreTeamName} numberOfLines={2}>
                  {local}
                </Text>
              </View>
              <View style={styles.scoreNumbers}>
                <Text style={styles.scoreNumber}>{match.golesLocal ?? "-"}</Text>
                <Text style={styles.scoreDash}>-</Text>
                <Text style={styles.scoreNumber}>{match.golesVisitante ?? "-"}</Text>
              </View>
              <View style={styles.scoreTeamRight}>
                <Text style={[styles.scoreTeamName, { textAlign: "right" }]} numberOfLines={2}>
                  {visitante}
                </Text>
                <Image source={visitanteLogo} resizeMode="contain" style={styles.scoreLogo} />
              </View>
            </View>
            <Text style={styles.scoreDate}>{matchLabel(match)}{"\n"}{matchSchedule(match)}</Text>
            {!!resolution(match) && <Text style={styles.scoreDate}>{resolution(match)} · {winner(match)===match.localId?local:visitante}</Text>}
          </LinearGradient>
        </View>
        <TouchableOpacity
          style={styles.shareResultButton}
          onPress={handleShareScore}
          disabled={sharing}
        >
          {sharing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="share-social-outline" color="#fff" size={18} />
              <Text style={styles.shareResultText}>Compartir resultado</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <LinearGradient
        colors={[APP_COLORS.azulProfundo, APP_COLORS.azulOscuro]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.eventsBanner}
      >
        <Text style={styles.eventsBannerTeam}>{local}</Text>
        <View style={styles.eventsBannerDivider} />
        <Text style={styles.eventsBannerTeam}>{visitante}</Text>
      </LinearGradient>
      <Text style={[styles.subtitle, { marginTop: 8 }]}>Eventos</Text>
    </>
  );

  const footerComponent = (
    <CommentThread comments={comments} error={commentsError} signedIn={!!user?.uid} value={commentText} onChange={setCommentText}
      onSend={handleSend} sending={sending} targetId={match.id} formatDate={formatCommentDate} />
  );

  async function handleShareScore() {
    if (!shareCardRef.current) return;
    try {
      setSharing(true);
      const message = `${appName} - ${local} ${match.golesLocal ?? "-"} - ${
        match.golesVisitante ?? "-"
      } ${visitante}${shareLink ? `\n${shareLink}` : ""}`;
      const uri = Platform.OS === "web" ? null : await captureRef(shareCardRef, {
        format: "png",
        quality: 0.92,
        result: "tmpfile",
      });
      await shareContent({
        title: `${local} vs ${visitante}`,
        message,
        url: uri,
      });
    } catch (err) {
      showMessage("Error", "No pudimos compartir el resultado.");
    } finally {
      setSharing(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 0}
    >
      <View style={styles.container}>
        <ScrollView
          ref={eventsListRef}
          contentContainerStyle={{ paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
        >
          {headerComponent}
          {eventsList.length ? (
            eventsList.map((ev, idx) => renderEventRow(ev, idx))
          ) : (
            <Text style={styles.empty}>No hay eventos para este partido.</Text>
          )}
          {footerComponent}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: "100%", alignSelf: "center", maxWidth: 820, padding: 16, backgroundColor: APP_COLORS.fondo },
  title: { fontSize: 20, fontWeight: "bold", marginBottom: 8, color: APP_COLORS.texto, textAlign: "center" },
  scoreWrapper: { marginBottom: 16 },
  scoreCard: {
    borderRadius: 24,
    padding: 16,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 6,
  },
  scoreLeague: { textAlign: "center", color: "#fff", fontWeight: "700", letterSpacing: 1, marginBottom: 12 },
  scoreRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  scoreTeamLeft: { width: "32%", alignItems: "flex-start" },
  scoreTeamRight: { width: "32%", alignItems: "flex-end" },
  scoreTeamName: { color: "#fff", fontWeight: "700", fontSize: 14 },
  scoreLogo: { width: 54, height: 54, borderRadius: 27, marginBottom: 6, backgroundColor: "#fff" },
  scoreNumbers: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.4)",
    backgroundColor: "rgba(4,44,99,0.3)",
  },
  scoreNumber: { fontSize: 32, fontWeight: "800", color: "#fff" },
  scoreDash: { marginHorizontal: 8, fontSize: 22, fontWeight: "700", color: "#fff" },
  scoreDate: { textAlign: "center", color: APP_COLORS.suave, marginTop: 8, fontWeight: "600" },
  shareResultButton: {
    marginTop: 12,
    backgroundColor: APP_COLORS.campo,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    columnGap: 8,
  },
  shareResultText: { color: "#fff", fontWeight: "700" },
  eventsBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 8,
  },
  eventsBannerTeam: { color: "#fff", fontWeight: "700", fontSize: 14, flex: 1, textAlign: "center" },
  eventsBannerDivider: { width: 1, height: 24, backgroundColor: "rgba(255,255,255,0.5)" },
  subtitle: { fontSize: 16, fontWeight: "700", marginBottom: 8, marginTop: 12, color: APP_COLORS.texto },
  eventRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 0.5,
    borderColor: APP_COLORS.borde,
    backgroundColor: APP_COLORS.blanco,
    borderRadius: 12,
    marginBottom: 8,
  },
  eventType: { fontWeight: "700", color: APP_COLORS.campo },
  eventInfo: { color: APP_COLORS.texto },
  goalRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 18,
    marginBottom: 12,
    width: "90%",
    maxWidth: 420,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 4,
    gap: 6,
  },
  goalRowLeft: { alignSelf: "flex-start", marginRight: "auto", justifyContent: "flex-start" },
  goalRowRight: { alignSelf: "flex-end", marginLeft: "auto", justifyContent: "flex-end" },
  goalIconLeft: { marginRight: 12 },
  goalIconRight: { marginLeft: 12 },
  goalInfo: { flexDirection: "column", maxWidth: 220 },
  goalInfoRight: { alignItems: "flex-end" },
  goalPlayer: { color: "#fff", fontWeight: "700", fontSize: 15 },
  goalPlayerRight: { textAlign: "right" },
  goalMinute: { color: APP_COLORS.suave, fontSize: 12 },
  empty: { textAlign: "center", color: APP_COLORS.texto, marginTop: 12 },
});




