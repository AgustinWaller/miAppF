import React,{useMemo,useRef,useState} from "react";
import {Image,Pressable,Text,useWindowDimensions,View} from "react-native";
import {captureRef,releaseCapture} from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import {layoutShareCard} from "../utils/share";

export default function SharePoster({card}){
  const {width}=useWindowDimensions();
  const drawing=useMemo(()=>layoutShareCard(card),[card]);
  const scale=Math.min(width-56,460)/drawing.width;
  const target=useRef(null);
  const [loaded,setLoaded]=useState({});
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const ready=drawing.shapes.every((s,i)=>s.type!=="image" || !s.source || loaded[i]);
  async function share(){
    if(!ready || busy)return;
    let uri;
    try{
      setBusy(true);setError("");
      if(!await Sharing.isAvailableAsync())throw Error();
      uri=await captureRef(target,{format:"png",result:"tmpfile",width:1080,height:Math.round(drawing.height*1.5)});
      await Sharing.shareAsync(uri,{mimeType:"image/png",UTI:"public.png",dialogTitle:card.title});
    }catch{setError("No se pudo compartir la imagen desde este dispositivo.");}
    finally{if(uri)releaseCapture(uri);setBusy(false);}
  }
  return <View style={{gap:10,alignItems:"center"}}>
    <Pressable disabled={!ready || busy} accessibilityRole="button" onPress={share} style={{alignSelf:"stretch",alignItems:"center",padding:12,borderRadius:10,backgroundColor:"#254886"}}>
      <Text style={{fontWeight:"800",color:"white"}}>{!ready?"Preparando imagen…":"Compartir PNG"}</Text>
    </Pressable>
    {!!error && <Text>{error}</Text>}
    <View ref={target} collapsable={false} style={{width:drawing.width*scale,height:drawing.height*scale,backgroundColor:"white"}}>
      {drawing.shapes.map((s,i)=>{
        const box={position:"absolute",left:s.x*scale,top:s.y*scale,width:s.w*scale,height:s.h*scale};
        if(s.type==="rect")return <View key={i} style={[box,{backgroundColor:s.color,borderRadius:s.radius*scale}]}/>;
        if(s.type==="image")return s.source?<Image key={i} source={s.source} resizeMode={s.fit} style={box}
          onLoadEnd={()=>setLoaded(old=>old[i]?old:{...old,[i]:true})}/>:null;
        return <Text key={i} allowFontScaling={false} adjustsFontSizeToFit numberOfLines={1} style={[box,{fontSize:s.size*scale,lineHeight:s.h*scale,color:s.color,fontWeight:s.bold?"700":"400",textAlign:s.align,includeFontPadding:false}]}>{s.line}</Text>;
      })}
    </View>
  </View>;
}
