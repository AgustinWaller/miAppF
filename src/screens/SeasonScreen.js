import React, {useEffect, useState} from "react";
import {ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {auth} from "../services/firebase";
import {listenProfile} from "../services/profile";
import {saveSeason, useSeason} from "../services/season";
import {CUPS, LEAGUES, NAMES, ORDER, SERIES, YEAR, isRegular, matchLabel, matchSchedule, resolution, validGroups, validCrosses, winner} from "../utils/season";
import {safeImage, FALLBACK_TEAM} from "../utils/images";
import ScheduleEditor from "../components/ScheduleEditor";
import CompetitionPicker from "../components/CompetitionPicker";
import {APP_COLORS as C} from "../theme/colors";

const descriptions = {
  supercopa:"Campeón de la Copa Colonia y campeón de la A de la temporada anterior.",
  copa:"Cuatro series de cuatro equipos de la A y la B. Pasan dos por serie. Cada primero enfrenta al segundo de otra serie.",
  apertura:"Semifinales 1.º vs. 4.º y 2.º vs. 3.º. En caso de empate pasa el mejor ubicado. Final en cancha neutral, con alargue y penales si hace falta.",
  clausura:"Se reinician las fechas y los puntos. Se repite el formato del Apertura. La Anual suma las dos fases regulares.",
  finales:"Apertura vs. Clausura. Si el ganador también ganó la Anual, es campeón. De lo contrario enfrenta al ganador de la Anual. Ante un rival con dos títulos hay que ganar dos finales.",
  recopa:"Campeón de la A contra campeón de la B de esta temporada.",
};
function Button({children,onPress,disabled,primary=false}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[s.button,primary && s.primary,disabled && {opacity:0.45}]}>
    <Text style={[s.buttonLabel,primary && {color:"white"}]}>{children}</Text>
  </Pressable>;
}
function CupSetup({season,admin,save,busy}) {
  const {config,teams,matches} = season;
  const [groups,setGroups] = useState(null);
  const [crosses,setCrosses] = useState(null);
  const [group,setGroup] = useState("A");
  const drawn = validGroups(config.groups,teams);
  const assigned = validCrosses(config.crosses);
  const used = new Set(Object.values(groups || {}).flat());
  const cup = matches.filter(m=>m.competition==="copa");
  return <View style={s.stack}>
    {!drawn && !groups && <Text style={s.note}>Series pendientes del sorteo oficial.</Text>}
    {admin && !groups && !cup.length && <Button onPress={()=>setGroups(config.groups)}>{drawn ? "Editar series" : "Armar series"}</Button>}
    {groups && <View style={s.panel}>
      <Text style={s.title}>Sorteo de la Copa</Text>
      <Text style={s.note}>Elegí una serie y tocá sus cuatro equipos. Volvé a tocar un equipo para quitarlo.</Text>
      <View style={s.wrap}>{SERIES.map(g=><Button key={g} primary={g===group} onPress={()=>setGroup(g)}>{g+" · "+(groups[g]?.length || 0)+"/4"}</Button>)}</View>
      <View style={s.wrap}>{teams.map(t=>{
        const own = (groups[group] || []).includes(t.id);
        return <Button key={t.id} primary={own} disabled={!own && (used.has(t.id) || groups[group]?.length===4)}
          onPress={()=>setGroups({...groups,[group]:own?groups[group].filter(id=>id!==t.id):[...(groups[group]||[]),t.id]})}>{t.name}</Button>;
      })}</View>
      <Button primary disabled={busy || !validGroups(groups,teams)} onPress={()=>save({groups},()=>setGroups(null))}>Confirmar las cuatro series</Button>
      <Button onPress={()=>setGroups(null)}>Cancelar</Button>
    </View>}
    {drawn && !crosses && <Text style={s.note}>{assigned ? SERIES.map((g,i)=>`Cuartos ${i+1} · 1.º ${g} vs. 2.º ${config.crosses[g]}`).join("\n") : "Cruces entre series pendientes."}</Text>}
    {drawn && admin && !crosses && !cup.some(m=>m.stage==="quarter") && <Button onPress={()=>setCrosses(config.crosses)}>Definir cruces entre series</Button>}
    {crosses && <View style={s.panel}>
      <Text style={s.title}>Cuartos de final</Text>
      <Text style={s.note}>Elegí la serie del segundo para cada primero. En semifinales se cruzan los ganadores de cuartos 1 y 2, y de 3 y 4.</Text>
      {SERIES.map(g=><View key={g} style={s.wrap}><Text style={s.strong}>1.º {g} vs.</Text>
        {SERIES.filter(x=>x!==g).map(x=><Button key={x} primary={crosses[g]===x} onPress={()=>setCrosses({...crosses,[g]:x})}>{"2.º "+x}</Button>)}</View>)}
      <Button primary disabled={busy || !validCrosses(crosses)} onPress={()=>save({crosses},()=>setCrosses(null))}>Guardar cruces</Button>
      <Button onPress={()=>setCrosses(null)}>Cancelar</Button>
    </View>}
  </View>;
}
function Table({table,title,admin,save,config,busy,limit}) {
  const [order,setOrder] = useState(null);
  useEffect(()=>setOrder(null),[table.signature]);
  const rows = order || table.rows;
  return <View style={s.panel}>
    <Text style={s.title}>{title}</Text>
    <View style={s.row}><Text style={[s.note,s.grow]}>Equipo</Text>{["PJ","DG","Pts"].map(f=><Text style={s.stat} key={f}>{f}</Text>)}</View>
    {rows.map((t,i)=><View style={s.row} key={t.teamId}>
      <Text style={[s.team,s.grow,i<limit && table.confirmed && {color:C.campo,fontWeight:"900"}]}>{i+1}. {t.name}</Text>
      {order && i>0 && rows[i-1].pts===t.pts && <Pressable style={s.up} accessibilityLabel={"Subir a "+t.name} accessibilityRole="button"
        onPress={()=>{ const copy=rows.slice(); [copy[i],copy[i-1]]=[copy[i-1],copy[i]]; setOrder(copy); }}><Ionicons name="arrow-up" size={18} color={C.campo}/></Pressable>}
      {[t.pj,t.dg,t.pts].map((n,k)=><Text key={k} style={s.stat}>{n}</Text>)}
    </View>)}
    {table.ready && !table.confirmed && <Text style={s.note}>{table.tied ? "Orden provisorio. Falta confirmar los puestos empatados." : "Falta completar o cerrar la fase regular."}</Text>}
    {admin && table.ready && !table.confirmed && !order && <Button onPress={()=>setOrder(rows)}>Revisar clasificación</Button>}
    {order && <>
      <Text style={s.note}>Solo confirmá al terminar la fase. Usá las flechas para ordenar a los equipos igualados en puntos según el fallo oficial.</Text>
      <Button primary disabled={busy} onPress={()=>save({seeds:{...config.seeds,[table.key]:{signature:table.signature,order:rows.map(t=>t.teamId)}}},()=>setOrder(null))}>Confirmar clasificación final</Button>
      <Button onPress={()=>setOrder(null)}>Cancelar</Button>
    </>}
  </View>;
}

export default function SeasonScreen({navigation,route}) {
  const season = useSeason();
  const {config,teams,matches,plan,error} = season;
  const [account,setAccount] = useState(null);
  const [open,setOpen] = useState(route?.params?.competition || null);
  const [division,setDivision] = useState(route?.params?.division==="B"?"B":"A");
  const [schedule,setSchedule] = useState(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  useEffect(()=>auth.currentUser && listenProfile(auth.currentUser.uid,p=>setAccount(p)),[]);
  if (error) return <Text style={s.note}>{error}</Text>;
  if (!plan) return <ActivityIndicator color={C.campo} style={{marginTop:40}}/>;
  const admin = account?.role==="admin", editor = admin || account?.role==="corresponsal";
  const team = id=>teams.find(t=>t.id===id);
  const name = id=>team(id)?.name || "A definir";
  const selected = open ?? plan.current;
  const save = async (changes,done) => {
    setBusy(true); setMessage("");
    try { await saveSeason(season,changes); done(); setMessage("Configuración guardada."); }
    catch(e) {setMessage(e.message);}
    finally {setBusy(false);}
  };
  const tools = (competition,divisionId)=>navigation.navigate("ResultsEntry",{competition,division:divisionId});
  const game = (slot) => {
    const m = slot.match;
    const data = m || slot;
    const canScore = admin || (editor && [data.localId,data.visitanteId].includes(account?.assignedTeamId) && (!m?.hasResult || m.enJuego));
    const win = winner(m);
    return <View style={s.panel} key={slot.slot}>
      <Text style={s.kicker}>{slot.label}</Text>
      {[data.localId,data.visitanteId].map((id,i)=><View key={id} style={s.row}>
        <Image style={s.logo} source={safeImage(team(id)?.logoUrl,FALLBACK_TEAM)} resizeMode="contain"/>
        <Text style={[s.strong,s.grow]}>{name(id)}</Text>
        <Text style={s.title}>{m?.hasResult ? (i ? m.golesVisitante : m.golesLocal) : "–"}</Text>
      </View>)}
      <Text style={s.note}>{m ? matchSchedule(m) : "Día, hora y cancha a confirmar"}</Text>
      {slot.advantage && !win && <Text style={s.note}>Ventaja deportiva para {name(slot.advantage)}</Text>}
      {m?.enJuego && <Text style={s.kicker}>En juego</Text>}
      {win && <Text style={s.strong}>{name(win)} {m.advantage && m.golesLocal===m.golesVisitante ? "clasifica" : "gana"}{resolution(m) ? " · "+resolution(m) : ""}</Text>}
      {admin && !m && <Button primary disabled={!!plan.conflicts.length} onPress={()=>setSchedule({proposed:slot})}>Programar cruce</Button>}
      {admin && m && !m.hasResult && <Button onPress={()=>setSchedule({match:m})}>Cambiar programación</Button>}
      {canScore && m && <Button onPress={()=>tools(slot.competition,slot.divisionId)}>Partidos y goles</Button>}
      {m && !canScore && <Button onPress={()=>navigation.navigate("Main",{screen:"Matches",params:{section:"partidos",division:m.divisionId,competition:m.competition}})}>Ver partidos</Button>}
    </View>;
  };
  const details = c => {
    const cup = CUPS.includes(c);
    const d = cup ? "AB" : division;
    const list = plan.slots.filter(x=>x.competition===c && x.divisionId===d && !x.conflict && (admin || x.match || x.stage!=="group"));
    const champ = cup ? plan.champions[c] : plan.divisions[d][c];
    const table = (key,title,limit) => plan.tables[key] && <Table key={key} table={plan.tables[key]} {...{title,admin,save,config,busy,limit}}/>;
    const regular = matches.filter(m=>isRegular(m) && m.competition===c && m.divisionId===d);
    return <View style={s.stack}>
      <Text style={s.note}>{descriptions[c]}</Text>
      {!!message && <Text accessibilityLiveRegion="polite" style={s.strong}>{message}</Text>}
      {!cup && <CompetitionPicker items={["A","B"]} value={d} onChange={setDivision}/>}
      {!!champ && <Text style={s.champion}>Campeón · {name(champ)}</Text>}
      {c==="copa" && <CupSetup {...{season,admin,save,busy}}/>}
      {c==="copa" && SERIES.map(g=>table("copa"+g,"Serie "+g,2))}
      {LEAGUES.includes(c) && <>
        {editor && <Button primary onPress={()=>tools(c,d)}>{admin ? "Programar fechas y cargar resultados" : "Partidos asignados"}</Button>}
        {!!regular.length && <Button onPress={()=>navigation.navigate("Main",{screen:"Matches",params:{section:"partidos",division:d,competition:c}})}>Ver partidos de la fase regular</Button>}
        {table(c+d,"Fase regular",4)}
      </>}
      {c==="finales" && <>
        <Text style={s.strong}>Apertura · {name(plan.divisions[d].apertura)}{"\n"}Clausura · {name(plan.divisions[d].clausura)}{"\n"}Anual · {name(plan.divisions[d].anual)}</Text>
        {table("anual"+d,"Tabla Anual",1)}
      </>}
      {c==="recopa" && !list.length && <Text style={s.strong}>A · {name(plan.divisions.A.finales)}{"\n"}B · {name(plan.divisions.B.finales)}</Text>}
      {list.map(game)}

    </View>;
  };
  return <ScrollView style={{flex:1,backgroundColor:C.fondo}} contentContainerStyle={s.content}>
    <Text style={s.heading}>Temporada {YEAR}</Text>
    <Text style={s.note}>Liga de Fútbol de Colonia · Horarios de Uruguay</Text>
    {plan.conflicts.map(m=><View style={s.panel} key={m.id}><Text style={s.warning}>Revisar {matchLabel(m)}. Una corrección cambió los clasificados.</Text>
      {admin && <Button onPress={()=>tools(m.competition,m.divisionId)}>Revisar partido publicado</Button>}</View>)}
    {ORDER.map((c,i)=><View key={c} style={[s.card,c===selected && s.open]}>
      <Pressable style={s.header} accessibilityRole="button" accessibilityState={{expanded:c===selected}} onPress={()=>{setOpen(c===selected?"":c);setMessage("");}}>
        <Text style={s.number}>{i+1}</Text>
        <View style={s.grow}><Text style={s.title}>{NAMES[c]}</Text><Text style={s.note}>{plan.status[c]}{c===plan.current && ["Pendiente","Programada"].includes(plan.status[c]) ? " · Próxima" : ""}</Text></View>
        <Ionicons name={c===selected?"chevron-up":"chevron-down"} color={C.campo} size={20}/>
      </Pressable>
      {c===selected && details(c)}
    </View>)}
    <Text style={s.note}>Campeones {YEAR-1} · A — {name(config.previous.A)} · B — {name(config.previous.B)} · Copa Colonia — {name(config.previous.copa)}</Text>
    {schedule && <ScheduleEditor {...schedule} season={season} teams={teams} matches={matches}
      division={(schedule.match || schedule.proposed).divisionId} competition={(schedule.match || schedule.proposed).competition}
      initialRound={(schedule.match || schedule.proposed).fechaNumero} onClose={()=>setSchedule(null)}
      onSaved={(_,msg)=>{setMessage(msg);setSchedule(null);}}/>}
  </ScrollView>;
}
const s=StyleSheet.create({
  content:{padding:16,gap:12,width:"100%",maxWidth:760,alignSelf:"center",paddingBottom:48},
  heading:{fontSize:26,fontWeight:"900",color:C.texto}, card:{backgroundColor:"white",borderRadius:17,borderWidth:1,borderColor:C.borde,padding:14},
  open:{borderColor:C.acento}, header:{flexDirection:"row",alignItems:"center",gap:12,minHeight:48},
  number:{fontWeight:"900",color:C.campo,fontSize:16,backgroundColor:C.suave,padding:10,borderRadius:12,minWidth:38,textAlign:"center"},
  row:{flexDirection:"row",alignItems:"center",gap:7},wrap:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:6},
  grow:{flex:1},stack:{gap:10,marginTop:10},panel:{backgroundColor:C.fondo,borderRadius:12,gap:10,padding:12},
  title:{fontWeight:"900",color:C.texto,fontSize:17},strong:{fontWeight:"700",color:C.texto,fontSize:15,lineHeight:22},
  kicker:{fontSize:13,color:C.acento,fontWeight:"800"},note:{color:C.textoSecundario,lineHeight:19,fontSize:13},
  team:{fontSize:13,color:C.texto},stat:{width:28,textAlign:"right",color:C.texto,fontSize:13,fontWeight:"700"},
  up:{padding:7},logo:{width:28,height:28},button:{paddingHorizontal:12,paddingVertical:12,borderRadius:11,backgroundColor:C.cielo,alignItems:"center"},
  primary:{backgroundColor:C.campo},buttonLabel:{fontSize:14,fontWeight:"800",color:C.campo,textAlign:"center"},
  champion:{backgroundColor:C.azulOscuro,color:"white",fontWeight:"900",fontSize:16,padding:14,borderRadius:12},
  warning:{color:C.rojoEscudo,fontWeight:"700"},
});
