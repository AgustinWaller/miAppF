import React,{createContext,useContext,useState} from "react";
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from "react-native";
import SharePoster from "./SharePoster";
const ShareContext=createContext(null);
export const useShareCard=()=>useContext(ShareContext);

export default function ShareCards({children}) {
  const [card,setCard]=useState(null);
  return <ShareContext.Provider value={setCard}>{children}
    {card && <Modal transparent animationType="fade" onRequestClose={()=>setCard(null)}>
      <View style={s.overlay}><View style={s.panel} accessibilityViewIsModal>
        <View style={s.header}><Text style={s.title}>Compartir imagen</Text>
          <Pressable accessibilityRole="button" onPress={()=>setCard(null)} style={s.close}><Text style={s.link}>Cerrar</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={s.scroll}><SharePoster card={card}/></ScrollView>
      </View></View>
    </Modal>}
  </ShareContext.Provider>;
}
const s=StyleSheet.create({
  overlay:{flex:1,alignItems:"center",justifyContent:"center",backgroundColor:"rgba(12,32,64,0.55)",padding:12},
  panel:{width:"100%",maxWidth:520,maxHeight:"92%",backgroundColor:"white",borderRadius:18,padding:14,flexShrink:1},
  header:{flexDirection:"row",alignItems:"center",justifyContent:"space-between"},title:{fontWeight:"800",fontSize:19,color:"#183968"},
  close:{padding:12},link:{color:"#254886",fontWeight:"700"},scroll:{gap:10,paddingBottom:8}
});
