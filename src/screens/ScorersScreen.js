import CompetitionPicker from "../components/CompetitionPicker";
import {CUPS, ORDER} from "../utils/season";
import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, Image } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { safeImage, FALLBACK_PLAYER } from '../utils/images';
import { useFocusEffect } from '@react-navigation/native';
import { getMatchesByDivision } from '../services/matches';
import { getPlayersByDivision } from '../services/players';
import { getTeamsByDivision } from '../services/teams';
import { FALLBACK_TEAM } from '../utils/images';
import { APP_COLORS } from '../theme/colors';

export default function ScorersScreen({ route }) {
  const navigation = useNavigation();
  const initialDivision = route?.params?.division ?? 'A';
  const [competition,setCompetition] = useState("all");
  const [division, setDivision] = useState(initialDivision);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [matches, setMatches] = useState([]);
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [ms, ps, ts] = await Promise.all([
        getMatchesByDivision(division),
        getPlayersByDivision(division),
        getTeamsByDivision(division),
      ]);
      console.log(`[scorers] div=${division} matches=${ms.length} players=${ps.length}`);
      setMatches(ms);
      setPlayers(ps);
      setTeams(ts);
    } catch (e) {
      console.error('Scorers load error:', e);
      setError('Error al cargar');
      setMatches([]);
      setPlayers([]);
    } finally {
      setLoading(false);
    }
  }, [division]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const playerName = useCallback((id) => {
    const p = players.find(x => x.id === id);
    return p?.name || id;
  }, [players]);

  const rows = useMemo(() => {
    const tally = {};
    const playersById = new Map(players.map((player) => [String(player.id), player]));
    matches.forEach(m => {
      if (!m.hasResult || (competition!=="all" && m.competition!==competition)) return;
      (m.eventos || []).forEach(ev => {
        const type = String(ev?.tipo || ev?.type || "").toLowerCase();
        const playerId = String(ev?.jugadorId || ev?.playerId || "");
        if (!type.includes("gol") || ev?.autogol === true || !playerId) return;
        const player = playersById.get(playerId);
        if (!player) return;
        const playerTeamId = String(player.teamId || "").trim().toLowerCase();
        const homeId = String(m.localId || "").trim().toLowerCase();
        const awayId = String(m.visitanteId || "").trim().toLowerCase();
        const homeFlag = ev.golLocal === true;
        const awayFlag = ev.golVisitante === true;
        if (homeFlag && awayFlag) return;
        if (homeFlag && playerTeamId !== homeId) return;
        if (awayFlag && playerTeamId !== awayId) return;
        if (!homeFlag && !awayFlag && playerTeamId !== homeId && playerTeamId !== awayId) return;
        if (!homeFlag && !awayFlag && homeId === awayId) return;
        tally[playerId] = (tally[playerId] || 0) + 1;
      });
    });
    return Object.entries(tally)
      .map(([jugadorId, goles]) => ({ id: jugadorId, nombre: playerName(jugadorId), goles, player: playersById.get(jugadorId) }))
      .sort((a,b) => b.goles - a.goles || a.nombre.localeCompare(b.nombre));
  }, [matches, players, playerName, competition]);

  return (
    <View style={styles.container}>
      <CompetitionPicker items={["all",...ORDER]} value={competition} onChange={c=>{
        setCompetition(c); setDivision(d=>CUPS.includes(c)?"AB":d==="AB"?"A":d);
      }}/>
      <View style={styles.divRow}>
        {division!=="AB" && ['A','B'].map(d => (
          <TouchableOpacity key={d} style={[styles.divBtn, division === d && styles.divBtnActive]} onPress={() => setDivision(d)}>
            <Text style={[styles.divText, division === d && styles.divTextActive]}>{d}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity onPress={load} style={styles.reload}><Text style={styles.reloadTxt}>Refrescar</Text></TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={APP_COLORS.campo} style={{ marginTop: 24 }} />
      ) : error ? (
        <Text style={styles.empty} onPress={load}>Error al cargar. Toca para reintentar.</Text>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(it) => it.id}
          renderItem={({ item, index }) => (
            <TouchableOpacity style={styles.row} accessibilityRole="button" onPress={() => navigation.navigate("PlayerDetail", {player:item.player, goals:item.goles, teamName:item.player?.teamName || ""})}>
              <Text style={styles.rank}>{index + 1}</Text>
              <Image source={safeImage(item.player?.photoUrl,FALLBACK_PLAYER)} style={styles.avatar} />
              <Text style={styles.name}>{item.nombre}</Text>
              {teams.find(team => team.id === item.player?.teamId)?.logoUrl ? <Image accessibilityLabel={teams.find(team => team.id === item.player?.teamId)?.name || "Equipo"} source={safeImage(teams.find(team => team.id === item.player?.teamId)?.logoUrl, FALLBACK_TEAM)} resizeMode="contain" style={styles.crest} /> : <Text style={styles.clubName}>{teams.find(team => team.id === item.player?.teamId)?.name || "Equipo"}</Text>}
              <Text style={styles.goals}>{item.goles}</Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={<Text style={styles.empty}>Sin goles registrados.</Text>}
          contentContainerStyle={{ paddingBottom: 24 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding:16, backgroundColor: APP_COLORS.fondo },
  divRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  divBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: APP_COLORS.campo, backgroundColor: APP_COLORS.blanco },
  divBtnActive: { backgroundColor: APP_COLORS.campo },
  divText: { color: APP_COLORS.texto, fontWeight: '700' },
  divTextActive: { color: APP_COLORS.blanco },
  reload: { marginLeft: 'auto' },
  reloadTxt: { color: APP_COLORS.campo, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: APP_COLORS.blanco, borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: APP_COLORS.borde },
  rank: { width: 28, textAlign: 'center', fontWeight: '800', color: APP_COLORS.campo },
  avatar: { width: 42, height: 42, borderRadius: 21, marginHorizontal: 10, backgroundColor: APP_COLORS.suave },
  name: { flex: 1, minWidth: 0, fontWeight: '700', color: APP_COLORS.texto },
  crest: { width: 27, height: 27, marginLeft: 6 },
  clubName: { color: APP_COLORS.textoSecundario, fontSize: 12, maxWidth: 75 },
  goals: { marginLeft: 8, minWidth: 34, paddingVertical: 5, paddingHorizontal: 6, borderRadius: 8, textAlign: 'center', fontWeight: '800', color: APP_COLORS.azulOscuro, backgroundColor: APP_COLORS.cielo, fontVariant: ['tabular-nums'] },
  empty: { textAlign: 'center', marginTop: 24, color: APP_COLORS.texto },
});

