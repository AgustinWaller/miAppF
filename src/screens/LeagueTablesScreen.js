import React, {useState} from "react";
import {Pressable,Text,View} from "react-native";
import StandingsScreen from "./StandingsScreen";
import ScorersScreen from "./ScorersScreen";
import {APP_COLORS} from "../theme/colors";

export default function LeagueTablesScreen({route}) {
  const [tab,setTab]=useState("Posiciones");
  return <View style={{flex:1,backgroundColor:APP_COLORS.fondo}}>
    <View style={{flexDirection:"row",gap:8,paddingHorizontal:16,paddingTop:12}}>
      {["Posiciones","Goleadores"].map(label=><Pressable key={label} onPress={()=>setTab(label)} style={{padding:12,borderRadius:12,backgroundColor:tab===label?APP_COLORS.campo:"#fff"}}><Text style={{fontWeight:"800",color:tab===label?"#fff":APP_COLORS.texto}}>{label}</Text></Pressable>)}
    </View>
    {tab==="Posiciones"?<StandingsScreen/>:<ScorersScreen route={route}/>}
  </View>;
}
