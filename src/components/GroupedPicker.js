import React, {useState} from "react";
import {Modal, Pressable, ScrollView, StyleSheet, Text, View} from "react-native";
import {APP_COLORS as colors} from "../theme/colors";

export default function GroupedPicker({label, value, groups, onChange}) {
  const [open, setOpen] = useState(false);
  const selected = groups.flatMap(group => group.options).find(option => option.value === value);
  const choose = next => {
    setOpen(false);
    onChange(next);
  };
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{expanded:open}}
      onPress={()=>setOpen(true)} style={s.trigger}>
      <View style={s.copy}><Text style={selected ? s.label : s.value}>{label}</Text>{selected && <Text style={s.value}>{selected.label}</Text>}</View>
      <Text style={s.chevron}>⌄</Text>
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)}>
      <View style={s.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar selector" style={StyleSheet.absoluteFill} onPress={()=>setOpen(false)}/>
        <View accessibilityViewIsModal style={s.sheet}>
          <View style={s.titleRow}><Text accessibilityRole="header" style={s.title}>{label}</Text>
            <Pressable accessibilityRole="button" onPress={()=>setOpen(false)} style={s.close}><Text style={s.action}>Cerrar</Text></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.list}>
            {groups.map(group=><View key={group.title || "general"}>
              {!!group.title && <Text style={s.group}>{group.title}</Text>}
              {group.options.map(option=><Pressable key={option.value} accessibilityRole="button"
                accessibilityState={{selected:value===option.value}} onPress={()=>choose(option.value)}
                style={[s.option,value===option.value && s.active]}>
                <Text style={s.optionText}>{option.label}</Text>{option.value===value && <Text style={s.action}>✓</Text>}
              </Pressable>)}
            </View>)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}
const s=StyleSheet.create({
  trigger:{minHeight:48,flexDirection:"row",alignItems:"center",gap:12,paddingHorizontal:15,paddingVertical:10,borderWidth:1,borderColor:colors.borde,borderRadius:14,backgroundColor:"white"},
  copy:{flex:1},label:{fontSize:12,color:colors.textoSecundario},value:{fontSize:16,fontWeight:"800",color:colors.texto,marginTop:2},
  chevron:{fontSize:22,color:colors.campo},overlay:{flex:1,justifyContent:"center",alignItems:"center",padding:18,backgroundColor:"rgba(10,29,62,0.48)"},
  sheet:{width:"100%",maxWidth:450,maxHeight:"85%",backgroundColor:"white",borderRadius:18,padding:14,flexShrink:1},
  titleRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},title:{fontSize:19,color:colors.texto,fontWeight:"800"},
  close:{padding:12},action:{color:colors.campo,fontWeight:"800"},list:{paddingBottom:6},group:{fontSize:13,color:colors.textoSecundario,fontWeight:"700",marginTop:13,marginBottom:4},
  option:{minHeight:44,flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:12,paddingVertical:8,borderRadius:9},
  optionText:{fontWeight:"600",fontSize:15,color:colors.texto},active:{backgroundColor:colors.cielo}
});
