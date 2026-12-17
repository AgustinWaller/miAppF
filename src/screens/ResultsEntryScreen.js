import { CUPS, LEAGUES, ORDER, isRegular, matchLabel, matchSchedule, resolution } from "../utils/season";
import CompetitionPicker from "../components/CompetitionPicker";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { auth } from "../services/firebase";
import { listenProfile } from "../services/profile";
import { listenMatchesByDivision, updateMatchResult, removeMatch } from "../services/matches";
import ScheduleEditor from "../components/ScheduleEditor";
import { getTeamsByDivision } from "../services/teams";
import { getPlayersByDivision } from "../services/players";
import { APP_COLORS } from "../theme/colors";

const normalize = (value) => {
  const raw = String(value || "").trim();
  return raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
};
const goalCount = (value) => (/^\d+$/.test(String(value || "")) ? Math.min(Number(value), 50) : 0);
const resizeList = (items, count) => Array.from({ length: count }, (_, index) => items[index] || "");
const isGoal = event => String(event?.tipo || event?.type || "").toLowerCase().includes("gol");

function humanError(error) {
  if (error?.code === "permission-denied") return "Firebase todavía no permite guardar resultados. El administrador debe habilitar ese permiso.";
  if (error?.code === "unavailable") return "No hay conexión estable. Revisá internet e intentá de nuevo.";
  return error?.message || "No se pudo guardar el resultado.";
}

export default function ResultsEntryScreen({route, navigation}) {
  const [competition,setCompetition] = useState(route?.params?.competition || "apertura");
  const league = LEAGUES.includes(competition);
  const [extraTime, setExtraTime] = useState(false);
  const [penalties, setPenalties] = useState(["",""]);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [division, setDivision] = useState(route?.params?.division || "A");
  const [allMatches, setMatches] = useState([]);
  const matches = useMemo(()=>allMatches.filter(m=>m.competition===competition && (profile?.role==="admin" || ([m.localId,m.visitanteId].includes(profile?.assignedTeamId) && (!m.hasResult || m.enJuego)))), [allMatches,competition,profile]);
  const regular = matches.filter(isRegular);
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [chosenRound, setRound] = useState(null);
  const [roundPicker, setRoundPicker] = useState(false);
  const [schedule, setSchedule] = useState(null);
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [search, setSearch] = useState("");
  const [editingMatch, setEditingMatch] = useState(null);
  const [homeGoals, setHomeGoals] = useState("");
  const [awayGoals, setAwayGoals] = useState("");
  const [enJuego, setEnJuego] = useState(false);
  const [homeScorers, setHomeScorers] = useState([]);
  const [awayScorers, setAwayScorers] = useState([]);
  const [pickerTarget, setPickerTarget] = useState(null);
  const [playerSearch, setPlayerSearch] = useState("");
  const [latestMatch, setLatestMatch] = useState(null);
  const writing = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [removingMatch, setRemovingMatch] = useState(null);
  const [removeError, setRemoveError] = useState("");
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!auth.currentUser?.uid) { setProfileLoading(false); return; }
    return listenProfile(auth.currentUser.uid, value => {
      setProfile(value);
      setProfileLoading(false);
    });
  }, []);

  const canEdit = profile?.role === "admin" || profile?.role === "corresponsal";
  const load = () => setRefresh(value => value + 1);
  useEffect(() => {
    if (!canEdit) return;
    let active = true;
    let receivedMatches = false;
    let receivedRosters = false;
    setLoading(true);
    setError("");
    const failed = err => {
      if (!active) return;
      setError(err?.code === "permission-denied" ? "No tenés permiso para ver los partidos." : "No pudimos cargar los partidos.");
      setLoading(false);
    };
    const stop = listenMatchesByDivision(division, rows => {
      if (!active) return;
      setMatches(rows);
      receivedMatches = true;
      if (receivedRosters) setLoading(false);
    }, failed);
    Promise.all([getTeamsByDivision(division), getPlayersByDivision(division)]).then(([teamRows, playerRows]) => {
      if (!active) return;
      setTeams(teamRows);
      setPlayers(playerRows);
      receivedRosters = true;
      if (receivedMatches) setLoading(false);
    }).catch(failed);
    return () => { active = false; stop(); };
  }, [canEdit, division, refresh]);

  const changeDivision = next => {
    if (next === division) return;
    setLoading(true);
    setDivision(next);
    setRound(null);
    setSearch("");
    setMatches([]);
    setTeams([]);
    setPlayers([]);
    setNotice("");
  };

  const teamsById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const playersById = useMemo(() => new Map(players.map((player) => [String(player.id), player])), [players]);
  const playersForTeam = useCallback((teamId) => players.filter((player) => normalize(player.teamId) === normalize(teamId)), [players]);
  const rounds = useMemo(() => [...new Set(matches.filter(isRegular).map(match => Number(match.fechaNumero)).filter(n => Number.isInteger(n) && n > 0))].sort((a, b) => b - a), [matches]);
  const suggestedRound = [...regular].filter(match => !match.hasResult && Number(match.fechaNumero) > 0)
    .sort((a, b) => Number(a.fechaNumero) - Number(b.fechaNumero))[0]?.fechaNumero;
  const round = chosenRound ?? (matches.some(m=>!isRegular(m)) ? "TODAS" : (Number(suggestedRound) || rounds[0] || "TODAS"));
  const filtered = useMemo(() => {
    const query = normalize(search.trim());
    return matches.filter((match) => {
      if (round !== "TODAS" && (!isRegular(match) || Number(match.fechaNumero) !== Number(round))) return false;
      if (!query) return true;
      const home = teamsById.get(match.localId)?.name || match.localName || match.localId;
      const away = teamsById.get(match.visitanteId)?.name || match.visitanteName || match.visitanteId;
      return normalize(`${home} ${away}`).includes(query);
    });
  }, [matches, round, search, teamsById]);
  const pendingCount = filtered.filter(item => !item.hasResult).length;

  const existingScorers = useCallback((match, side) => {
    const isLocal = side === "local";
    const creditedId = isLocal ? match.localId : match.visitanteId;
    const opponentId = isLocal ? match.visitanteId : match.localId;
    const field = isLocal ? "golLocal" : "golVisitante";
    return (match.eventos || [])
      .filter(isGoal)
      .map((event) => {
        const playerId = String(event.jugadorId || event.playerId || event.player || "");
        const player = playersById.get(playerId);
        const creditedHere = event[field] === true || (!event.golLocal && !event.golVisitante
          && normalize(player?.teamId) === normalize(event.autogol ? opponentId : creditedId));
        if (!creditedHere) return null;
        const expectedRoster = event.autogol === true ? opponentId : creditedId;
        if (player && !(event.golLocal && event.golVisitante) && (event.autogol == null || typeof event.autogol === "boolean") && normalize(player.teamId) === normalize(expectedRoster)) {
          return { playerId, autogol: event.autogol === true, originalEvent: event };
        }
        return { playerId: "", autogol: event.autogol === true, originalEvent: event };
      })
      .filter((entry) => entry !== null);
  }, [playersById]);

  const openEditor = (match) => {
    if (!match) return;
    setEditingMatch(match);
    setExtraTime(!!match.extraTime);
    setPenalties(match.penalties?.map(String) || ["",""]);
    setEnJuego(match.enJuego === true);
    setRound(round);
    setLatestMatch(null);
    setNotice("");
    setHomeGoals(match.hasResult ? String(match.golesLocal) : "");
    setAwayGoals(match.hasResult ? String(match.golesVisitante) : "");
    const homeCount = match.hasResult ? Number(match.golesLocal) : 0;
    const awayCount = match.hasResult ? Number(match.golesVisitante) : 0;
    setHomeScorers(resizeList(existingScorers(match, "local"), homeCount));
    setAwayScorers(resizeList(existingScorers(match, "visitante"), awayCount));
    setPickerTarget(null);
    setSaveError("");
  };

  const changeGoalCount = (side, value) => {
    if (side === "local") {
      setHomeGoals(value);
      setHomeScorers((current) => resizeList(current, goalCount(value)).map((entry) => typeof entry === "string" ? { playerId: entry, autogol: false } : entry));
    } else {
      setAwayGoals(value);
      setAwayScorers((current) => resizeList(current, goalCount(value)).map((entry) => typeof entry === "string" ? { playerId: entry, autogol: false } : entry));
    }
  };

  const selectScorer = (player) => {
    if (!pickerTarget) return;
    const setScorers = pickerTarget.side === "local" ? setHomeScorers : setAwayScorers;
    setScorers((current) => current.map((entry, index) => index === pickerTarget.index
      ? { ...entry, playerId: player.id, autogol: entry?.autogol === true }
      : entry));
    setPickerTarget(null);
  };

  const saveResult = async () => {
    if (writing.current || latestMatch) return;
    const home = homeGoals.trim();
    const away = awayGoals.trim();
    if (!/^\d+$/.test(home) || !/^\d+$/.test(away)) {
      setSaveError("Escribí los goles de los dos equipos. Podés poner 0 si terminó sin goles.");
      return;
    }
    if (Number(home) > 50 || Number(away) > 50) {
      setSaveError("El máximo permitido es 50 goles por equipo.");
      return;
    }
    const missingScorer = homeScorers.some((entry) => !entry?.playerId) || awayScorers.some((entry) => !entry?.playerId);
    if (homeScorers.length !== Number(home) || awayScorers.length !== Number(away) || missingScorer) {
      setSaveError("Elegí un goleador del equipo correspondiente por cada gol del marcador.");
      return;
    }
    const replacements = new Map();
    const added = [];
    for (const [isHome, entries] of [[true, homeScorers], [false, awayScorers]]) {
      for (const entry of entries) {
        const goal = { ...entry.originalEvent, tipo: "gol", jugadorId: entry.playerId, golLocal: isHome, golVisitante: !isHome, autogol: entry.autogol === true };
        if (entry.originalEvent) replacements.set(entry.originalEvent, goal);
        else added.push(goal);
      }
    }
    const eventos = (editingMatch.eventos || [])
      .filter(event => !isGoal(event) || replacements.has(event))
      .map(event => replacements.get(event) || event)
      .concat(added);
    writing.current = true;
    setSaving(true);
    setSaveError("");
    try {
      await updateMatchResult(editingMatch.id, {
        golesLocal: Number(home),
        golesVisitante: Number(away),
        localId: editingMatch.localId,
        visitanteId: editingMatch.visitanteId,
        jugadores: players,
        original: editingMatch,
        enJuego, extraTime, penalties,
        eventos,
      }, { uid: auth.currentUser?.uid, displayName: profile?.displayName || auth.currentUser?.displayName });
      setEditingMatch(null);
      setPickerTarget(null);
      setNotice(`Resultado publicado · ${teamsById.get(editingMatch.localId)?.name || editingMatch.localId} ${home} – ${away} ${teamsById.get(editingMatch.visitanteId)?.name || editingMatch.visitanteId}`);
    } catch (err) {
      if (err.latestMatch) setLatestMatch(err.latestMatch);
      setSaveError(humanError(err));
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

  const renderScorerFields = (side, teamId, teamName, opponentTeamId, opponentTeamName, selectedScorers) => {
    const count = goalCount(side === "local" ? homeGoals : awayGoals);
    return (
      <View style={styles.scorerSection}>
        <View style={styles.scorerSectionHeader}>
          <Text style={styles.scorerSectionTitle}>Goles para {teamName}</Text>
          <Text style={styles.scorerCount}>{selectedScorers.filter((entry) => entry?.playerId).length}/{count}</Text>
        </View>
        {!count ? <Text style={styles.noGoalsHint}>Sin goles para este equipo.</Text> : Array.from({ length: count }, (_, index) => {
          const entry = selectedScorers[index] || { playerId: "", autogol: false };
          const rosterTeamId = entry.autogol ? opponentTeamId : teamId;
          const rosterTeamName = entry.autogol ? opponentTeamName : teamName;
          const player = playersById.get(String(entry.playerId || ""));
          const scorerRoster = playersForTeam(rosterTeamId);
          return (
            <View key={`${side}-goal-${index}`} style={styles.goalEntry}>
              <Pressable style={styles.scorerPickRow} onPress={() => {
                setSaveError("");
                setPlayerSearch("");
                setPickerTarget({ side, index, teamId: rosterTeamId, teamName: rosterTeamName, creditedTeamName: teamName, isOwnGoal: entry.autogol === true });
              }}>
                <View style={styles.goalNumber}><Text style={styles.goalNumberText}>{index + 1}</Text></View>
                <Text style={[styles.scorerPickName, !player && styles.scorerPlaceholder]} numberOfLines={1}>{player?.name || player?.nombre || "Elegir jugador"}{entry.autogol && player ? " · autogol" : ""}</Text>
                <Ionicons name="chevron-forward" size={17} color={APP_COLORS.campo} />
              </Pressable>
              <Pressable style={styles.ownGoalToggle} onPress={() => {
                const setScorers = side === "local" ? setHomeScorers : setAwayScorers;
                setScorers((current) => current.map((value, goalIndex) => goalIndex === index
                  ? { ...entry, playerId: "", autogol: !entry.autogol }
                  : value));
                setSaveError("");
              }}>
                <Ionicons name={entry.autogol ? "checkbox" : "square-outline"} size={16} color={APP_COLORS.campo} />
                <Text style={styles.ownGoalText}>Autogol (lo hizo un jugador rival)</Text>
              </Pressable>
              {!scorerRoster.length ? <Text style={styles.noPlayersHint}>No hay jugadores cargados para {rosterTeamName}.</Text> : null}
            </View>
          );
        })}
      </View>
    );
  };

  const renderMatch = ({ item }) => {
    const home = teamsById.get(item.localId)?.name || item.localName || item.localId || "Local";
    const away = teamsById.get(item.visitanteId)?.name || item.visitanteName || item.visitanteId || "Visitante";
    const homeEntries = existingScorers(item, "local");
    const awayEntries = existingScorers(item, "visitante");
    const names = entries => entries.filter(entry => entry.playerId).map(entry =>
      `${playersById.get(entry.playerId)?.name || "Jugador"}${entry.autogol ? " (autogol)" : ""}`);
    const homeScorers = names(homeEntries);
    const awayScorers = names(awayEntries);
    const hasGoalScorers = homeScorers.length || awayScorers.length;
    const complete = item.hasResult && homeScorers.length === item.golesLocal && awayScorers.length === item.golesVisitante
      && (item.eventos || []).filter(isGoal).length === item.golesLocal + item.golesVisitante;
    return (
      <View style={styles.matchCard}><Pressable onPress={() => openEditor(item)} accessibilityRole="button">
        <View style={styles.matchHeader}>
          <Text style={[styles.meta,{flex:1}]}>{matchLabel(item)}{"\n"}{matchSchedule(item)}{resolution(item) ? " · "+resolution(item) : ""}</Text>
          <View style={[styles.status, complete ? styles.statusDone : styles.statusPending]}>
            <Text style={[styles.statusText, complete ? styles.statusTextDone : styles.statusTextPending]}>{item.enJuego ? "EN JUEGO" : !item.hasResult ? "PENDIENTE" : complete ? "FINALIZADO" : "FALTAN GOLEADORES"}</Text>
          </View>
        </View>
        <View style={styles.scoreLine}>
          <Text style={styles.clubName} numberOfLines={1}>{home}</Text>
          <Text style={styles.result}>{item.hasResult ? `${item.golesLocal}  –  ${item.golesVisitante}` : "—  :  —"}</Text>
          <Text style={[styles.clubName, styles.awayName]} numberOfLines={1}>{away}</Text>
        </View>
        {item.hasResult && (hasGoalScorers || Number(item.golesLocal) + Number(item.golesVisitante) > 0) ? (
          <Text style={styles.scorerSummary} numberOfLines={2}>
            ⚽ {home}: {homeScorers.join(", ") || "sin goleadores"}  ·  {away}: {awayScorers.join(", ") || "sin goleadores"}
          </Text>
        ) : null}
        {item.resultUpdatedByName ? <Text style={styles.editorName}>Última carga: {item.resultUpdatedByName}</Text> : null}
        <View style={styles.editHint}><Ionicons name="create-outline" size={15} color={APP_COLORS.campo} /><Text style={styles.editHintText}>{!item.hasResult ? "Tocá para cargar marcador y goles" : complete ? "Tocá para corregir" : "Tocá para completar los goleadores"}</Text></View>
      </Pressable>
      {profile?.role==="admin" && !item.hasResult ? <Pressable accessibilityRole="button" onPress={() => { setNotice(""); setSchedule({ round: item.fechaNumero, match: item }); }} style={styles.changeDay}>
        <Ionicons name="calendar-outline" size={16} color={APP_COLORS.campo} /><Text style={styles.editHintText}>Cambiar programación</Text>
      </Pressable> : null}
      {profile?.role === "admin" ? <Pressable accessibilityRole="button" accessibilityLabel={`Eliminar partido ${home} contra ${away}`} onPress={() => { setRemoveError(""); setRemovingMatch(item); }} style={{ paddingVertical: 12 }}><Text style={{ color: "#a32f2f", fontWeight: "700" }}>Eliminar partido</Text></Pressable> : null}
      </View>
    );
  };

  if (profileLoading) return <View style={styles.center}><ActivityIndicator color={APP_COLORS.campo} /><Text style={styles.helper}>Revisando tu acceso…</Text></View>;
  if (!canEdit) return (
    <View style={styles.noAccess}>
      <View style={styles.noAccessIcon}><Ionicons name="lock-closed-outline" size={30} color={APP_COLORS.campo} /></View>
      <Text style={styles.noAccessTitle}>Esta sección es para corresponsales</Text>
      <Text style={styles.noAccessText}>Pedile al administrador que habilite tu usuario desde “Más opciones → Corresponsales”. Después volvé a entrar acá.</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Modal visible={!!removingMatch} transparent animationType="fade" onRequestClose={() => { if (!removing) setRemovingMatch(null); }}>
        <View style={styles.modalOverlay}><View style={styles.modalCard}>
          <Text style={styles.modalTitle}>¿Eliminar este partido?</Text>
          <Text style={{ color: APP_COLORS.campo, marginTop: 12, lineHeight: 20 }}>{removingMatch ? `${teamsById.get(removingMatch.localId)?.name || removingMatch.localId} vs ${teamsById.get(removingMatch.visitanteId)?.name || removingMatch.visitanteId}` : ""}</Text>
          <Text style={{ color: APP_COLORS.textoSecundario, marginTop: 8, lineHeight: 20 }}>Se quitará de los resultados, la tabla y los goleadores. Si la fecha tiene una votación, se anulará con sus resultados. Se conservará un registro privado.</Text>
          {!!removeError && <Text accessibilityLiveRegion="polite" style={{ color: "#a32f2f", marginTop: 10 }}>{removeError}</Text>}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 16, marginTop: 20 }}>
            <Pressable accessibilityRole="button" disabled={removing} onPress={() => setRemovingMatch(null)} style={{ padding: 10 }}><Text style={{ color: APP_COLORS.texto, fontWeight: "700" }}>Cancelar</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={removing} onPress={async () => {
              if (removing || !removingMatch) return;
              setRemoving(true); setRemoveError("");
              try { await removeMatch(removingMatch, auth.currentUser); setRemovingMatch(null); setNotice("Partido eliminado de los resultados y las estadísticas."); }
              catch (err) { setRemoveError(err?.code === "permission-denied" ? "Firebase rechazó la eliminación. Hay que actualizar las reglas de Firestore." : err.message || "No se pudo eliminar el partido."); }
              finally { setRemoving(false); }
            }} style={{ padding: 10 }}><Text style={{ color: "#a32f2f", fontWeight: "800" }}>{removing ? "Eliminando…" : "Sí, eliminar"}</Text></Pressable>
          </View>
        </View></View>
      </Modal>
      <View style={styles.pageHeader}>
        <View style={{ flex: 1 }}><Text style={styles.title}>Partidos y goles</Text></View>
        {profile?.role==="admin" && league ? <Pressable accessibilityRole="button" disabled={loading || !!error} onPress={() => { setNotice(""); setSchedule({ round: (rounds[0] || 0) + 1 }); }} style={styles.programButton}>
          <Ionicons name="add" size={19} color="#fff" /><Text style={styles.programText}>Nueva fecha</Text>
        </Pressable> : <Pressable style={styles.programButton} onPress={()=>navigation.navigate("Season",{competition})}><Text style={styles.programText}>Ver cruces</Text></Pressable>}
      </View>
      <CompetitionPicker items={ORDER} value={competition} onChange={next=>{
        setCompetition(next); setRound(null); setNotice(""); setSearch("");
        changeDivision(CUPS.includes(next)?"AB":division==="AB"?"A":division);
      }}/>
      {division!=="AB" && <View style={styles.divisionRow}>
        {["A", "B"].map((item) => <Pressable accessibilityRole="button" key={item} onPress={() => changeDivision(item)} style={[styles.divisionButton, division === item && styles.divisionActive]}><Text style={[styles.divisionText, division === item && styles.divisionTextActive]}>División {item}</Text></Pressable>)}
      </View>}
      <View style={styles.filterRow}>
        {league && <Pressable accessibilityRole="button" onPress={() => setRoundPicker(true)} style={styles.roundSelect}>
          <Text style={styles.filterText}>{round === "TODAS" ? "Todas las fechas" : `Fecha ${round}`}</Text><Ionicons name="chevron-down" size={16} color={APP_COLORS.campo} />
        </Pressable>}
        <TextInput accessibilityLabel="Buscar por equipo" value={search} onChangeText={setSearch} placeholder="Buscar equipo…" placeholderTextColor={APP_COLORS.textoSecundario} style={styles.searchInput} returnKeyType="search" />
      </View>
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
      {!loading && !error ? <View style={styles.toolsRow}>
        <Text style={styles.filterSummary}>{pendingCount === 1 ? "1 partido pendiente" : `${pendingCount} partidos pendientes`}</Text>
        {profile?.role==="admin" && league && round !== "TODAS" ? <Pressable accessibilityRole="button" onPress={() => { setNotice(""); setSchedule({ round }); }} style={styles.changeDay}>
          <Ionicons name="add-circle-outline" size={16} color={APP_COLORS.campo} /><Text style={styles.filterText}>Agregar partido</Text></Pressable> : null}
      </View> : null}

      {loading ? <ActivityIndicator color={APP_COLORS.campo} style={{ marginTop: 30 }} /> : error ? <Pressable onPress={load} style={styles.empty}><Text style={styles.emptyText}>{error} Tocá para reintentar.</Text></Pressable> : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderMatch}
          contentContainerStyle={styles.listContent}
          refreshing={loading}
          onRefresh={load}
          ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyText}>{matches.length ? "No encontramos partidos con ese filtro." : "No hay partidos cargados para esta división."}</Text></View>}
        />
      )}

      {schedule ? <ScheduleEditor division={division} competition={competition} initialRound={schedule.round} match={schedule.match} teams={teams} matches={regular} onClose={() => setSchedule(null)}
        onSaved={(number, message) => { setSchedule(null); setRound(!schedule.match && league && number > 0 ? number : "TODAS"); setSearch(""); setNotice(message); }} /> : null}
      <Modal visible={roundPicker} transparent animationType="fade" onRequestClose={() => setRoundPicker(false)}>
        <View style={styles.modalOverlay}><View style={styles.modalCard}>
          <View style={styles.modalHeader}><Text style={styles.modalTitle}>Elegí la fecha</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar fechas" onPress={() => setRoundPicker(false)} style={styles.closeButton}><Ionicons name="close" size={20} color={APP_COLORS.campo} /></Pressable></View>
          <ScrollView style={styles.editorScroll}>{["TODAS", ...rounds].map(value => <Pressable accessibilityRole="button" key={String(value)} style={styles.playerOption} onPress={() => { setRound(value); setRoundPicker(false); }}>
            <Text style={styles.playerOptionName}>{value === "TODAS" ? "Todas las fechas" : `Fecha ${value}`}</Text>{value === round ? <Ionicons name="checkmark" size={19} color={APP_COLORS.campo} /> : null}
          </Pressable>)}</ScrollView>
        </View></View>
      </Modal>
      <Modal visible={!!editingMatch} transparent animationType="fade" onRequestClose={() => { if (!saving) pickerTarget ? setPickerTarget(null) : setEditingMatch(null); }}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {pickerTarget ? (
              <>
                <View style={styles.modalHeader}>
                  <View style={{ flex: 1 }}><Text style={styles.modalEyebrow}>GOL {pickerTarget.index + 1} · A FAVOR DE {pickerTarget.creditedTeamName.toUpperCase()}</Text><Text style={styles.modalTitle}>{pickerTarget.isOwnGoal ? "¿Qué jugador rival lo hizo?" : "¿Quién hizo el gol?"}</Text></View>
                  <Pressable onPress={() => setPickerTarget(null)} accessibilityLabel="Volver al marcador" style={styles.closeButton}><Ionicons name="arrow-back" size={20} color={APP_COLORS.campo} /></Pressable>
                </View>
                <TextInput accessibilityLabel="Buscar jugador" placeholder="Buscar jugador…" placeholderTextColor={APP_COLORS.textoSecundario} style={styles.playerSearch} value={playerSearch} onChangeText={setPlayerSearch} />
                <ScrollView style={styles.playerPickerList} keyboardShouldPersistTaps="handled">
                  {playersForTeam(pickerTarget.teamId).filter(player => normalize(player.name).includes(normalize(playerSearch))).map((player) => (
                    <Pressable key={player.id} style={styles.playerOption} onPress={() => selectScorer(player)}>
                      <View style={styles.playerOptionIcon}><Ionicons name="person-outline" size={17} color={APP_COLORS.campo} /></View>
                      <Text style={styles.playerOptionName}>{player.name || "Jugador"}</Text>
                      <Ionicons name="chevron-forward" size={16} color={APP_COLORS.textoSecundario} />
                    </Pressable>
                  ))}
                  {!playersForTeam(pickerTarget.teamId).length ? <Text style={styles.noPlayersHint}>Este equipo todavía no tiene jugadores registrados.</Text> : null}
                  {playerSearch && !playersForTeam(pickerTarget.teamId).some(player => normalize(player.name).includes(normalize(playerSearch))) ? <Text style={styles.helper}>No encontramos ese jugador.</Text> : null}
                </ScrollView>
              </>
            ) : (
              <>
                <View style={styles.modalHeader}>
                  <View style={{ flex: 1 }}><Text style={styles.modalEyebrow}>RESULTADO + GOLEADORES</Text><Text style={styles.modalTitle}>Cargar partido</Text></View>
                  <Pressable onPress={() => !saving && setEditingMatch(null)} accessibilityLabel="Cerrar" style={styles.closeButton}><Ionicons name="close" size={20} color={APP_COLORS.campo} /></Pressable>
                </View>
                {editingMatch ? <Text style={styles.modalMatch}>{teamsById.get(editingMatch.localId)?.name || editingMatch.localName || editingMatch.localId} vs {teamsById.get(editingMatch.visitanteId)?.name || editingMatch.visitanteName || editingMatch.visitanteId}</Text> : null}
                <ScrollView pointerEvents={saving ? "none" : "auto"} style={styles.editorScroll} keyboardShouldPersistTaps="handled">
                  <View style={{flexDirection:"row",justifyContent:"center",gap:12,marginTop:12}}>
                    {[true,false].map(value=><Pressable accessibilityRole="button" key={String(value)} onPress={()=>setEnJuego(value)} style={{padding:10,borderRadius:10,backgroundColor:enJuego===value?APP_COLORS.suave:APP_COLORS.fondo}}><Text style={{color:APP_COLORS.texto,fontWeight:"700"}}>{value?"En juego":"Finalizado"}</Text></Pressable>)}
                  </View>
                  <View style={styles.scoreInputs}>
                    <View style={styles.scoreInputGroup}><Text style={styles.inputLabel}>LOCAL</Text><TextInput value={homeGoals} onChangeText={(value) => changeGoalCount("local", value)} keyboardType="number-pad" inputMode="numeric" maxLength={2} style={styles.scoreInput} accessibilityLabel="Goles del equipo local" /></View>
                    <Text style={styles.inputDash}>–</Text>
                    <View style={styles.scoreInputGroup}><Text style={styles.inputLabel}>VISITANTE</Text><TextInput value={awayGoals} onChangeText={(value) => changeGoalCount("visitante", value)} keyboardType="number-pad" inputMode="numeric" maxLength={2} style={styles.scoreInput} accessibilityLabel="Goles del equipo visitante" /></View>
                  </View>
                  {editingMatch && !enJuego && !["regular","group"].includes(editingMatch.stage) && (editingMatch.advantage ?
                    <Text style={styles.helper}>En caso de empate clasifica {teamsById.get(editingMatch.advantage)?.name}.</Text> :
                    <View style={{gap:10}}>
                      <Pressable accessibilityRole="checkbox" accessibilityState={{checked:extraTime}} onPress={()=>setExtraTime(!extraTime)} style={styles.ownGoalToggle}>
                        <Ionicons name={extraTime?"checkbox":"square-outline"} size={20} color={APP_COLORS.campo}/><Text style={styles.ownGoalText}>Alargue · incluí sus goles en el marcador</Text>
                      </Pressable>
                      {homeGoals!=="" && awayGoals!=="" && Number(homeGoals)===Number(awayGoals) && <>
                        <Text style={styles.helper}>Tanda de penales · no suma goles individuales</Text>
                        <View style={{flexDirection:"row",gap:12,justifyContent:"center"}}>
                        {penalties.map((v,i)=><TextInput key={i} accessibilityLabel={i?"Penales visitante":"Penales local"} style={styles.scoreInput} value={v} maxLength={2} keyboardType="number-pad" inputMode="numeric" placeholder={i?"Vis.":"Loc."}
                          onChangeText={value=>setPenalties(p=>p.map((n,j)=>i===j?value.replace(/\D/g,""):n))}/>)}
                        </View>
                      </>}
                    </View>)}
                  <Text style={styles.scorerInstruction}>Elegí quién hizo cada gol. Si fue un autogol, activá esa opción y seleccioná al jugador rival; ese gol no suma a su tabla personal.</Text>
                  {editingMatch ? renderScorerFields(
                    "local",
                    editingMatch.localId,
                    teamsById.get(editingMatch.localId)?.name || editingMatch.localName || "Local",
                    editingMatch.visitanteId,
                    teamsById.get(editingMatch.visitanteId)?.name || editingMatch.visitanteName || "Visitante",
                    homeScorers
                  ) : null}
                  {editingMatch ? renderScorerFields(
                    "visitante",
                    editingMatch.visitanteId,
                    teamsById.get(editingMatch.visitanteId)?.name || editingMatch.visitanteName || "Visitante",
                    editingMatch.localId,
                    teamsById.get(editingMatch.localId)?.name || editingMatch.localName || "Local",
                    awayScorers
                  ) : null}
                </ScrollView>
                {saveError ? <Text style={styles.saveError}>{saveError}</Text> : <Text style={styles.helper}>Los goleadores elegidos actualizarán la tabla de goleadores.</Text>}
                <Pressable accessibilityRole="button" onPress={latestMatch ? () => openEditor(latestMatch) : saveResult} disabled={saving} style={[styles.saveButton, saving && { opacity: 0.65 }]}>
                  {saving ? <ActivityIndicator color="#fff" /> : <><Ionicons name={latestMatch ? "refresh" : "checkmark-circle-outline"} size={19} color="#fff" /><Text style={styles.saveButtonText}>{latestMatch ? "Ver la última carga" : "Guardar resultado y goleadores"}</Text></>}
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: "100%", maxWidth: 780, alignSelf: "center", backgroundColor: APP_COLORS.fondo },
  pageHeader: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
  programButton: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, paddingHorizontal: 12, borderRadius: 13, backgroundColor: APP_COLORS.campo },
  programText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  filterRow: { flexDirection: "row", gap: 8, marginHorizontal: 16 },
  roundSelect: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, borderWidth: 1, borderColor: APP_COLORS.borde, backgroundColor: "#fff", borderRadius: 12, paddingHorizontal: 12, minHeight: 44 },
  filterText: { color: APP_COLORS.campo, fontSize: 13, fontWeight: "700" },
  toolsRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: 16, minHeight: 42 },
  changeDay: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, minHeight: 40 },
  filterSummary: { color: APP_COLORS.textoSecundario, fontSize: 12 },
  notice: { color: APP_COLORS.texto, backgroundColor: APP_COLORS.suave, padding: 9, marginHorizontal: 16, borderRadius: 8, marginTop: 8, fontWeight: "700" },
  playerSearch: { minHeight: 44, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: APP_COLORS.borde, marginTop: 10, fontSize: 15, color: APP_COLORS.texto },
  title: { color: APP_COLORS.texto, fontSize: 23, fontWeight: "900" },
  divisionRow: { flexDirection: "row", gap: 9, paddingHorizontal: 16, marginBottom: 11 },
  divisionButton: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: APP_COLORS.borde, backgroundColor: "#fff" },
  divisionActive: { borderColor: APP_COLORS.campo, backgroundColor: APP_COLORS.campo },
  divisionText: { color: APP_COLORS.texto, fontSize: 11, fontWeight: "700" },
  divisionTextActive: { color: "#fff" },
  searchInput: { flex: 1, minWidth: 0, backgroundColor: "#fff", borderWidth: 1, borderColor: APP_COLORS.suave, borderRadius: 13, paddingHorizontal: 10, color: APP_COLORS.texto, fontSize: 14 },
  listContent: { paddingHorizontal: 16, paddingBottom: 28, gap: 9 },
  matchCard: { backgroundColor: "#fff", borderRadius: 16, padding: 13, borderWidth: 1, borderColor: APP_COLORS.suave },
  matchHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  meta: { color: APP_COLORS.textoSecundario, fontSize: 9, fontWeight: "900", letterSpacing: 0.6 },
  status: { borderRadius: 10, paddingVertical: 4, paddingHorizontal: 7 },
  statusPending: { backgroundColor: "#fff3dd" },
  statusDone: { backgroundColor: APP_COLORS.suave },
  statusText: { fontSize: 8, fontWeight: "900" },
  statusTextPending: { color: "#90641b" },
  statusTextDone: { color: APP_COLORS.campo },
  scoreLine: { flexDirection: "row", alignItems: "center", marginTop: 11, gap: 6 },
  clubName: { flex: 1, color: APP_COLORS.texto, fontSize: 12, fontWeight: "700" },
  awayName: { textAlign: "right" },
  result: { minWidth: 74, textAlign: "center", color: APP_COLORS.texto, fontWeight: "900", fontSize: 18 },
  scorerSummary: { color: APP_COLORS.campo, fontSize: 10, lineHeight: 15, marginTop: 9 },
  editorName: { color: APP_COLORS.textoSecundario, fontSize: 9, marginTop: 6 },
  editHint: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 7 },
  editHintText: { color: APP_COLORS.campo, fontSize: 10, fontWeight: "700" },
  empty: { padding: 22, alignItems: "center" },
  emptyText: { color: APP_COLORS.textoSecundario, textAlign: "center", fontSize: 12, lineHeight: 18 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: APP_COLORS.fondo },
  helper: { color: APP_COLORS.textoSecundario, fontSize: 10, lineHeight: 15, textAlign: "center", marginTop: 7 },
  noAccess: { flex: 1, alignItems: "center", justifyContent: "center", padding: 30, backgroundColor: APP_COLORS.fondo },
  noAccessIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: APP_COLORS.suave, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  noAccessTitle: { color: APP_COLORS.texto, fontSize: 19, fontWeight: "900", textAlign: "center" },
  noAccessText: { color: APP_COLORS.textoSecundario, fontSize: 13, textAlign: "center", lineHeight: 19, marginTop: 9, maxWidth: 360 },
  modalOverlay: { flex: 1, backgroundColor: APP_COLORS.sombra, padding: 18, justifyContent: "center", alignItems: "center" },
  modalCard: { width: "100%", maxWidth: 430, maxHeight: "90%", backgroundColor: "#fff", borderRadius: 22, padding: 20 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalEyebrow: { color: APP_COLORS.campo, fontWeight: "900", fontSize: 9, letterSpacing: 1.1 },
  modalTitle: { color: APP_COLORS.texto, fontWeight: "900", fontSize: 20, marginTop: 3 },
  closeButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: APP_COLORS.fondo, alignItems: "center", justifyContent: "center" },
  modalMatch: { color: APP_COLORS.textoSecundario, fontSize: 12, fontWeight: "700", textAlign: "center", marginTop: 16 },
  editorScroll: { flexGrow: 0, marginTop: 3 },
  scoreInputs: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14, marginTop: 18 },
  scoreInputGroup: { alignItems: "center", gap: 6 },
  inputLabel: { color: APP_COLORS.textoSecundario, fontSize: 9, fontWeight: "900" },
  scoreInput: { width: 76, height: 68, backgroundColor: APP_COLORS.fondo, borderWidth: 1, borderColor: APP_COLORS.borde, borderRadius: 16, color: APP_COLORS.texto, textAlign: "center", fontSize: 29, fontWeight: "900" },
  inputDash: { color: APP_COLORS.textoSecundario, fontSize: 23, fontWeight: "800", marginTop: 15 },
  scorerInstruction: { color: APP_COLORS.textoSecundario, fontSize: 10, lineHeight: 15, textAlign: "center", paddingHorizontal: 8, marginTop: 11, marginBottom: 3 },
  scorerSection: { backgroundColor: APP_COLORS.fondo, borderWidth: 1, borderColor: APP_COLORS.suave, borderRadius: 14, padding: 10, marginTop: 10 },
  scorerSectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  scorerSectionTitle: { color: APP_COLORS.texto, fontWeight: "800", fontSize: 11, flex: 1 },
  scorerCount: { color: APP_COLORS.campo, fontWeight: "900", fontSize: 10 },
  goalEntry: { marginTop: 6 },
  scorerPickRow: { minHeight: 40, backgroundColor: "#fff", borderWidth: 1, borderColor: APP_COLORS.suave, borderRadius: 11, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 10, marginTop: 6 },
  ownGoalToggle: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4 },
  ownGoalText: { color: APP_COLORS.textoSecundario, fontSize: 10, fontWeight: "700" },
  goalNumber: { width: 23, height: 23, borderRadius: 12, backgroundColor: APP_COLORS.suave, alignItems: "center", justifyContent: "center" },
  goalNumberText: { color: APP_COLORS.campo, fontSize: 10, fontWeight: "900" },
  scorerPickName: { flex: 1, color: APP_COLORS.texto, fontWeight: "700", fontSize: 11 },
  scorerPlaceholder: { color: APP_COLORS.textoSecundario, fontWeight: "600" },
  noGoalsHint: { color: APP_COLORS.textoSecundario, fontSize: 10, paddingVertical: 3 },
  noPlayersHint: { color: "#8a6021", backgroundColor: "#fff7e8", borderRadius: 10, padding: 10, fontSize: 10, lineHeight: 15, marginTop: 6 },
  playerPickerList: { maxHeight: 520, marginTop: 12 },
  playerOption: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: APP_COLORS.suave, paddingHorizontal: 3 },
  playerOptionIcon: { width: 31, height: 31, borderRadius: 11, backgroundColor: APP_COLORS.fondo, alignItems: "center", justifyContent: "center" },
  playerOptionName: { flex: 1, color: APP_COLORS.texto, fontSize: 12, fontWeight: "700" },
  saveError: { color: "#a63830", textAlign: "center", fontSize: 11, lineHeight: 16, marginTop: 14 },
  saveButton: { minHeight: 48, borderRadius: 14, backgroundColor: APP_COLORS.campo, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 16 },
  saveButtonText: { color: "#fff", fontWeight: "900", fontSize: 13 },
});
