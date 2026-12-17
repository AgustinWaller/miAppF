import React, {useEffect,useState} from "react";
import {ActivityIndicator,Alert,Image,Platform,Pressable,ScrollView,StyleSheet,Text,View} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {auth} from "../services/firebase";
import {listenProfile} from "../services/profile";
import {uploadPlayerPhoto} from "../services/players";
import {safeImage,FALLBACK_PLAYER} from "../utils/images";
import {APP_COLORS} from "../theme/colors";

export default function PlayerDetailScreen({route}) {
  const {player,goals=0,teamName=""}=route.params;
  const [photo,setPhoto]=useState(player.photoUrl || "");
  const [profile,setProfile]=useState(null);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>listenProfile(auth.currentUser?.uid,setProfile),[]);
  const pick=async()=>{
    if(saving)return;
    try {
      if (Platform.OS !== "web") {
        const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();
        if(permission.status!=="granted"){setMessage("Habilitá el acceso a fotos para elegir una imagen.");return;}
      }
      const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsEditing:true,aspect:[1,1],quality:0.8});
      if(result.canceled || !result.assets?.length)return;
      setSaving(true);setMessage("");
      const image=result.assets[0];
      const url=await uploadPlayerPhoto(player.id,image.uri,image.mimeType);
      setPhoto(url);
      setMessage("Foto actualizada.");
    } catch(error){
      const code=error?.code;
      const text=code==="storage/unauthorized" || code==="permission-denied" ? "Firebase no permite guardar esta foto. Revisá los permisos del administrador." : error?.message || "No se pudo guardar la foto.";
      setMessage(text);
      if(Platform.OS!=="web")Alert.alert("No se pudo guardar",text);
    } finally {setSaving(false);}
  };
  return <ScrollView style={s.page} contentContainerStyle={s.content}>
    <View style={s.card}><Image source={safeImage(photo,FALLBACK_PLAYER)} style={s.photo}/>
      <Text style={s.name}>{player.name || player.nombre || "Jugador"}</Text>
      {!!teamName && <Text style={s.team}>{teamName}</Text>}
      <View style={s.stat}><Text style={s.count}>{goals}</Text><Text style={s.statLabel}>{goals===1?"gol":"goles"}</Text></View>
      {profile?.role==="admin" && <Pressable accessibilityRole="button" disabled={saving} onPress={pick} style={s.button}>{saving?<ActivityIndicator color="#fff"/>:<Text style={s.buttonText}>{photo?"Cambiar foto":"Agregar foto"}</Text>}</Pressable>}
      {!!message && <Text accessibilityLiveRegion="polite" style={s.message}>{message}</Text>}
    </View>
  </ScrollView>;
}
const s=StyleSheet.create({page:{flex:1,backgroundColor:APP_COLORS.fondo},content:{padding:20,maxWidth:600,width:"100%",alignSelf:"center"},card:{alignItems:"center",padding:24,backgroundColor:"#fff",borderRadius:22,borderWidth:1,borderColor:APP_COLORS.suave},photo:{width:140,height:140,borderRadius:70,backgroundColor:APP_COLORS.suave},name:{fontSize:24,fontWeight:"900",color:APP_COLORS.texto,marginTop:16,textAlign:"center"},team:{fontSize:15,color:APP_COLORS.textoSecundario,marginTop:5},stat:{alignItems:"center",marginTop:20},count:{fontSize:32,fontWeight:"900",color:APP_COLORS.campo},statLabel:{fontSize:14,color:APP_COLORS.textoSecundario},button:{marginTop:22,paddingHorizontal:20,minHeight:46,justifyContent:"center",borderRadius:12,backgroundColor:APP_COLORS.campo},buttonText:{color:"#fff",fontWeight:"800",fontSize:14},message:{marginTop:14,color:APP_COLORS.texto,textAlign:"center"}});
