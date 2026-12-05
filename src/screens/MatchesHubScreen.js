import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import MatchesScreen from "./MatchesScreen";
import StandingsScreen from "./StandingsScreen";
import { APP_COLORS } from "../theme/colors";

export default function MatchesHubScreen({ navigation, route }) {
  const [section, setSection] = useState(route?.params?.section === "posiciones" ? "Posiciones" : "Partidos");
  useEffect(() => { if (route?.params?.section) setSection(route.params.section === "posiciones" ? "Posiciones" : "Partidos"); }, [route?.params?.section]);
  return <View style={{ flex: 1, backgroundColor: APP_COLORS.fondo }}><View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
    {["Partidos", "Posiciones"].map(item => <Pressable accessibilityRole="button" accessibilityState={{ selected: section === item }} key={item} onPress={() => { setSection(item); navigation.setParams({ section: item === "Posiciones" ? "posiciones" : "partidos" }); }} style={{ padding: 12, borderRadius: 12, backgroundColor: section === item ? APP_COLORS.campo : "#fff" }}><Text style={{ fontWeight: "800", color: section === item ? "#fff" : APP_COLORS.texto }}>{item}</Text></Pressable>)}
  </View>{section === "Partidos" ? <MatchesScreen navigation={navigation} route={route} /> : <StandingsScreen route={route} />}</View>;
}
