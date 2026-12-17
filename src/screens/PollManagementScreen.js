import { LEAGUES, isRegular, finished } from "../utils/season";
import CompetitionPicker from "../components/CompetitionPicker";
import React, {useEffect,useState} from "react";
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {listenMatchesByDivision} from "../services/matches";
import {listenPolls,savePollWindow} from "../services/votacion";
import {displayTime,parseTime,phase} from "../utils/pollWindow";
import {APP_COLORS} from "../theme/colors";

export default function PollManagementScreen() {
  const [competition,setCompetition]=useState("apertura");
  const [division,setDivision]=useState("A"), [rounds,setRounds]=useState([]), [polls,setPolls]=useState([]);
  const [round,setRound]=useState(null), [start,setStart]=useState(""), [end,setEnd]=useState("");
  const [message,setMessage]=useState(""), [busy,setBusy]=useState(false);
  useEffect(()=>{
    let alive=true;
    setRound(null);setRounds([]);setPolls([]);setMessage("");
    const stopMatches=listenMatchesByDivision(division,rows=>{
      if (!alive) return;
      const league=rows.filter(m=>isRegular(m) && m.competition===competition);
      const values=[...new Set(league.map(m=>m.fechaNumero))].filter(n=>league.filter(m=>m.fechaNumero===n).every(finished)).sort((a,b)=>b-a);
      setRounds(values);setRound(r=>values.includes(r)?r:values[0]||null);
    },()=>setMessage("No se pudieron cargar las fechas."));
    const stop=listenPolls(division,rows=>alive&&setPolls(rows),()=>setMessage("No se pudieron cargar las votaciones."));
    return ()=>{alive=false;stop();stopMatches();};
  },[division,competition]);
  const existing=polls.find(p=>p.competition===competition && p.divisionId===division && Number(p.fechaNumero)===round);
  useEffect(()=>{setStart(existing?displayTime(existing.abre):"");setEnd(existing?displayTime(existing.cierra):"");},[existing?.id,existing?.revision,round,division,competition]);
  const save=async (close, openNow=false)=>{
    try{
      setBusy(true);setMessage("");
      await savePollWindow({division,competition,round,existing,start:close?null:openNow?new Date():parseTime(start),end:close?null:parseTime(end),close});
      setMessage(close?"Votación cerrada.":"Horario guardado.");
    }catch(e){setMessage(e.code==="permission-denied"?"Firebase rechazó la gestión. Revisá los permisos de administrador.":e.message);}
    finally{setBusy(false);}
  };
  return <ScrollView style={s.page} contentContainerStyle={s.content}>
    <Text style={s.title}>Gestionar votaciones</Text>
    <Text style={s.hint}>Elegí la división y la fecha. Los horarios son de Uruguay.</Text>
    <View style={s.row}>{["A","B"].map(d=><Pressable key={d} style={[s.chip,d===division&&s.active]} onPress={()=>setDivision(d)}><Text style={d===division?s.white:s.text}>División {d}</Text></Pressable>)}</View>
    <CompetitionPicker items={LEAGUES} value={competition} onChange={setCompetition}/>
    <Text style={s.label}>Fechas jugadas</Text>
    <ScrollView horizontal contentContainerStyle={s.row}>{rounds.map(n=><Pressable key={n} style={[s.chip,n===round&&s.active]} onPress={()=>setRound(n)}><Text style={n===round?s.white:s.text}>Fecha {n}</Text></Pressable>)}</ScrollView>
    {!round?<Text style={s.hint}>Todavía no hay fechas con todos sus partidos publicados y finalizados.</Text>:<>
      <Text style={s.label}>Estado · {existing?phase(existing):"sin programar"}</Text>
      <Text style={s.label}>Apertura</Text><TextInput accessibilityLabel="Apertura" placeholder="DD/MM/AAAA HH:MM" value={start} onChangeText={setStart} style={s.input}/>
      <Text style={s.label}>Cierre</Text><TextInput accessibilityLabel="Cierre" placeholder="DD/MM/AAAA HH:MM" value={end} onChangeText={setEnd} style={s.input}/>
      <Pressable disabled={busy} style={s.button} onPress={()=>save(false)}><Text style={s.white}>Guardar horario</Text></Pressable>
      {(!existing || phase(existing)==="programada" || phase(existing)==="sin horario") && <Pressable disabled={busy} style={s.secondary} onPress={()=>save(false,true)}><Text style={s.text}>Abrir ahora</Text></Pressable>}
      {existing&&phase(existing)!=="cerrada"?<Pressable disabled={busy} style={s.secondary} onPress={()=>save(true)}><Text style={s.text}>Cerrar votación ahora</Text></Pressable>:null}
      {busy?<ActivityIndicator color={APP_COLORS.campo}/>:null}
    </>}
    {!!message&&<Text style={s.message}>{message}</Text>}
  </ScrollView>;
}
const s=StyleSheet.create({page:{flex:1,backgroundColor:APP_COLORS.fondo},content:{padding:18,maxWidth:700,width:"100%",alignSelf:"center"},title:{fontSize:24,fontWeight:"900",color:APP_COLORS.texto},hint:{color:APP_COLORS.textoSecundario,marginVertical:10,lineHeight:20},row:{flexDirection:"row",gap:8,marginVertical:8},chip:{padding:12,borderRadius:12,backgroundColor:"#fff",borderWidth:1,borderColor:APP_COLORS.borde},active:{backgroundColor:APP_COLORS.campo},text:{color:APP_COLORS.texto,fontWeight:"700"},white:{color:"#fff",fontWeight:"800"},label:{fontSize:14,fontWeight:"800",color:APP_COLORS.texto,marginTop:16,marginBottom:7},input:{backgroundColor:"#fff",borderWidth:1,borderColor:APP_COLORS.borde,borderRadius:12,padding:12,fontSize:16},button:{backgroundColor:APP_COLORS.campo,alignItems:"center",padding:15,borderRadius:12,marginTop:18},secondary:{alignItems:"center",padding:15},message:{color:APP_COLORS.texto,marginTop:12}});
