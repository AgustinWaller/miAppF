import GroupedPicker from "../components/GroupedPicker";
import {ORDER, CUPS, matchLabel, matchSchedule, resolution} from "../utils/season";
import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import MatchCard, { scorerLabels } from "../components/MatchCard";
import { useFocusEffect } from "@react-navigation/native";
import { getMatchesByDivision, listenMatchesByDivision } from "../services/matches";
import { APP_COLORS } from "../theme/colors";
import { getPlayersByDivision } from "../services/players";
import { getTeamsByDivision } from "../services/teams";
import { safeImage, FALLBACK_TEAM } from "../utils/images";

const tournaments = [
  {options:[{value:"all",label:"Todos los partidos"}]},
  {title:"Campeonato de liga",options:[
    {value:"apertura",label:"Apertura"},{value:"clausura",label:"Clausura"},
    {value:"anual",label:"Tabla anual"},{value:"finales",label:"Finales"}
  ]},
  {title:"Copas",options:[
    {value:"supercopa",label:"Supercopa de Colonia"},{value:"copa",label:"Copa Colonia"},{value:"recopa",label:"Recopa de Colonia"}
  ]}
];
export default function MatchesScreen({ route, navigation }) {
  const routeDivision = route?.params?.division ?? "A";
  const [leagueDivision,setDivision] = useState(routeDivision==="B" ? "B" : "A");
  const [competition,setCompetition] = useState(ORDER.includes(route?.params?.competition) ? route.params.competition : "all");
  const division = CUPS.includes(competition) ? "AB" : leagueDivision;
  const select = c=>{
    if (c==="anual") { navigation.setParams({section:"posiciones",division:leagueDivision,competition:"anual"}); return; }
    setCompetition(c); setSelectedFecha("ALL");

  };
  const [rows, setRows] = useState([]);
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedFecha, setSelectedFecha] = useState("ALL");
  const [fechaPickerVisible, setFechaPickerVisible] = useState(false);

  const loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      setLoading(true);
      setError("");
      const [data, playersList, teamsList] = await Promise.all([
        getMatchesByDivision(division),
        getPlayersByDivision(division),
        getTeamsByDivision(division),
      ]);
      if (version !== loadVersion.current) return;
      setRows(data);
      setPlayers(playersList);
      setTeams(teamsList);
    } catch (e) {
      if (version !== loadVersion.current) return;
      console.error("Matches load error:", e);
      setError("Error al cargar");
      setRows([]);
      setPlayers([]);
      setTeams([]);
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [division]);

  useFocusEffect(useCallback(() => { load(); return () => { loadVersion.current++; }; }, [load]));
  useFocusEffect(useCallback(() => listenMatchesByDivision(division, setRows, error => {
    console.error("Matches live update error", error);
    setError("No pudimos actualizar los partidos.");
  }), [division]));
  useEffect(() => { setSelectedFecha("ALL"); }, [division]);

  useEffect(() => { setDivision(routeDivision==="B"?"B":"A"); setCompetition(ORDER.includes(route?.params?.competition) ? route.params.competition : "all"); }, [routeDivision,route?.params?.competition]);

  const teamsMap = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams]);
  const playersById = useMemo(() => new Map(players.map((player) => [String(player.id), player])), [players]);

  const orderedRows = useMemo(() => {
    return rows.filter(m=>competition==="all" || m.competition===competition).sort((a, b) => {
      if (a.competition!==b.competition) return ORDER.indexOf(b.competition)-ORDER.indexOf(a.competition);
      return (b.dateIso+" "+b.time).localeCompare(a.dateIso+" "+a.time);
    });
  }, [rows,competition]);

  const items = useMemo(
    () =>
      orderedRows.map((m) => {
        const localId = m.localId || m.local || "";
        const visitanteId = m.visitanteId || m.visitante || "";
        const localTeam = teamsMap.get(localId);
        const visitaTeam = teamsMap.get(visitanteId);
        const rawFechaNumero = m.fechaNumero ?? m.round ?? m.fecha_numero ?? null;
        const parsedFechaNumero = Number(rawFechaNumero);
        return {
          id: m.id,
          fecha: [matchLabel(m),matchSchedule(m),resolution(m)].filter(Boolean).join(" · "),
          fechaNumero:
            !["regular","group"].includes(m.stage) || rawFechaNumero === null || rawFechaNumero === "" || !Number.isFinite(parsedFechaNumero)
              ? null
              : parsedFechaNumero,
          local: localTeam?.name || localTeam?.nombre || localId || "Equipo local",
          visitante: visitaTeam?.name || visitaTeam?.nombre || visitanteId || "Equipo visitante",
          localLogo: safeImage(
            localTeam?.logoUrl || localTeam?.logoURL || localTeam?.logo || "",
            FALLBACK_TEAM
          ),
          visitanteLogo: safeImage(
            visitaTeam?.logoUrl || visitaTeam?.logoURL || visitaTeam?.logo || "",
            FALLBACK_TEAM
          ),
          hasResult: Boolean(m.hasResult),
          enJuego: m.enJuego === true,
          gl: m.hasResult ? Number(m.golesLocal) : null,
          gv: m.hasResult ? Number(m.golesVisitante) : null,
          localScorers: scorerLabels(m, "local", playersById),
          awayScorers: scorerLabels(m, "visitante", playersById),
        };
      }),
    [orderedRows, teamsMap, playersById]
  );

  const fechas = useMemo(() => {
    const set = new Set();
    items.forEach((item) => {
      if (item.fechaNumero !== null && item.fechaNumero !== undefined) {
        set.add(item.fechaNumero);
      }
    });
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }, [items]);

  useEffect(() => {
    if (selectedFecha !== "ALL" && !fechas.includes(selectedFecha)) {
      setSelectedFecha("ALL");
    }
  }, [fechas, selectedFecha]);

  const filteredItems = useMemo(() => {
    if (selectedFecha === "ALL") return items;
    return items.filter((item) => item.fechaNumero === selectedFecha);
  }, [items, selectedFecha]);

  const dateOptions = useMemo(() => {
    const counts = new Map();
    items.forEach((item) => {
      if (item.fechaNumero !== null) {
        counts.set(item.fechaNumero, (counts.get(item.fechaNumero) || 0) + 1);
      }
    });
    return [
      { value: "ALL", label: "Todas las fechas", count: items.length },
      ...fechas.map((fecha) => ({
        value: fecha,
        label: `Fecha ${fecha}`,
        count: counts.get(fecha) || 0,
      })),
    ];
  }, [fechas, items]);

  const stats = useMemo(() => {
    if (!filteredItems.length) return { matches: 0, goles: 0 };
    const goles = filteredItems.reduce((acc, it) => acc + (it.hasResult ? Number(it.gl || 0) + Number(it.gv || 0) : 0), 0);
    return { matches: filteredItems.length, goles };
  }, [filteredItems]);

  return (
    <View style={styles.container}>
      <View style={{marginHorizontal:16,marginTop:14}}><GroupedPicker label="Competencia" groups={tournaments} value={competition} onChange={select}/></View>
      <View style={styles.switchRow}>
        {division!=="AB" && ["A", "B"].map((d) => (
          <TouchableOpacity
            key={d}
            accessibilityRole="button"
            accessibilityState={{ selected: division === d }}
            onPress={() => setDivision(d)}
            style={[styles.divBtn, division === d && styles.activeBtn]}
          >
            <Text style={[styles.divTxt, division === d && styles.activeTxt]}>
              División {d}
            </Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Actualizar partidos"
          onPress={load}
          style={styles.reload}
        >
          <Text style={styles.reloadTxt}>Actualizar</Text>
        </TouchableOpacity>
      </View>

      {fechas.length>0 && <View style={styles.filtersCard}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Seleccionar jornada, ${
            selectedFecha === "ALL" ? "todas las fechas" : `fecha ${selectedFecha}`
          }`}
          accessibilityState={{ expanded: fechaPickerVisible }}
          style={styles.dropdownButton}
          onPress={() => setFechaPickerVisible(true)}
        >
          <Ionicons name="calendar-outline" size={19} color={APP_COLORS.texto} />
          <Text style={styles.dropdownValue}>{selectedFecha === "ALL" ? "Todas las fechas" : `Fecha ${selectedFecha}`}</Text>
          <Ionicons name="chevron-down" size={18} color={APP_COLORS.texto} />
        </TouchableOpacity>
      </View>}

      {!loading && !error && <Text style={styles.summary}>
        {stats.matches} {stats.matches === 1 ? "partido" : "partidos"} · {stats.goles} {stats.goles === 1 ? "gol" : "goles"}
      </Text>}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 16 }} />
      ) : error ? (
        <Text style={styles.empty} onPress={load}>Error al cargar. Toca para reintentar.</Text>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(it) => it.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <MatchCard played={item.hasResult} live={item.enJuego}
              date={item.fecha}
              home={{ name: item.local, logo: item.localLogo, goals: item.gl, scorers: item.localScorers }}
              away={{ name: item.visitante, logo: item.visitanteLogo, goals: item.gv, scorers: item.awayScorers }}
              onPress={() => navigation.navigate("ScoreDetail", {
                division,
                match: rows.find((match) => match.id === item.id) || item,
                jugadores: players,
              })}
            />
          )}
          ListEmptyComponent={<Text style={styles.empty}>No hay partidos para esta selección.</Text>}
          onRefresh={load}
          refreshing={loading}
        />
      )}

      <Modal
        visible={fechaPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFechaPickerVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar selector de jornada"
            style={StyleSheet.absoluteFill}
            onPress={() => setFechaPickerVisible(false)}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Elegir jornada</Text>
                <Text style={styles.modalSubtitle}>Revisá los partidos de la fecha que quieras</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                onPress={() => setFechaPickerVisible(false)}
                style={styles.closeButton}
              >
                <Text style={styles.closeButtonText}>×</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.optionList} showsVerticalScrollIndicator={false}>
              {dateOptions.map((option) => {
                const active = selectedFecha === option.value;
                return (
                  <TouchableOpacity
                    key={`fecha-option-${option.value}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setSelectedFecha(option.value);
                      setFechaPickerVisible(false);
                    }}
                    style={[styles.dateOption, active && styles.dateOptionActive]}
                  >
                    <View>
                      <Text style={[styles.optionLabel, active && styles.optionLabelActive]}>
                        {option.label}
                      </Text>
                      <Text style={styles.optionCount}>
                        {option.count} {option.count === 1 ? "partido" : "partidos"}
                      </Text>
                    </View>
                    {active ? <Text style={styles.optionCheck}>✓</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: "100%", maxWidth: 820, alignSelf: "center", backgroundColor: APP_COLORS.fondo },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
  divBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: 13, paddingVertical: 9, borderRadius: 18, borderWidth: 1, borderColor: APP_COLORS.borde, backgroundColor: APP_COLORS.blanco },
  activeBtn: { backgroundColor: APP_COLORS.campo, borderColor: APP_COLORS.campo },
  divTxt: { fontSize: 12, fontWeight: "700", color: APP_COLORS.texto },
  activeTxt: { color: "#fff" },
  reload: { marginLeft: "auto" },
  reloadTxt: { color: APP_COLORS.campo, fontWeight: "700", padding: 8 },
  empty: { textAlign: "center", marginTop: 32, color: "#333" },
  filtersCard: { marginHorizontal: 16 },
  dropdownButton: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: APP_COLORS.borde, backgroundColor: "#fff", flexDirection: "row", alignItems: "center", paddingHorizontal: 13, gap: 10 },
  dropdownValue: { flex: 1, fontSize: 15, fontWeight: "700", color: APP_COLORS.texto },
  summary: { marginHorizontal: 18, marginTop: 12, fontSize: 13, color: APP_COLORS.textoSecundario },
  listContent: { padding: 16, paddingTop: 12, paddingBottom: 24, flexGrow: 1 },
  modalOverlay: { flex: 1, padding: 20, backgroundColor: APP_COLORS.sombra, justifyContent: "center", alignItems: "center" },
  modalCard: { width: "100%", maxWidth: 420, maxHeight: "78%", padding: 18, borderRadius: 24, backgroundColor: APP_COLORS.blanco, elevation: 12, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 18 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  modalTitle: { color: APP_COLORS.texto, fontSize: 18, fontWeight: "800" },
  modalSubtitle: { color: APP_COLORS.textoSecundario, fontSize: 12, marginTop: 3 },
  closeButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: APP_COLORS.suave, alignItems: "center", justifyContent: "center" },
  closeButtonText: { color: APP_COLORS.texto, fontSize: 23, lineHeight: 26 },
  optionList: { flexGrow: 0 },
  dateOption: { minHeight: 58, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6, backgroundColor: APP_COLORS.fondo, borderWidth: 1, borderColor: "transparent" },
  dateOptionActive: { backgroundColor: APP_COLORS.suave, borderColor: APP_COLORS.bordeOscuro },
  optionLabel: { color: APP_COLORS.texto, fontSize: 14, fontWeight: "700" },
  optionLabelActive: { color: APP_COLORS.campo },
  optionCount: { color: APP_COLORS.textoSecundario, fontSize: 11, marginTop: 2 },
  optionCheck: { color: APP_COLORS.campo, fontSize: 18, fontWeight: "800", marginHorizontal: 6 },
});




