import "react-native-gesture-handler";
import React, { useEffect, useState } from "react";
import { Platform, Text } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { collection, onSnapshot } from "firebase/firestore";

import NewsScreen from "./src/screens/NewsScreen";
import HomeScreen from "./src/screens/HomeScreen";
import TeamsScreen from "./src/screens/TeamsScreen";
import BestPlayerScreen from "./src/screens/BestPlayerScreen";
import ExtrasScreen from "./src/screens/ExtrasScreen";
import ScorersScreen from "./src/screens/ScorersScreen";
import ProfileScreen from "./src/screens/ProfileScreen";
import MoreScreen from "./src/screens/MoreScreen";
import ResultsEntryScreen from "./src/screens/ResultsEntryScreen";
import PollManagementScreen from "./src/screens/PollManagementScreen";
import CorrespondentsScreen from "./src/screens/CorrespondentsScreen";
import TeamDetailScreen from "./src/screens/TeamDetailScreen";
import PlayerDetailScreen from "./src/screens/PlayerDetailScreen";
import PlayerEntryScreen from "./src/screens/PlayerEntryScreen";
import ScoreScreen from "./src/screens/ScoreScreen";
import DemoLeagueScreen from "./src/screens/DemoLeagueScreen";
import LoginScreen, { VerifyScreen } from "./src/screens/LoginScreen";
import LogoutScreen from "./src/screens/LogoutScreen";
import NewsDetailScreen from "./src/screens/NewsDetailScreen";
import SeasonScreen from "./src/screens/SeasonScreen";
import MatchesHubScreen from "./src/screens/MatchesHubScreen";
import RankingsScreen from "./src/screens/RankingsScreen";
import FansRankingScreen from "./src/screens/FansRankingScreen";
import FavoriteTeamScreen from "./src/screens/FavoriteTeamScreen";

import { APP_COLORS } from "./src/theme/colors";
import ShareCards from "./src/components/ShareCards";
import RootErrorBoundary from "./src/components/RootErrorBoundary";
import { addFavoriteTeam, loadFavoriteTeams, subscribeFavorites } from "./src/utils/favoritesStorage";
import { getFavoriteTeam } from "./src/services/teamFavorites";

import { db, auth } from "./src/services/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { listenPolls } from "./src/services/votacion";
import { instant, phase } from "./src/utils/pollWindow";
import { ensureNotificationSetup } from "./src/utils/notifications";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

const Tabs = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: APP_COLORS.fondo,
    primary: APP_COLORS.campo,
    card: APP_COLORS.suave,
    text: APP_COLORS.texto,
    border: APP_COLORS.campo,
  },
};

function MainTabs() {
  return (
    <Tabs.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerStyle: { backgroundColor: APP_COLORS.campo },
        headerTintColor: APP_COLORS.blanco,
        headerTitleAlign: "center",
        tabBarActiveTintColor: APP_COLORS.campo,
        tabBarInactiveTintColor: APP_COLORS.textoSecundario,
        tabBarStyle: { height: 64, paddingTop: 6, paddingBottom: 7, backgroundColor: "#fff", borderTopColor: APP_COLORS.suave },
        tabBarLabelStyle: { fontSize: 10, fontWeight: "700" },
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: APP_COLORS.fondo },
      }}
    >
      <Tabs.Screen name="Home" component={HomeScreen} options={{ title: "Inicio", tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" color={color} size={size} /> }} />
      <Tabs.Screen name="Matches" component={MatchesHubScreen} options={{ title: "Partidos", tabBarIcon: ({ color, size }) => <Ionicons name="football-outline" color={color} size={size} /> }} />
      <Tabs.Screen name="Teams" component={TeamsScreen} options={{ title: "Equipos", tabBarIcon: ({ color, size }) => <Ionicons name="shield-outline" color={color} size={size} /> }} />
      <Tabs.Screen name="Rankings" component={RankingsScreen} options={{ title: "Rankings", tabBarIcon: ({ color, size }) => <Ionicons name="podium-outline" color={color} size={size} /> }} />
      <Tabs.Screen name="More" component={MoreScreen} options={{ title: "Más", tabBarIcon: ({ color, size }) => <Ionicons name="menu-outline" color={color} size={size} /> }} />
    </Tabs.Navigator>
  );
}

export default function App() {
  const [iconsLoaded, iconsError] = useFonts(Ionicons.font);
  const [user, setUser] = useState(null);
  const [verified,setVerified] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);

  // === Listener de autenticación ===
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (usr) => {
      setUser(usr);
      setVerified(!!usr?.emailVerified);
      setLoadingAuth(false);
    });

    return unsubscribe;
  }, []);

  // === Notificaciones + favoritos ===
  useEffect(() => {
    if (Platform.OS === "android") {
      Notifications.setNotificationChannelAsync("vote-reminders", {
        name: "Recordatorios",
        importance: Notifications.AndroidImportance.DEFAULT,
        sound: "default",
      }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!user || Platform.OS === "web") return;
    let active = true;
    const known = new Map();
    const stops = ["A", "B"].map(division => listenPolls(division, async polls => {
      try {
        const permission = await ensureNotificationSetup();
        if (!active || !permission) return;
        for (const poll of polls) {
          const id = `poll-close-${poll.id}`;
          const end = instant(poll.cierra);
          const state = phase(poll);
          const previous = known.get(poll.id);
          if (state === "abierta" || state === "programada") {
            if (Number.isFinite(end) && end > Date.now() && previous?.end !== end) {
              await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
              await Notifications.scheduleNotificationAsync({
                identifier: id,
                content: { title: "Terminó la votación", body: `División ${division}. Entrá para ver los resultados.`, sound: "default" },
                trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(end) },
              });
            }
          } else if (state === "cerrada" && previous && previous.state !== "cerrada" && end > Date.now()) {
            await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
            await Notifications.scheduleNotificationAsync({ identifier: id, content: { title: "Terminó la votación", body: `División ${division}. Entrá para ver los resultados.`, sound: "default" }, trigger: null });
          }
          known.set(poll.id, { state, end });
        }
      } catch (error) {
        console.warn("No se pudo programar el aviso de votación", error);
      }
    }, error => console.warn("No se pudieron consultar las votaciones", error)));
    return () => { active = false; stops.forEach(stop => stop()); };
  }, [user]);

  useEffect(() => {
    let unsubscribeMatches = null;
    let unsubscribeFavorites = null;
    let active = true;
    const lastSignature = new Map();
    const userId = user?.uid || null;

    const attachMatchListener = (favoriteList) => {
      if (unsubscribeMatches) {
        unsubscribeMatches();
        unsubscribeMatches = null;
      }
      if (!favoriteList.length) return;
      const favSet = new Set(favoriteList);
      unsubscribeMatches = onSnapshot(collection(db, "matches"), (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === "removed") {
            lastSignature.delete(change.doc.id);
            return;
          }
          const data = change.doc.data() || {};
          const isFav =
            favSet.has(data.localId) ||
            favSet.has(data.visitanteId) ||
            favSet.has(data.local) ||
            favSet.has(data.visitante);

          const signature = `${data.golesLocal}-${data.golesVisitante}-${(data.eventos || []).length}`;

          if (!isFav) {
            lastSignature.set(change.doc.id, signature);
            return;
          }

          const previous = lastSignature.get(change.doc.id);

          if (Platform.OS !== "web" && change.type === "modified" && signature !== previous) {
            const title = "Partido actualizado";
            const body = `${data.localName || data.localId || ""} ${data.golesLocal ?? "-"} - ${
              data.golesVisitante ?? "-"
            } ${data.visitanteName || data.visitanteId || ""}`;

            Notifications.scheduleNotificationAsync({
              content: { title, body, sound: "default" },
              trigger: null,
            }).catch(() => {});
          }

          lastSignature.set(change.doc.id, signature);
        });
      });
    };

    const setup = async () => {
      const initial = await loadFavoriteTeams(userId);
      if (!active) return;
      attachMatchListener(initial);
      unsubscribeFavorites = subscribeFavorites(userId, (list) => attachMatchListener(list));
      if (userId) {
        const remoteFavorite = await getFavoriteTeam(userId);
        if (active && remoteFavorite && !initial.includes(remoteFavorite)) {
          await addFavoriteTeam(userId, remoteFavorite);
        }
      }
    };
    setup().catch(() => {});

    return () => {
      active = false;
      if (unsubscribeFavorites) unsubscribeFavorites();
      if (unsubscribeMatches) unsubscribeMatches();
    };
  }, [user]);

  if (!iconsLoaded && !iconsError) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <RootErrorBoundary>
          <ShareCards><NavigationContainer theme={navTheme}>
            <Stack.Navigator
              screenOptions={({ navigation }) => ({
                headerLeft: Platform.OS === "web" && navigation.canGoBack() ? () => (
                  <Text accessibilityRole="button" onPress={() => navigation.goBack()} style={{ color: "white", fontSize: 16, fontWeight: "700", marginRight: 16, cursor: "pointer" }}>← Volver</Text>
                ) : undefined,
                headerStyle: { backgroundColor: APP_COLORS.campo },
                headerTintColor: APP_COLORS.blanco,
              })}
            >
              {loadingAuth ? (
                <Stack.Screen name="Loading" component={() => null} options={{ headerShown: false }} />
              ) : user && !verified ? (
                <Stack.Screen name="Verify" options={{headerShown:false}}>
                  {props=><VerifyScreen {...props} onVerified={()=>setVerified(true)} />}
                </Stack.Screen>
              ) : user ? (
                <>
                  <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
                  <Stack.Screen name="Season" component={SeasonScreen} options={{ title: "Competencias" }} />
                  <Stack.Screen name="TeamDetail" component={TeamDetailScreen} options={{ title: "Equipo" }} />
                  <Stack.Screen name="PlayerDetail" component={PlayerDetailScreen} options={{ title: "Jugador" }} />
                  <Stack.Screen name="PlayerEntry" component={PlayerEntryScreen} options={{ title: "Plantel" }} />
                  <Stack.Screen name="ScoreDetail" component={ScoreScreen} options={{ title: "Resultado" }} />
                  <Stack.Screen name="NewsDetail" component={NewsDetailScreen} options={{ title: "Noticia" }} />
                  <Stack.Screen name="News" component={NewsScreen} options={{ title: "Noticias" }} />
                  <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: "Mi perfil" }} />
                  <Stack.Screen name="FavoriteTeam" component={FavoriteTeamScreen} options={{ title: "Mi equipo favorito" }} />
                  <Stack.Screen name="FansRanking" component={FansRankingScreen} options={{ title: "Hinchadas" }} />
                  <Stack.Screen name="BestPlayer" component={BestPlayerScreen} options={{ title: "Jugador de la fecha" }} />
                  <Stack.Screen name="Scorers" component={ScorersScreen} options={{ title: "Goleadores" }} />
                  <Stack.Screen name="Extras" component={ExtrasScreen} options={{ title: "Resumen" }} />
                  <Stack.Screen name="ResultsEntry" component={ResultsEntryScreen} options={{ title: "Herramientas de cancha" }} />
                  <Stack.Screen name="PollManagement" component={PollManagementScreen} options={{ title: "Votaciones" }} />
                  <Stack.Screen name="Correspondents" component={CorrespondentsScreen} options={{ title: "Corresponsales" }} />
                  <Stack.Screen name="Logout" component={LogoutScreen} options={{ title: "Cerrar sesión" }} />
                </>
              ) : (
                <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
              )}
              <Stack.Screen name="Demo" component={DemoLeagueScreen} options={{ title:"Demostración" }} />
            </Stack.Navigator>
          </NavigationContainer></ShareCards>
        </RootErrorBoundary>
      </SafeAreaProvider>
      <StatusBar style="light" />
    </GestureHandlerRootView>
  );
}
