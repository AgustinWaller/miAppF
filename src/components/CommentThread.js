import React from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { safeImage, FALLBACK_PLAYER } from "../utils/images";

export default function CommentThread({ comments, loading, error, signedIn, value, onChange, onSend, sending, targetId, formatDate }) {
  const disabled = !targetId || sending || !value.trim();
  return (
    <View style={styles.thread}>
      <Text accessibilityRole="header" style={styles.title}>Comentarios</Text>
      {signedIn ? (
        <View style={styles.composer}>
          <TextInput accessibilityLabel="Escribí un comentario" placeholder="Escribí un comentario…"
            multiline maxLength={500} value={value} onChangeText={onChange} editable={!sending}
            placeholderTextColor="#53675a" style={styles.input} />
          <View style={styles.actions}>
            <Text style={styles.meta}>{value.length}/500</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onSend}
              style={[styles.button, disabled && styles.disabled]}>
              {sending ? <ActivityIndicator color="#344d3b" /> : <Text style={[styles.buttonText, disabled && styles.disabledText]}>Publicar</Text>}
            </Pressable>
          </View>
        </View>
      ) : <Text style={styles.message}>Iniciá sesión para comentar.</Text>}
      {error ? <Text style={styles.message}>No se pudieron cargar los comentarios. Revisá tu conexión y volvé a abrir esta pantalla.</Text> : loading ? <ActivityIndicator color="#21643b" /> : !comments.length &&
        <Text style={styles.message}>Todavía no hay comentarios.</Text>}
      {comments.map(comment => (
        <View key={comment.id} style={styles.row}>
          <Image source={safeImage(comment.photoUrl, FALLBACK_PLAYER)} style={styles.avatar} />
          <View style={styles.copy}>
            <View style={styles.byline}><Text style={styles.author}>{comment.displayName || "Hincha"}</Text>
              <Text style={styles.meta}>{formatDate(comment.createdAt)}</Text></View>
            <Text style={styles.body}>{comment.body}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  thread: { backgroundColor: "#fff", marginTop: 20, padding: 15, borderRadius: 16, borderWidth: 1, borderColor: "#ccdcd0", gap: 12 },
  title: { fontSize: 19, fontWeight: "800", color: "#173b28" },
  composer: { backgroundColor: "#f6f9f6", borderWidth: 1, borderColor: "#becfc1", borderRadius: 12, padding: 9 },
  input: { minHeight: 55, padding: 4, color: "#173b28", fontSize: 16, textAlignVertical: "top" },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 4, marginTop: 5 },
  button: { backgroundColor: "#21643b", borderRadius: 9, minHeight: 44, minWidth: 84, justifyContent: "center", alignItems: "center", paddingHorizontal: 12 },
  disabled: { backgroundColor: "#dee7de" },
  buttonText: { fontWeight: "700", color: "#fff" },
  disabledText: { color: "#465c4e" },
  meta: { fontSize: 12, color: "#51645a" },
  message: { fontSize: 14, color: "#51645a" },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: "#e2eae4" },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#e1ece2" },
  copy: { flex: 1, minWidth: 0 },
  byline: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8 },
  author: { color: "#173b28", fontSize: 14, fontWeight: "700" },
  body: { color: "#283b2e", fontSize: 15, lineHeight: 21, marginTop: 4 },
});
