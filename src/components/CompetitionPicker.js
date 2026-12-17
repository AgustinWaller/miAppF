import React from "react";
import { Pressable, Text, View } from "react-native";
import { NAMES } from "../utils/season";
import { APP_COLORS as C } from "../theme/colors";

export default function CompetitionPicker({ items, value, onChange }) {
  return <View style={{flexDirection:"row", flexWrap:"wrap", gap:6, paddingHorizontal:14, paddingVertical:8}}>
    {items.map(id => <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:value===id}}
      onPress={()=>onChange(id)} style={{borderRadius:10,paddingVertical:10,paddingHorizontal:11,backgroundColor:value===id?C.campo:C.suave}}>
      <Text style={{fontWeight:"700",fontSize:13,color:value===id?"white":C.texto}}>{({all:"Todos",anual:"Anual",supercopa:"Supercopa",recopa:"Recopa"})[id] || NAMES[id] || id}</Text>
    </Pressable>)}
  </View>;
}
