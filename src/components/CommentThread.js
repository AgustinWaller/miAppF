import { APP_COLORS } from "../theme/colors";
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
            placeholderTextColor={APP_COLORS.textoSecundario} style={styles.input} />
          <View style={styles.actions}>
            <Text style={styles.meta}>{value.length}/500</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onSend}
              style={[styles.button, disabled && styles.disabled]}>
              {sending ? <ActivityIndicator color={APP_COLORS.campo} /> : <Text style={[styles.buttonText, disabled && styles.disabledText]}>Publicar</Text>}
            </Pressable>
          </View>
        </View>
      ) : <Text style={styles.message}>Iniciá sesión para comentar.</Text>}
      {error ? <Text style={styles.message}>No se pudieron cargar los comentarios. Revisá tu conexión y volvé a abrir esta pantalla.</Text> : loading ? <ActivityIndicator color={APP_COLORS.campo} /> : !comments.length &&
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
  thread: { backgroundColor: "#fff", marginTop: 20, padding: 15, borderRadius: 16, borderWidth: 1, borderColor: APP_COLORS.borde, gap: 12 },
  title: { fontSize: 19, fontWeight: "800", color: APP_COLORS.texto },
  composer: { backgroundColor: APP_COLORS.fondo, borderWidth: 1, borderColor: APP_COLORS.borde, borderRadius: 12, padding: 9 },
  input: { minHeight: 55, padding: 4, color: APP_COLORS.texto, fontSize: 16, textAlignVertical: "top" },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 4, marginTop: 5 },
  button: { backgroundColor: APP_COLORS.campo, borderRadius: 9, minHeight: 44, minWidth: 84, justifyContent: "center", alignItems: "center", paddingHorizontal: 12 },
  disabled: { backgroundColor: APP_COLORS.suave },
  buttonText: { fontWeight: "700", color: "#fff" },
  disabledText: { color: APP_COLORS.campo },
  meta: { fontSize: 12, color: APP_COLORS.textoSecundario },
  message: { fontSize: 14, color: APP_COLORS.textoSecundario },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: APP_COLORS.suave },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: APP_COLORS.suave },
  copy: { flex: 1, minWidth: 0 },
  byline: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8 },
  author: { color: APP_COLORS.texto, fontSize: 14, fontWeight: "700" },
  body: { color: APP_COLORS.texto, fontSize: 15, lineHeight: 21, marginTop: 4 },
});
