import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { auth } from "../services/firebase";
import { getTeamsByDivision } from "../services/teams";
import { fetchProfile, listProfiles, setProfileRole } from "../services/profile";
import { APP_COLORS } from "../theme/colors";

const roleName = (role) => role === "admin" ? "Administrador" : role === "corresponsal" ? "Corresponsal" : "Usuario";

export default function CorrespondentsScreen() {
  const [profile, setProfile] = useState(null);
  const [teams,setTeams] = useState([]);
  const [selecting,setSelecting] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingUid, setUpdatingUid] = useState(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const current = await fetchProfile(auth.currentUser?.uid);
      setProfile(current);
      if (current?.role === "admin") setTeams(await getTeamsByDivision("AB"));
      setUsers(current?.role === "admin" ? await listProfiles() : []);
    } catch (error) {
      setMessage(error?.code === "permission-denied"
        ? "Falta habilitar en Firebase los permisos para administrar perfiles."
        : "No pudimos cargar la lista de usuarios.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const changeRole = async (user, nextRole, assignedTeamId=null) => {
    setUpdatingUid(user.id);
    setMessage("");
    try {
      await setProfileRole(user.id, nextRole, assignedTeamId);
      setSelecting(null);
      setUsers((previous) => previous.map((item) => item.id === user.id ? { ...item, role: nextRole, assignedTeamId } : item));
    } catch (error) {
      setMessage(error?.code === "permission-denied"
        ? "Firebase rechazó el cambio. Falta habilitar el permiso de administrador para asignar corresponsales."
        : error?.message || "No se pudo cambiar el acceso.");
    } finally {
      setUpdatingUid(null);
    }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color={APP_COLORS.campo} /></View>;
  if (profile?.role !== "admin") return <View style={styles.center}><Ionicons name="lock-closed-outline" size={28} color={APP_COLORS.campo} /><Text style={styles.noAccess}>{message || "Solo el administrador de la app puede habilitar corresponsales."}</Text>{message ? <Pressable onPress={load} style={styles.refresh}><Text style={styles.refreshText}>Reintentar</Text></Pressable> : null}</View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Corresponsales</Text>
      <Text style={styles.subtitle}>Habilitá a quienes van a informar los resultados en cada cancha.</Text>
      <View style={styles.hintCard}>
        <Ionicons name="information-circle-outline" size={20} color={APP_COLORS.campo} />
        <Text style={styles.hintText}>La persona debe iniciar sesión y guardar su perfil una vez. Después aparecerá acá con su nombre y correo.</Text>
      </View>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {users.length ? users.map((user) => {
        const isSelf = user.id === auth.currentUser?.uid;
        const isWorking = updatingUid === user.id;
        return (
          <View key={user.id}><View style={styles.userCard}>
            <View style={styles.userIcon}><Ionicons name={user.role === "corresponsal" ? "clipboard-outline" : "person-outline"} size={20} color={APP_COLORS.campo} /></View>
            <View style={styles.userInfo}>
              <Text style={styles.userName} numberOfLines={1}>{user.displayName || "Sin nombre"}{isSelf ? " (vos)" : ""}</Text>
              <Text style={styles.userEmail} numberOfLines={1}>{user.email || "Correo no guardado"}</Text>
              <Text style={styles.roleText}>Acceso: {roleName(user.role)} {teams.find(t=>t.id===user.assignedTeamId)?.name || ""}</Text>
            </View>
            {user.role === "admin" ? <View style={styles.adminTag}><Text style={styles.adminTagText}>ADMIN</Text></View> : isWorking ? <ActivityIndicator color={APP_COLORS.campo} /> : (
              <Pressable
                style={[styles.roleButton, user.role === "corresponsal" && styles.removeButton]}
                disabled={isSelf}
                onPress={() => setSelecting(selecting===user.id ? null : user.id)}
              >
                <Text style={[styles.roleButtonText, user.role === "corresponsal" && styles.removeButtonText]}>
                  {isSelf ? "Tu cuenta" : selecting===user.id ? "Cancelar" : user.role === "corresponsal" ? "Editar" : "Asignar club"}
                </Text>
              </Pressable>
            )}
          </View>
            {selecting===user.id && <View style={{flexDirection:"row",flexWrap:"wrap",gap:8,marginBottom:16}}>
              {teams.map(team=><Pressable key={team.id} style={styles.roleButton} disabled={isWorking} onPress={()=>changeRole(user,"corresponsal",team.id)}>
                <Text style={styles.roleButtonText}>{team.name}</Text>
              </Pressable>)}
              {user.role==="corresponsal" && <Pressable disabled={isWorking} style={[styles.roleButton,styles.removeButton]} onPress={()=>changeRole(user,"usuario")}>
                <Text style={[styles.roleButtonText,styles.removeButtonText]}>Quitar acceso</Text>
              </Pressable>}
            </View>}
          </View>
        );
      }) : <View style={styles.empty}><Text style={styles.emptyText}>Todavía no hay perfiles para mostrar. Pedile a cada corresponsal que inicie sesión y guarde su nombre desde “Mi perfil”.</Text></View>}
      <Pressable onPress={load} style={styles.refresh}><Ionicons name="refresh-outline" size={16} color={APP_COLORS.campo} /><Text style={styles.refreshText}>Actualizar lista</Text></Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: APP_COLORS.fondo },
  content: { padding: 16, paddingBottom: 32, maxWidth: 760, width: "100%", alignSelf: "center" },
  title: { color: APP_COLORS.texto, fontSize: 23, fontWeight: "900" },
  subtitle: { color: APP_COLORS.textoSecundario, fontSize: 12, marginTop: 4, marginBottom: 14 },
  hintCard: { flexDirection: "row", alignItems: "center", gap: 9, padding: 12, borderRadius: 14, backgroundColor: APP_COLORS.suave, marginBottom: 12 },
  hintText: { flex: 1, color: APP_COLORS.textoSecundario, fontSize: 11, lineHeight: 16 },
  userCard: { backgroundColor: "#fff", borderRadius: 15, borderWidth: 1, borderColor: APP_COLORS.suave, padding: 12, marginBottom: 8, flexDirection: "row", alignItems: "center", gap: 10 },
  userIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: APP_COLORS.fondo },
  userInfo: { flex: 1 },
  userName: { color: APP_COLORS.texto, fontSize: 12, fontWeight: "800" },
  userEmail: { color: APP_COLORS.textoSecundario, fontSize: 10, marginTop: 2 },
  roleText: { color: APP_COLORS.textoSecundario, fontSize: 9, marginTop: 3 },
  roleButton: { paddingHorizontal: 10, paddingVertical: 8, backgroundColor: APP_COLORS.campo, borderRadius: 12 },
  roleButtonText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  removeButton: { backgroundColor: "#f3f5f3", borderWidth: 1, borderColor: APP_COLORS.suave },
  removeButtonText: { color: APP_COLORS.textoSecundario },
  adminTag: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, backgroundColor: "#e6efff" },
  adminTagText: { color: "#1e4c88", fontSize: 8, fontWeight: "900" },
  error: { color: "#9d362e", backgroundColor: "#fff0ed", padding: 10, borderRadius: 12, marginVertical: 8, fontSize: 11, lineHeight: 16 },
  empty: { padding: 18, backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: APP_COLORS.suave },
  emptyText: { color: APP_COLORS.textoSecundario, textAlign: "center", fontSize: 11, lineHeight: 17 },
  refresh: { alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 5, padding: 12 },
  refreshText: { color: APP_COLORS.campo, fontSize: 11, fontWeight: "800" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: APP_COLORS.fondo },
  noAccess: { color: APP_COLORS.texto, fontWeight: "700", textAlign: "center", marginTop: 12, maxWidth: 320 },
});
