import { APP_COLORS } from "../theme/colors";
import React, { useMemo, useState } from "react";
import { ScrollView, View, Text, Pressable, StyleSheet } from "react-native";
import { createDemoLeague } from "../data/demoLeague";
import { calculateVoteHistory } from "../utils/voteHistory";
import { currentVoteRanking, historicVoteRankings } from "../utils/voteRanking";
import VoteRankingTable from "../components/VoteRankingTable";
import PollWinners from "../components/PollWinners";
import { scorerRanking } from "../utils/scorers";

export default function DemoLeagueScreen() {
  const [division, setDivision] = useState("A");
  const [tab, setTab] = useState("Resultados");
  const [round, setRound] = useState(8);
  const [showAllVotes, setShowAllVotes] = useState(false);
  const [teamId, setTeamId] = useState(null);
  const league = useMemo(() => createDemoLeague(division), [division]);
  const favoriteRanking = useMemo(() => [...createDemoLeague("A").favorites, ...createDemoLeague("B").favorites].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)), []);
  const team = league.teams.find(t => t.id === teamId) || league.teams[0];
  const totals = useMemo(() => calculateVoteHistory(league.polls, league.votesByPoll), [league]);
  const rankings = historicVoteRankings(league.players, totals, league.teams, showAllVotes ? Infinity : 5);
  const currentPoll = league.polls.find(p => p.fechaNumero === 8);
  const currentRanking = currentVoteRanking(league.players, league.votesByPoll[currentPoll?.id] || [], league.teams).slice(0, 5);
  const history = { polls: league.polls, votesByPoll: league.votesByPoll };
  const names = new Map(league.teams.map(t => [t.id, t.name]));
  const playerNames = new Map(league.players.map(p => [p.id, p.name]));
  const goals = scorerRanking(league.matches, league.players);
  const goalsByPlayer = new Map(goals.map(p => [p.id, p.goles]));
  const standings = useMemo(() => {
    const table = new Map(league.teams.map(t => [t.id, { ...t, played: 0, points: 0, gf: 0, ga: 0 }]));
    league.matches.filter(m => m.hasResult).forEach(m => {
      const home = table.get(m.localId), away = table.get(m.visitanteId);
      home.played++; away.played++; home.gf += m.golesLocal; home.ga += m.golesVisitante;
      away.gf += m.golesVisitante; away.ga += m.golesLocal;
      if (m.golesLocal > m.golesVisitante) home.points += 3;
      else if (m.golesLocal < m.golesVisitante) away.points += 3;
      else { home.points++; away.points++; }
    });
    return [...table.values()].sort((a, b) => b.points - a.points || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.name.localeCompare(b.name));
  }, [league]);

  return <ScrollView style={styles.background} contentContainerStyle={styles.content}>
    <View style={styles.notice}><Text style={styles.noticeTitle}>MODO PRUEBA · DATOS INVENTADOS</Text><Text style={styles.noticeText}>Este espacio es de consulta y no guarda cambios en Firebase.</Text></View>
    <View style={styles.buttons}>{["A", "B"].map(d => <Pressable key={d} style={[styles.button, division === d && styles.selected]} onPress={() => { setDivision(d); setTeamId(null); }}><Text style={[styles.buttonText, division === d && styles.selectedText]}>División {d}</Text></Pressable>)}</View>
    <View style={styles.buttons}>{["Resultados", "Tabla", "Equipos", "Votaciones", "Favoritos", "Goleadores", "Noticias"].map(item => <Pressable key={item} style={[styles.button, tab === item && styles.selected]} onPress={() => setTab(item)}><Text style={[styles.buttonText, tab === item && styles.selectedText]}>{item}</Text></Pressable>)}</View>
    {tab === "Resultados" && <View style={styles.card}>
      <Text style={styles.title}>Partidos · Fecha {round}</Text>
      <View style={styles.buttons}>{Array.from({ length: 9 }, (_, i) => i + 1).map(n => <Pressable key={n} style={[styles.smallButton, round === n && styles.selected]} onPress={() => setRound(n)}><Text style={[styles.buttonText, round === n && styles.selectedText]}>{n}</Text></Pressable>)}</View>
      {round === 9 && <Text style={styles.note}>Próxima fecha simulada: {league.matches.find(m => m.fechaNumero === 9)?.dateIso}</Text>}
      {league.matches.filter(m => m.fechaNumero === round).map(m => <View key={m.id} style={styles.line}>
        <Text style={styles.strong}>{names.get(m.localId)} {m.hasResult ? `${m.golesLocal} – ${m.golesVisitante}` : "vs"} {names.get(m.visitanteId)}</Text>
        {m.eventos.length > 0 && <Text style={styles.note}>Goles: {m.eventos.map(e => playerNames.get(e.jugadorId)).join(", ")}</Text>}
      </View>)}
      {league.teams.filter(team => !league.matches.some(m => m.fechaNumero === round && (m.localId === team.id || m.visitanteId === team.id))).map(team => <Text key={team.id} style={styles.note}>Fecha libre: {team.name}</Text>)}
    </View>}
    {tab === "Tabla" && <View style={styles.card}><Text style={styles.title}>Posiciones · División {division}</Text><Text style={styles.note}>Resultados ficticios hasta la fecha 8</Text>
      <View style={[styles.line, { flexDirection: "row" }]}><Text style={{ flex: 3, fontWeight: "800", color: APP_COLORS.textoSecundario }}>Equipo</Text><Text style={{ flex: 1, textAlign: "center", fontWeight: "800", color: APP_COLORS.textoSecundario }}>PJ</Text><Text style={{ flex: 1, textAlign: "center", fontWeight: "800", color: APP_COLORS.textoSecundario }}>DG</Text><Text style={{ flex: 1, textAlign: "right", fontWeight: "800", color: APP_COLORS.textoSecundario }}>Pts</Text></View>
      {standings.map((team, i) => <View key={team.id} style={[styles.line, { flexDirection: "row" }]}><Text style={[styles.strong, { flex: 3 }]}>{i + 1}. {team.name}</Text><Text style={{ flex: 1, textAlign: "center", color: APP_COLORS.texto }}>{team.played}</Text><Text style={{ flex: 1, textAlign: "center", color: APP_COLORS.texto }}>{team.gf - team.ga}</Text><Text style={[styles.strong, { flex: 1, textAlign: "right" }]}>{team.points}</Text></View>)}
    </View>}
    {tab === "Equipos" && <View style={styles.card}><Text style={styles.title}>Equipos y planteles</Text>
      <View style={styles.buttons}>{league.teams.map(t => <Pressable key={t.id} style={[styles.button, team.id === t.id && styles.selected]} onPress={() => setTeamId(t.id)}><Text style={[styles.buttonText, team.id === t.id && styles.selectedText]}>{t.name}</Text></Pressable>)}</View>
      <Text style={styles.heading}>{team.name} · 20 jugadores</Text>
      {league.players.filter(p => p.teamId === team.id).map(p => <View key={p.id} style={styles.line}><Text style={styles.strong}>{p.name}</Text><Text style={styles.note}>{goalsByPlayer.get(p.id) || 0} goles · {totals[p.id]?.votos || 0} votos acumulados</Text></View>)}
    </View>}
    {tab === "Votaciones" && <><View style={styles.card}><Text style={styles.title}>Fecha 8 · Votación abierta simulada</Text><Text style={styles.note}>Vista de prueba: no se pueden enviar votos desde aquí.</Text><VoteRankingTable rows={currentRanking} /></View><View style={styles.card}><Text style={styles.title}>Ranking acumulado</Text>
      <Text style={styles.heading}>Más veces jugador de la fecha</Text><VoteRankingTable rows={rankings.awards} showAwards />
      <Text style={styles.heading}>Más votos acumulados</Text><VoteRankingTable rows={rankings.votes} />
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAllVotes }} onPress={() => setShowAllVotes(value => !value)} style={{ paddingVertical: 14 }}><Text style={{ color: APP_COLORS.campo, fontWeight: "800" }}>{showAllVotes ? "Mostrar top 5" : "Ver todos los jugadores votados"}</Text></Pressable>
    </View><PollWinners history={history} players={league.players} teams={league.teams} /></>}
    {tab === "Favoritos" && <View style={styles.card}><Text style={styles.title}>Ranking de hinchas ★</Text>
      <Text style={styles.note}>100 estrellas ficticias · Divisiones A y B</Text>
      <View style={[styles.line, { flexDirection: "row" }]}><Text style={{ flex: 3, fontWeight: "800", color: APP_COLORS.textoSecundario }}>Equipo</Text><Text style={{ flex: 1, textAlign: "center", fontWeight: "800", color: APP_COLORS.textoSecundario }}>División</Text><Text style={{ flex: 1, textAlign: "right", fontWeight: "800", color: APP_COLORS.textoSecundario }}>Estrellas</Text></View>
      {favoriteRanking.map((team, index) => <View key={team.id} style={[styles.line, { flexDirection: "row" }]}><Text style={[styles.strong, { flex: 3 }]}>{index + 1}. {team.name}</Text><Text style={{ flex: 1, textAlign: "center", color: APP_COLORS.texto }}>{team.divisionId}</Text><Text style={[styles.strong, { flex: 1, textAlign: "right" }]}>{team.count}</Text></View>)}
    </View>}
    {tab === "Goleadores" && <View style={styles.card}><Text style={styles.title}>Tabla de goleadores</Text>{goals.slice(0, 20).map((p, i) => <View key={p.id} style={styles.line}><Text style={styles.strong}>{i + 1}. {p.name} · {names.get(p.teamId)}</Text><Text style={styles.note}>{p.goles} goles</Text></View>)}</View>}
    {tab === "Noticias" && <View style={styles.card}><Text style={styles.title}>Noticias de los equipos</Text>{league.news.map(n => <View key={n.id} style={styles.line}><Text style={styles.strong}>{n.title}</Text><Text style={styles.note}>{n.body}</Text></View>)}</View>}
  </ScrollView>;
}
const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: APP_COLORS.suave }, content: { width: "100%", maxWidth: 820, alignSelf: "center", padding: 16, paddingBottom: 36 },
  notice: { backgroundColor: "#fff2c9", borderRadius: 14, padding: 14 }, noticeTitle: { color: "#654500", fontWeight: "900" }, noticeText: { color: "#654500", marginTop: 4, fontSize: 13 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 }, button: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: APP_COLORS.borde }, smallButton: { width: 37, alignItems: "center", paddingVertical: 8, borderRadius: 9, borderWidth: 1, borderColor: APP_COLORS.borde },
  selected: { backgroundColor: APP_COLORS.campo, borderColor: APP_COLORS.campo }, buttonText: { color: APP_COLORS.texto, fontWeight: "700", fontSize: 13 }, selectedText: { color: "#fff" },
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: APP_COLORS.suave, borderRadius: 16, padding: 15, marginTop: 14 }, title: { color: APP_COLORS.texto, fontSize: 19, fontWeight: "800" }, heading: { color: APP_COLORS.campo, fontSize: 15, fontWeight: "800", marginTop: 20 },
  line: { borderTopWidth: 1, borderColor: APP_COLORS.suave, paddingVertical: 11, marginTop: 5 }, strong: { fontSize: 14, fontWeight: "700", color: APP_COLORS.texto }, note: { color: APP_COLORS.textoSecundario, fontSize: 12, marginTop: 5 },
});
