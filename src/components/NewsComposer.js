import React, {useEffect, useRef, useState} from "react";
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from "react-native";
import GroupedPicker from "./GroupedPicker";
import {getTeamsByDivision} from "../services/teams";
import {publishTeamNews} from "../services/news";
import {APP_COLORS as colors} from "../theme/colors";

export default function NewsComposer({initialTeam, onCancel, onPublished}) {
  const [teams,setTeams] = useState(null);
  const [attempt,setAttempt] = useState(0);
  const [loadError,setLoadError] = useState(false);
  const [selected,setSelected] = useState(initialTeam);
  const [title,setTitle] = useState("");
  const [body,setBody] = useState("");
  const [image,setImage] = useState("");
  const [error,setError] = useState("");
  const [saving,setSaving] = useState(false);
  const pending = useRef(false);

  useEffect(()=>{
    let active = true;
    setLoadError(false);
    getTeamsByDivision("AB").then(rows=>{if(active) setTeams(rows);})
      .catch(()=>{if(active) setLoadError(true);});
    return ()=>{active=false;};
  },[attempt]);

  const team = teams?.find(item=>item.id===selected);
  const groups = ["A","B"].map(division=>({
    title:"División "+division,
    options:(teams || []).filter(item=>item.divisionId===division).map(item=>({value:item.id,label:item.name})),
  }));
  const publish = async () => {
    if (pending.current) return;
    if (!team || !title.trim() || !body.trim()) return setError("Elegí un club y completá el título y el texto.");
    if (image.trim()) {
      try {
        const url=new URL(image.trim());
        if (url.protocol!=="https:" || !url.hostname || url.username || url.password) throw Error();
      } catch { return setError("Ingresá un enlace de imagen que empiece con https://."); }
    }
    pending.current=true;
    setSaving(true);
    setError("");
    try {
      await publishTeamNews(team,title,body,image);
    } catch (err) {
      setError(err.code==="permission-denied" ? "Solo un administrador con correo verificado puede publicar." : "No se pudo publicar. Revisá tu conexión y volvé a intentar.");
      pending.current=false;
      setSaving(false);
      return;
    }
    onPublished(team);
  };

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
    <Text accessibilityRole="header" style={s.title}>Nueva noticia</Text>
    {loadError ? <Pressable onPress={()=>setAttempt(value=>value+1)}><Text style={s.error}>No se pudieron cargar los clubes. Reintentar</Text></Pressable>
      : !teams ? <ActivityIndicator/> : <GroupedPicker label="Equipo" groups={groups} value={selected} onChange={setSelected}/>}
    <Text style={s.label}>Título</Text>
    <TextInput accessibilityLabel="Título de la noticia" style={s.field} maxLength={140} value={title} onChangeText={setTitle}/>
    <Text style={s.label}>Texto de la noticia</Text>
    <TextInput accessibilityLabel="Texto de la noticia" multiline style={[s.field,s.body]} maxLength={8000} value={body} onChangeText={setBody}/>
    <Text style={s.label}>Enlace a una imagen (opcional)</Text>
    <TextInput accessibilityLabel="Enlace a una imagen" autoCapitalize="none" keyboardType="url" style={s.field} maxLength={2048} value={image} onChangeText={setImage}/>
    {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
    <View style={s.actions}>
      <Pressable accessibilityRole="button" disabled={saving} onPress={onCancel} style={s.cancel}><Text style={s.label}>Cancelar</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={saving || !teams} onPress={publish} style={s.publish}><Text style={s.white}>{saving?"Publicando…":"Publicar"}</Text></Pressable>
    </View>
  </ScrollView>;
}
const s=StyleSheet.create({
  content:{width:"100%",maxWidth:680,alignSelf:"center",padding:18,gap:10},title:{fontSize:24,color:colors.texto,fontWeight:"800",marginBottom:4},
  field:{padding:12,borderWidth:1,borderColor:colors.borde,borderRadius:10,color:colors.texto,backgroundColor:"white",fontSize:16},
  body:{minHeight:140,textAlignVertical:"top"},label:{fontWeight:"700",color:colors.texto},error:{color:"#9C293A"},
  actions:{flexDirection:"row",alignItems:"center",justifyContent:"flex-end",gap:10,marginTop:8},cancel:{padding:12},
  publish:{backgroundColor:colors.campo,paddingVertical:12,paddingHorizontal:20,borderRadius:10},white:{fontWeight:"800",color:"white"}
});
