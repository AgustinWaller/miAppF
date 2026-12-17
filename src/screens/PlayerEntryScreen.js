import React, {useEffect, useMemo, useRef, useState} from "react";
import {ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import {File, Paths} from "expo-file-system";
import {auth} from "../services/firebase";
import {listenProfile} from "../services/profile";
import {createPlayers, playerNameKey} from "../services/players";
import {parsePlayerSpreadsheet} from "../utils/playerSpreadsheet";
import {APP_COLORS} from "../theme/colors";

const TEMPLATE = "Nombre,Apellido\r\n";

export default function PlayerEntryScreen({navigation, route}) {
  const {teamId, teamName, division, existingPlayers = []} = route.params;
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [names, setNames] = useState([]);
  const [source, setSource] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  useEffect(() => listenProfile(auth.currentUser?.uid, value => {
    setProfile(value);
    setLoadingProfile(false);
  }), []);
  const existing = useMemo(() => new Set(existingPlayers.map(p => playerNameKey(p.name))), [existingPlayers]);
  const review = useMemo(() => {
    const seen = new Set();
    return names.map((name, index) => {
      const key = playerNameKey(name);
      const duplicate = existing.has(key) || seen.has(key);
      seen.add(key);
      return {name, index, duplicate};
    });
  }, [names, existing]);
  const ready = review.filter(row => !row.duplicate);

  const addName = () => {
    const name = [first.trim(), last.trim()].filter(Boolean).join(" ").replace(/\s+/g, " ");
    if (!name) {setMessage("Escribí el nombre del jugador."); return;}
    if (name.length > 120) {setMessage("El nombre supera los 120 caracteres."); return;}
    if (names.length >= 100) {setMessage("Podés cargar hasta 100 jugadores a la vez."); return;}
    setNames(current => [...current, name]);
    setFirst(""); setLast(""); setMessage(""); setSource("Lista para revisar");
  };

  const pickFile = async () => {
    try {
      setMessage("");
      const result = await DocumentPicker.getDocumentAsync({type: "*/*", copyToCacheDirectory: true, multiple: false});
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.size > 5 * 1024 * 1024) throw new Error("La planilla debe pesar menos de 5 MB.");
      setBusy(true);
      const buffer = Platform.OS === "web" && asset.file ? await asset.file.arrayBuffer() : await new File(asset.uri).arrayBuffer();
      if (buffer.byteLength > 5 * 1024 * 1024) throw new Error("La planilla debe pesar menos de 5 MB.");
      setNames(await parsePlayerSpreadsheet(asset.name, buffer));
      setSource(asset.name);
    } catch (error) {
      setMessage(error.message || "No pudimos leer la planilla.");
    } finally {setBusy(false);}
  };

  const shareTemplate = async () => {
    try {
      if (Platform.OS === "web") {
        const url = URL.createObjectURL(new Blob(["\uFEFF", TEMPLATE], {type:"text/csv;charset=utf-8"}));
        const link = document.createElement("a");
        link.href = url; link.download = "plantel.csv"; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const file = new File(Paths.cache, "plantel.csv");
        if (!file.exists) file.create();
        await file.write("\uFEFF" + TEMPLATE);
        if (!await Sharing.isAvailableAsync()) throw new Error("No se puede compartir la plantilla en este dispositivo.");
        await Sharing.shareAsync(file.uri, {mimeType:"text/csv", dialogTitle:"Guardar plantilla del plantel"});
      }
    } catch (error) {setMessage(error.message || "No pudimos preparar la plantilla.");}
  };

  const save = async () => {
    if (working.current || !ready.length || profile?.role !== "admin") return;
    working.current = true; setBusy(true); setMessage("");
    try {
      await createPlayers({names:ready.map(row => row.name), teamId, divisionId:division});
      navigation.goBack();
    } catch (error) {
      setMessage(error.code === "permission-denied" ? "Firebase no permitió crear jugadores. Revisá los permisos del administrador." : error.message || "No se pudieron guardar los jugadores.");
    } finally {working.current = false; setBusy(false);}
  };

  if (loadingProfile) return <View style={s.center}><ActivityIndicator color={APP_COLORS.campo}/></View>;
  if (profile?.role !== "admin") return <View style={s.center}><Text style={s.hint}>Solo el administrador puede agregar jugadores.</Text></View>;
  return <ScrollView style={s.page} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>Agregar jugadores</Text><Text style={s.hint}>{teamName} · División {division}</Text>
    <View style={s.card}>
      <Text style={s.label}>Agregar uno</Text>
      <TextInput accessibilityLabel="Nombre" placeholder="Nombre" value={first} onChangeText={setFirst} style={s.input} maxLength={120}/>
      <TextInput accessibilityLabel="Apellido" placeholder="Apellido" value={last} onChangeText={setLast} style={s.input} maxLength={120}/>
      <Pressable accessibilityRole="button" onPress={addName} disabled={busy} style={s.outline}><Text style={s.action}>Agregar a la lista</Text></Pressable>
    </View>
    <View style={s.card}>
      <Text style={s.label}>Cargar una planilla</Text>
      <Text style={s.hint}>Elegí un archivo Excel .xlsx o CSV con las columnas Nombre y Apellido.</Text>
      <Pressable accessibilityRole="button" onPress={pickFile} disabled={busy} style={s.outline}><Text style={s.action}>Elegir planilla</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={shareTemplate} disabled={busy} style={s.link}><Text style={s.action}>Descargar plantilla para Excel</Text></Pressable>
    </View>
    {names.length > 0 && <View style={s.card}>
      <Text style={s.label}>Revisá la lista</Text><Text style={s.hint}>{source} · {ready.length} para guardar</Text>
      {review.map(row => <View key={row.index} style={s.row}>
        <View style={{flex:1}}><Text style={s.player}>{row.name}</Text>{row.duplicate && <Text style={s.duplicate}>Ya figura en el plantel o en esta lista. No se agregará.</Text>}</View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${row.name}`} onPress={() => setNames(current => current.filter((_,index) => index !== row.index))}><Text style={s.remove}>Quitar</Text></Pressable>
      </View>)}
    </View>}
    {!!message && <Text accessibilityLiveRegion="polite" style={s.error}>{message}</Text>}
    {names.length > 0 && <Pressable accessibilityRole="button" disabled={busy || !ready.length} onPress={save} style={[s.save, (busy || !ready.length) && {opacity:0.5}]}>
      {busy ? <ActivityIndicator color="#fff"/> : <Text style={s.saveText}>{ready.length === 1 ? "Guardar jugador" : `Guardar ${ready.length} jugadores`}</Text>}
    </Pressable>}
  </ScrollView>;
}
const s=StyleSheet.create({
  page:{flex:1,backgroundColor:APP_COLORS.fondo}, content:{padding:16,paddingBottom:32,width:"100%",maxWidth:680,alignSelf:"center"},
  center:{flex:1,alignItems:"center",justifyContent:"center",backgroundColor:APP_COLORS.fondo},
  title:{fontSize:24,fontWeight:"900",color:APP_COLORS.texto}, hint:{color:APP_COLORS.textoSecundario,fontSize:13,lineHeight:19,marginTop:5},
  card:{backgroundColor:"#fff",borderRadius:16,borderWidth:1,borderColor:APP_COLORS.suave,padding:14,marginTop:14},
  label:{color:APP_COLORS.texto,fontSize:16,fontWeight:"800"}, input:{minHeight:46,borderWidth:1,borderColor:APP_COLORS.borde,borderRadius:10,paddingHorizontal:12,marginTop:10,color:APP_COLORS.texto,fontSize:15},
  outline:{minHeight:44,borderRadius:10,borderWidth:1,borderColor:APP_COLORS.campo,alignItems:"center",justifyContent:"center",marginTop:12},
  action:{color:APP_COLORS.campo,fontWeight:"800",fontSize:14}, link:{minHeight:44,justifyContent:"center",alignItems:"center"},
  row:{minHeight:50,flexDirection:"row",alignItems:"center",gap:12,borderTopWidth:1,borderColor:APP_COLORS.suave,paddingVertical:9,marginTop:5},
  player:{color:APP_COLORS.texto,fontSize:14,fontWeight:"700"}, duplicate:{color:"#8e5a1f",fontSize:12,marginTop:3}, remove:{color:"#985249",fontWeight:"700",padding:8},
  error:{color:"#a13027",fontSize:13,marginTop:12}, save:{backgroundColor:APP_COLORS.campo,borderRadius:12,minHeight:48,alignItems:"center",justifyContent:"center",marginTop:14}, saveText:{color:"#fff",fontWeight:"900",fontSize:15},
});
