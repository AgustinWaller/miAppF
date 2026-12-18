import { APP_COLORS } from "../theme/colors";
import React, { useMemo, useState } from "react";
import { ScrollView, View, Text, Pressable, StyleSheet } from "react-native";
import { NAMES, ORDER } from "../utils/season";
import { createDemoLeague, demoRound, demoSeason } from "../data/demoLeague";
import { calculateVoteHistory } from "../utils/voteHistory";
import { currentVoteRanking, historicVoteRankings } from "../utils/voteRanking";
import GroupedPicker from "../components/GroupedPicker";
import VoteRankingTable from "../components/VoteRankingTable";
import PollWinners from "../components/PollWinners";
import { scorerRanking } from "../utils/scorers";

const sections = [
  {title:"Campeonato", options:["Resultados","Tabla","Temporada"]},
  {title:"Jugadores e hinchas", options:["Votaciones","Rankings de votación","Equipos","Favoritos","Goleadores"]},
  {options:["Noticias"]}
].map(group=>({...group,options:group.options.map(label=>({label,value:label}))}));

export default function DemoLeagueScreen() {
  const [division, setDivision] = useState("A");
  const [tab, setTab] = useState("Resultados");
  const [round, setRound] = useState(7);
  const [showAllVotes, setShowAllVotes] = useState(false);
  const [teamId, setTeamId] = useState(null);
  const [voteTeam,setVoteTeam] = useState(null);
  const [candidate,setCandidate] = useState(null);
  const resetSelection = () => { setVoteTeam(null); setCandidate(null); };
  const [practice,setPractice] = useState({});
  const [favorite,setFavorite]=useState(null);
  const state=practice[division] || {};
  const update=fn=>setPractice(prev=>({...prev,[division]:fn(prev[division] || {})}));
  const league=useMemo(()=>demoRound(division,practice[division] || {}),[division,practice]);
  const {match}=league;
  const participating = new Set(league.matches.filter(game=>game.fechaNumero===7).flatMap(game=>[game.localId,game.visitanteId]));
  const voteClubs = league.teams.filter(club=>participating.has(club.id));
  const roster = league.players.filter(player=>player.teamId===voteTeam);
  const options = rows=>[{options:rows.map(row=>({value:row.id,label:row.name}))}];
  const example=useMemo(demoSeason,[]);
  const titleName=id=>example.teams.find(t=>t.id===id)?.name;
  const favoriteRanking = useMemo(() => [...createDemoLeague("A").favorites, ...createDemoLeague("B").favorites]
    .map(t=>({...t,count:t.count+Number(t.id===favorite)})).sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name)),[favorite]);
  const team = league.teams.find(t => t.id === teamId) || league.teams[0];
  const totals = useMemo(() => calculateVoteHistory(league.polls, league.votesByPoll), [league]);
  const rankings = historicVoteRankings(league.players, totals, league.teams, showAllVotes ? Infinity : 5);
  const currentPoll = league.polls.find(p => p.fechaNumero === 7);
  const currentRanking = currentVoteRanking(league.players, league.votesByPoll[currentPoll?.id] || [], league.teams).slice(0, 5);
  const history = { polls: league.polls, votesByPoll: league.votesByPoll };
  const names = new Map(league.teams.map(t => [t.id, t.name]));
  const playerNames = new Map(league.players.map(p => [p.id, p.name]));
  const goals = scorerRanking(league.matches, league.players);
  const goalsByPlayer = new Map(goals.map(p => [p.id, p.goles]));
  const standings = useMemo(() => {
    const table = new Map(league.teams.map(t => [t.id, { ...t, played: 0, points: 0, gf: 0, ga: 0 }]));
    league.matches.filter(m => m.hasResult && !m.enJuego).forEach(m => {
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
    <View style={styles.notice}><Text style={styles.noticeTitle}>DEMOSTRACIÓN · DATOS FICTICIOS</Text><Text style={styles.noticeText}>Todo queda en esta pantalla. Al salir se descartan los cambios.</Text><Pressable onPress={()=>{resetSelection();setPractice({});setFavorite(null);setRound(7);setTab("Resultados");setDivision("A");setTeamId(null);}}><Text style={[styles.noticeTitle,{marginTop:11}]}>Reiniciar demo</Text></Pressable></View>
    <View style={styles.buttons}>{["A", "B"].map(d => <Pressable key={d} style={[styles.button, division === d && styles.selected]} onPress={() => { resetSelection();setDivision(d); setTeamId(null); }}><Text style={[styles.buttonText, division === d && styles.selectedText]}>División {d}</Text></Pressable>)}</View>
    <View style={{marginTop:10}}><GroupedPicker label="Sección de la demo" groups={sections} value={tab} onChange={setTab}/></View>
    {tab==="Temporada" && <View style={styles.card}>
      <Text style={styles.title}>Ejemplo de temporada completa</Text>
      <Text style={styles.note}>Escenario independiente de tu práctica de marcador. Las series y los resultados son ficticios.</Text>
      {ORDER.map(c=><View key={c}>
        <Text style={styles.heading}>{NAMES[c]}</Text>
        {example.plan.slots.filter(s=>s.competition===c && ["AB",division].includes(s.divisionId) && s.stage!=="group").map(s=>
          <View style={styles.line} key={s.slot}><Text style={styles.note}>{s.label}</Text><Text style={styles.strong}>{titleName(s.localId)} {s.match.golesLocal} – {s.match.golesVisitante} {titleName(s.visitanteId)}</Text></View>)}
        <Text style={styles.strong}>Campeón · {titleName(example.plan.champions[c] || example.plan.divisions[division][c])}</Text>
      </View>)}
    </View>}
    {tab==="Resultados" && round===7 && <View style={styles.live}>
      <Text style={{color:"#C8E3FF",fontWeight:"800"}}>{state.closed?"FINALIZADO":"●  EN VIVO"}  ·  APERTURA  ·  FECHA 7</Text>
      <View style={{flexDirection:"row",alignItems:"center",gap:8,marginVertical:16}}>
        {[match.localId,match.visitanteId].map((id,i)=><View key={id} style={{flex:1,alignItems:"center",gap:7}}>
          <Text style={{color:"white",fontWeight:"800",textAlign:"center"}}>{names.get(id)}</Text>
          <Text style={{color:"white",fontWeight:"900",fontSize:36}}>{i?match.golesVisitante:match.golesLocal}</Text>
          {!state.closed && <Pressable style={styles.button} onPress={()=>update(p=>p.closed?p:{...p,goals:[...(p.goals||[]),i===0]})}>
            <Text style={styles.buttonText}>{i?"+ Gol visitante":"+ Gol local"}</Text></Pressable>}
          <Text style={{color:"#DBECFF",fontSize:12}}>{playerNames.get(id+"-p0")}</Text>
        </View>)}
      </View>
      {!!state.goals?.length && !state.closed && <Pressable onPress={()=>update(p=>({...p,goals:p.goals.slice(0,-1)}))}><Text style={{color:"white",textAlign:"center",paddingBottom:12}}>Deshacer último gol</Text></Pressable>}
      <Pressable style={[styles.button,{alignItems:"center"}]} onPress={()=>state.closed?setTab("Votaciones"):update(p=>({...p,closed:true}))}>
        <Text style={styles.buttonText}>{state.closed?(state.vote?"Ver mi voto":"Votar al jugador de la fecha"):"Finalizar partido"}</Text>
      </Pressable>
    </View>}
    {tab === "Resultados" && <View style={styles.card}>
      <Text style={styles.title}>Partidos · Fecha {round}</Text>
      <View style={styles.buttons}>{Array.from({ length: 7 }, (_, i) => i + 1).map(n => <Pressable key={n} style={[styles.smallButton, round === n && styles.selected]} onPress={() => setRound(n)}><Text style={[styles.buttonText, round === n && styles.selectedText]}>{n}</Text></Pressable>)}</View>
      {league.matches.filter(m => m.fechaNumero === round).map(m => <View key={m.id} style={styles.line}>
        <Text style={styles.strong}>{names.get(m.localId)} {m.hasResult ? `${m.golesLocal} – ${m.golesVisitante}` : "vs"} {names.get(m.visitanteId)}</Text>
        {m.eventos.length > 0 && <Text style={styles.note}>Goles: {m.eventos.map(e => playerNames.get(e.jugadorId)).join(", ")}</Text>}
      </View>)}
      {league.teams.filter(team => !league.matches.some(m => m.fechaNumero === round && (m.localId === team.id || m.visitanteId === team.id))).map(team => <Text key={team.id} style={styles.note}>Fecha libre: {team.name}</Text>)}
    </View>}
    {tab === "Tabla" && <View style={styles.card}><Text style={styles.title}>Posiciones · División {division}</Text><Text style={styles.note}>Solo se cuentan los partidos finalizados</Text>
      <View style={[styles.line, { flexDirection: "row" }]}><Text style={{ flex: 3, fontWeight: "800", color: APP_COLORS.textoSecundario }}>Equipo</Text><Text style={{ flex: 1, textAlign: "center", fontWeight: "800", color: APP_COLORS.textoSecundario }}>PJ</Text><Text style={{ flex: 1, textAlign: "center", fontWeight: "800", color: APP_COLORS.textoSecundario }}>DG</Text><Text style={{ flex: 1, textAlign: "right", fontWeight: "800", color: APP_COLORS.textoSecundario }}>Pts</Text></View>
      {standings.map((team, i) => <View key={team.id} style={[styles.line, { flexDirection: "row" }]}><Text style={[styles.strong, { flex: 3 }]}>{i + 1}. {team.name}</Text><Text style={{ flex: 1, textAlign: "center", color: APP_COLORS.texto }}>{team.played}</Text><Text style={{ flex: 1, textAlign: "center", color: APP_COLORS.texto }}>{team.gf - team.ga}</Text><Text style={[styles.strong, { flex: 1, textAlign: "right" }]}>{team.points}</Text></View>)}
    </View>}
    {tab === "Equipos" && <View style={styles.card}><Text style={styles.title}>Equipos y planteles</Text>
      <View style={styles.buttons}>{league.teams.map(t => <Pressable key={t.id} style={[styles.button, team.id === t.id && styles.selected]} onPress={() => setTeamId(t.id)}><Text style={[styles.buttonText, team.id === t.id && styles.selectedText]}>{t.name}</Text></Pressable>)}</View>
      <Text style={styles.heading}>{team.name} · 20 jugadores</Text>
      {league.players.filter(p => p.teamId === team.id).map(p => <View key={p.id} style={styles.line}><Text style={styles.strong}>{p.name}</Text><Text style={styles.note}>{goalsByPlayer.get(p.id) || 0} goles · {totals[p.id]?.votos || 0} votos acumulados</Text></View>)}
    </View>}
    {tab === "Votaciones" && <View style={styles.card}>
      <Text style={styles.note}>Apertura · División {division} · Fecha 7</Text>
      <Text style={styles.title}>Jugador de la fecha</Text>
      {!state.closed ? <>
        <Text style={styles.note}>Queda un partido en juego. Al finalizarlo se abre la votación para los cuatro partidos de la fecha.</Text>
        <Pressable style={styles.button} onPress={()=>{setRound(7);setTab("Resultados");}}><Text style={styles.buttonText}>Ver partido en juego</Text></Pressable>
      </> : state.vote ? <>
        <Text style={styles.heading}>Ya votaste por {playerNames.get(state.vote)}</Text>
        <Text style={styles.note}>{names.get(league.players.find(player=>player.id===state.vote)?.teamId)}</Text>
        <VoteRankingTable rows={currentRanking}/>
      </> : <View style={{gap:12,marginTop:14}}>
        <GroupedPicker label="Elegí el equipo" value={voteTeam} groups={options(voteClubs)} onChange={id=>{setVoteTeam(id);setCandidate(null);}}/>
        {voteTeam && <GroupedPicker label="Elegí el jugador" value={candidate} groups={options(roster)} onChange={setCandidate}/>}
        {candidate && <Pressable accessibilityRole="button" style={[styles.button,styles.selected]} onPress={()=>update(p=>p.closed && !p.vote ? {...p,vote:candidate} : p)}>
          <Text style={[styles.buttonText,styles.selectedText]}>Confirmar voto por {playerNames.get(candidate)}</Text>
        </Pressable>}
      </View>}
    </View>}
    {tab === "Rankings de votación" && <><View style={styles.card}><Text style={styles.title}>Ranking acumulado</Text>
      <Text style={styles.heading}>Más veces jugador de la fecha</Text><VoteRankingTable rows={rankings.awards} showAwards />
      <Text style={styles.heading}>Más votos acumulados</Text><VoteRankingTable rows={rankings.votes} />
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAllVotes }} onPress={() => setShowAllVotes(value => !value)} style={{ paddingVertical: 14 }}><Text style={{ color: APP_COLORS.campo, fontWeight: "800" }}>{showAllVotes ? "Mostrar top 5" : "Ver todos los jugadores votados"}</Text></Pressable>
    </View><PollWinners history={history} players={league.players} teams={league.teams} /></>}
    {tab === "Favoritos" && <View style={styles.card}><Text style={styles.title}>Ranking de hinchas ★</Text>
      <Text style={styles.note}>Tocá un club para darle tu estrella de prueba.</Text>
      <View style={[styles.line, { flexDirection: "row" }]}><Text style={{ flex: 3, fontWeight: "800", color: APP_COLORS.textoSecundario }}>Equipo</Text><Text style={{ flex: 1, textAlign: "center", fontWeight: "800", color: APP_COLORS.textoSecundario }}>División</Text><Text style={{ flex: 1, textAlign: "right", fontWeight: "800", color: APP_COLORS.textoSecundario }}>Estrellas</Text></View>
      {favoriteRanking.map((team, index) => <Pressable onPress={()=>setFavorite(favorite===team.id?null:team.id)} key={team.id} style={[styles.line, { flexDirection: "row" }]}><Text style={[styles.strong, { flex: 3 }]}>{index + 1}. {team.name}</Text><Text style={{ flex: 1, textAlign: "center", color: APP_COLORS.texto }}>{team.divisionId}</Text><Text style={[styles.strong, { flex: 1, textAlign: "right" }]}>{team.id===favorite?"★ ":""}{team.count}</Text></Pressable>)}
    </View>}
    {tab === "Goleadores" && <View style={styles.card}><Text style={styles.title}>Tabla de goleadores</Text>{goals.slice(0, 20).map((p, i) => <View key={p.id} style={styles.line}><Text style={styles.strong}>{i + 1}. {p.name} · {names.get(p.teamId)}</Text><Text style={styles.note}>{p.goles} goles</Text></View>)}</View>}
    {tab === "Noticias" && <View style={styles.card}><Text style={styles.title}>Noticias de los equipos</Text>{league.news.map(n => <View key={n.id} style={styles.line}><Text style={styles.strong}>{n.title}</Text><Text style={styles.note}>{n.body}</Text></View>)}</View>}
  </ScrollView>;
}
const styles = StyleSheet.create({
  live:{backgroundColor:"#153D80",borderRadius:18,padding:16,marginTop:14},
  background: { flex: 1, backgroundColor: APP_COLORS.suave }, content: { width: "100%", maxWidth: 820, alignSelf: "center", padding: 16, paddingBottom: 36 },
  notice: { backgroundColor: "#fff2c9", borderRadius: 14, padding: 14 }, noticeTitle: { color: "#654500", fontWeight: "900" }, noticeText: { color: "#654500", marginTop: 4, fontSize: 13 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 12 }, button: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: APP_COLORS.borde }, smallButton: { width: 37, alignItems: "center", paddingVertical: 8, borderRadius: 9, borderWidth: 1, borderColor: APP_COLORS.borde },
  selected: { backgroundColor: APP_COLORS.campo, borderColor: APP_COLORS.campo }, buttonText: { color: APP_COLORS.texto, fontWeight: "700", fontSize: 13 }, selectedText: { color: "#fff" },
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: APP_COLORS.suave, borderRadius: 16, padding: 15, marginTop: 14 }, title: { color: APP_COLORS.texto, fontSize: 19, fontWeight: "800" }, heading: { color: APP_COLORS.campo, fontSize: 15, fontWeight: "800", marginTop: 20 },
  line: { borderTopWidth: 1, borderColor: APP_COLORS.suave, paddingVertical: 11, marginTop: 5 }, strong: { fontSize: 14, fontWeight: "700", color: APP_COLORS.texto }, note: { color: APP_COLORS.textoSecundario, fontSize: 12, marginTop: 5 },
});
