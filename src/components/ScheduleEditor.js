import { publishSlot } from "../services/season";
import { matchLabel, NAMES } from "../utils/season";
import React, { useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { auth } from "../services/firebase";
import { changeMatchDay, createRoundMatches } from "../services/matches";
import { maskFixtureDay } from "../utils/fixture";
import { APP_COLORS } from "../theme/colors";

const newGame = () => ({ localId: "", visitanteId: "" });

function editableDay(value) {
  if (value?.toDate) {
    const day = value.toDate();
    return [String(day.getDate()).padStart(2, "0"), String(day.getMonth() + 1).padStart(2, "0"), day.getFullYear()].join("/");
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  if (iso) return [iso[3], iso[2], iso[1]].join("/");
  const local = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(String(value || ""));
  return local ? [local[1].padStart(2, "0"), local[2].padStart(2, "0"), local[3]].join("/") : "";
}

export default function ScheduleEditor({ division, competition, initialRound, match, teams, matches, onClose, onSaved, proposed, season }) {
  const [round, setRound] = useState(String(initialRound));
  const [day, setDay] = useState(editableDay(match?.dateIso));
  const [time, setTime] = useState(match?.time || "");
  const [venue, setVenue] = useState(match?.venue || "");
  const [reverse, setReverse] = useState(false);
  const fixed = match || proposed;
  const [games, setGames] = useState(() => [newGame()]);
  const [picker, setPicker] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const teamName = id => teams.find(team => team.id === id)?.name || id;
  const close = () => { if (!busy.current) picker ? setPicker(null) : onClose(); };
  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      if (proposed) await publishSlot(season, proposed, day, time, venue, reverse);
      else if (match) await changeMatchDay(match, day, time, venue, auth.currentUser);
      else await createRoundMatches({ division, round, day, time, venue, games, teams, matches, competition }, auth.currentUser);
      onSaved(Number(round), match ? "Programación actualizada." : games.length === 1 ? "Partido publicado." : `${games.length} partidos publicados.`);
    } catch (err) {
      setError(err.code === "permission-denied" ? "Tu cuenta necesita permiso de programación en Firebase." :
        err.code === "unavailable" ? "Revisá la conexión y volvé a guardar. Tu carga sigue acá." : err.message || "No pudimos guardar los partidos.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const selectTeam = id => {
    setGames(current => current.map((game, index) => index === picker.index ? { ...game, [picker.field]: id } : game));
    setPicker(null);
    setError("");
  };
  const opposite = picker && games[picker.index][picker.field === "localId" ? "visitanteId" : "localId"];
  const unavailable = new Set([
    ...matches.filter(item => Number(item.fechaNumero) === Number(round) && item.deleted !== true).flatMap(item => [item.localId, item.visitanteId]),
    ...games.flatMap((game, index) => index === picker?.index ? [] : [game.localId, game.visitanteId]),
    opposite,
  ].filter(Boolean));
  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView style={s.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={s.card}>
          <View style={s.header}>
            <View style={s.grow}>
              <Text style={s.kicker}>{NAMES[competition]}{division !== "AB" ? " · División " + division : ""}</Text>
              <Text style={s.title}>{picker ? picker.field === "localId" ? "Elegí el local" : "Elegí el visitante" : match ? "Cambiar programación" : proposed ? "Programar cruce" : "Programar partidos"}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={picker ? "Volver a los partidos" : "Cerrar programación"} disabled={saving} onPress={close} style={s.icon}>
              <Ionicons name={picker ? "arrow-back" : "close"} size={21} color={APP_COLORS.texto} />
            </Pressable>
          </View>
          {picker ? <ScrollView keyboardShouldPersistTaps="handled" style={s.scroll}>
            {teams.filter(team => !unavailable.has(team.id)).map(team => <Pressable key={team.id} accessibilityRole="button" style={s.option} onPress={() => selectTeam(team.id)}>
              <Text style={s.team}>{team.name}</Text><Ionicons name="chevron-forward" size={18} color={APP_COLORS.campo} />
            </Pressable>)}
          </ScrollView> : <>
            <ScrollView keyboardShouldPersistTaps="handled" style={s.scroll} contentContainerStyle={s.body}>
              {fixed && <><Text style={s.hint}>{matchLabel(fixed)}</Text>
                <Text style={s.team}>{teamName(reverse ? fixed.visitanteId : fixed.localId)} vs. {teamName(reverse ? fixed.localId : fixed.visitanteId)}</Text>
                {proposed && <Pressable accessibilityRole="button" onPress={()=>setReverse(!reverse)} style={s.add}><Text style={s.addText}>Invertir local y visitante</Text></Pressable>}
                {fixed.advantage && <Text style={s.hint}>Ventaja en caso de empate para {teamName(fixed.advantage)}.</Text>}
              </>}
              <View style={s.row}>
                {!fixed ? <View style={s.grow}>
                  <Text style={s.label}>N.º de fecha</Text>
                  <TextInput accessibilityLabel="Número de fecha" style={s.input} keyboardType="number-pad" inputMode="numeric" maxLength={5} value={round} onChangeText={setRound} />
                </View> : null}
                <View style={s.dateField}>
                  <Text style={s.label}>Día del partido</Text>
                  <TextInput accessibilityLabel="Día del partido" style={s.input} keyboardType="number-pad" inputMode="numeric" placeholder="DD/MM/AAAA" placeholderTextColor={APP_COLORS.textoSecundario} value={day} onChangeText={value => setDay(maskFixtureDay(value))} />
                </View>
              </View>
              <View style={s.row}>
                <View style={s.grow}>
                  <Text style={s.label}>Hora (Uruguay)</Text>
                  <TextInput style={s.input} accessibilityLabel="Hora del partido" inputMode="numeric" keyboardType="number-pad" placeholder="HH:MM" value={time}
                    onChangeText={v=>setTime(v.replace(/\D/g,"").slice(0,4).replace(/^(\d\d)(\d)/,"$1:$2"))} />
                </View>
                <View style={s.dateField}>
                  <Text style={s.label}>{fixed?.neutral ? "Cancha neutral" : "Cancha"}</Text>
                  <TextInput style={s.input} accessibilityLabel="Cancha" placeholder="Nombre de la cancha" maxLength={100} value={venue} onChangeText={setVenue}/>
                </View>
              </View>
              <Text style={s.hint}>{games.length > 1 ? "El día, la hora y la cancha se aplican a todos estos partidos. Para diferentes sedes, agregá los partidos por separado." : "Confirmá el día, la hora y la cancha. Podés cambiarlos mientras esté pendiente."}</Text>
              {!fixed && teams.length < 2 ? <Text style={s.error}>Esta división necesita al menos dos cuadros registrados para programar un partido.</Text> : null}
              {!fixed && teams.length >= 2 && games.map((game, index) => <View key={index} style={s.game}>
                <View style={s.row}>
                  <Text style={[s.team, s.grow]}>Partido {index + 1}</Text>
                  {games.length > 1 ? <Pressable accessibilityRole="button" accessibilityLabel={`Quitar partido ${index + 1}`} onPress={() => setGames(current => current.filter((_, i) => i !== index))} style={s.icon}>
                    <Ionicons name="trash-outline" size={18} color="#8e3d31" />
                  </Pressable> : null}
                </View>
                {["localId", "visitanteId"].map(field => {
                  const label = field === "localId" ? "Local" : "Visitante";
                  return <Pressable key={field} accessibilityRole="button" accessibilityLabel={`${label} del partido ${index + 1}`} style={s.option} onPress={() => setPicker({ index, field })}>
                    <Text style={s.side}>{label}</Text><Text style={[s.grow, s.team]}>{teamName(game[field]) || "Elegir cuadro"}</Text>
                    <Ionicons name="chevron-down" size={17} color={APP_COLORS.campo} />
                  </Pressable>;
                })}
              </View>)}
              {!fixed && teams.length >= 2 ? <Pressable accessibilityRole="button" style={s.add} onPress={() => setGames(current => [...current, newGame()])}>
                <Ionicons name="add-circle-outline" size={19} color={APP_COLORS.campo} /><Text style={s.addText}>Agregar otro partido</Text>
              </Pressable> : null}
            </ScrollView>
            {error ? <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text> : null}
            <Pressable accessibilityRole="button" disabled={saving || (!fixed && teams.length < 2)} style={[s.save, !fixed && teams.length < 2 && { opacity: 0.5 }]} onPress={save}>
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={s.saveText}>{match ? "Guardar cambios" : games.length === 1 ? "Publicar partido" : `Publicar ${games.length} partidos`}</Text>}
            </Pressable>
          </>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", padding: 12, backgroundColor: APP_COLORS.sombra },
  card: { width: "100%", maxWidth: 480, maxHeight: "94%", backgroundColor: "#fff", borderRadius: 20, padding: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  grow: { flex: 1 }, dateField: { flex: 1.6 }, scroll: { flexGrow: 0, flexShrink: 1 }, body: { gap: 10, paddingBottom: 5 },
  kicker: { color: APP_COLORS.campo, fontWeight: "800", fontSize: 11 }, title: { fontSize: 22, color: APP_COLORS.texto, fontWeight: "900" },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  label: { fontWeight: "700", fontSize: 13, color: APP_COLORS.texto, marginBottom: 5 },
  input: { minHeight: 46, borderWidth: 1, borderColor: APP_COLORS.borde, borderRadius: 10, paddingHorizontal: 10, fontSize: 16, color: APP_COLORS.texto },
  hint: { color: APP_COLORS.textoSecundario, fontSize: 12, lineHeight: 17 },
  game: { gap: 4, padding: 10, backgroundColor: APP_COLORS.fondo, borderRadius: 12 },
  team: { color: APP_COLORS.texto, fontWeight: "700", fontSize: 14 },
  side: { color: APP_COLORS.textoSecundario, width: 62, fontSize: 13 },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 46, borderBottomWidth: 1, borderBottomColor: APP_COLORS.suave },
  add: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }, addText: { color: APP_COLORS.campo, fontWeight: "800", fontSize: 14 },
  save: { backgroundColor: APP_COLORS.campo, borderRadius: 12, minHeight: 46, marginTop: 12, alignItems: "center", justifyContent: "center" },
  saveText: { fontSize: 15, fontWeight: "800", color: "#fff" }, error: { color: "#99362c", fontSize: 13, marginTop: 8 },
});
