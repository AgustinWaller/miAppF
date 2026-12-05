import React, { useEffect, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { onAuthStateChanged } from "firebase/auth";
import { APP_COLORS } from "../theme/colors";
import CommentThread from "../components/CommentThread";
import { auth } from "../services/firebase";
import { addNewsComment, listenNewsComments } from "../services/comments";
import { listenProfile } from "../services/profile";
import { showMessage } from "../utils/userMessage";
import { shareContent } from "../utils/share";

function resolveDate(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  try {
    if (value?.toDate) {
      const d = value.toDate();
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${yyyy}-${mm}-${dd}`;
    }
    return String(value);
  } catch {
    return "";
  }
}

function formatCommentDate(value) {
  if (!value) return "";
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

export default function NewsDetailScreen({ route }) {
  const news = route?.params?.news || {};
  const newsId = news.id || news.newsId;
  const title = news.title || news.titulo || "Noticia";
  const date = news.date_iso || resolveDate(news.dateIso);
  const body = news.body || news.descripcion || "";
  const teamName = news.teamName || news.team || "";
  const imageUrl = news.image_url || news.imageURL || news.imageUrl || "";
  const snippet = body.length > 280 ? `${body.slice(0, 280)}...` : body;
  const meta = [date, teamName].filter(Boolean).join(" · ");
  const sharePayload = [title, meta, snippet].filter(Boolean).join("\n");

  const [user, setUser] = useState(() => auth.currentUser);
  const [profile, setProfile] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentsError, setCommentsError] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(Boolean(newsId));
  const [commentText, setCommentText] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => {
    if (!user?.uid) {
      setProfile(null);
      return undefined;
    }
    return listenProfile(user.uid, setProfile);
  }, [user?.uid]);
  useEffect(() => {
    if (!newsId) {
      setCommentsLoading(false);
      return undefined;
    }
    setCommentsLoading(true);
    setCommentsError(false);
    return listenNewsComments(newsId, (rows) => {
      setComments(rows);
      setCommentsLoading(false);
    }, () => { setCommentsError(true); setCommentsLoading(false); });
  }, [newsId]);

  const handleShare = () => shareContent({ title, message: sharePayload }).catch(() => showMessage("Error", "No se pudo compartir la noticia."));

  const handleSend = async () => {
    const text = commentText.trim();
    if (!user?.uid) {
      showMessage("Iniciá sesión", "Para comentar una noticia, primero tenés que iniciar sesión.");
      return;
    }
    if (!text || !newsId) return;
    setSending(true);
    try {
      await addNewsComment({
        newsId,
        text,
        userId: user.uid,
        displayName: profile?.displayName || user.displayName || "Hincha",
        photoUrl: profile?.photoUrl || user.photoURL || "",
        division: news.divisionId || news.division || "",
      });
      setCommentText("");
    } catch (error) {
      showMessage("No se pudo comentar", error?.message || "Intentá de nuevo.");
    } finally {
      setSending(false);
    }
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.detailHeader}>
        <Text style={styles.title}>{title}</Text>
        <TouchableOpacity style={styles.detailShare} onPress={handleShare}>
          <Text style={styles.detailShareText}>Compartir</Text>
        </TouchableOpacity>
      </View>
      {date ? <Text style={styles.date}>{date}</Text> : null}
      {teamName ? <Text style={styles.teamChip}>{teamName}</Text> : null}
      {imageUrl ? <Image source={{ uri: imageUrl }} style={styles.image} /> : null}
      <Text style={styles.body}>{body || "Sin contenido disponible."}</Text>

      <CommentThread comments={comments} loading={commentsLoading} error={commentsError} signedIn={!!user?.uid}
        value={commentText} onChange={setCommentText} onSend={handleSend} sending={sending}
        targetId={newsId} formatDate={formatCommentDate} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: APP_COLORS.fondo },
  content: { width: "100%", maxWidth: 820, alignSelf: "center", padding: 16, paddingBottom: 40 },
  detailHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 8, gap: 12 },
  detailShare: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: APP_COLORS.campo, backgroundColor: APP_COLORS.blanco },
  detailShareText: { color: APP_COLORS.campo, fontWeight: "700" },
  title: { flex: 1, fontSize: 22, fontWeight: "700", color: APP_COLORS.texto },
  date: { color: APP_COLORS.campo, marginBottom: 6, fontWeight: "600" },
  teamChip: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: APP_COLORS.cielo, color: APP_COLORS.texto, fontWeight: "700", marginBottom: 10 },
  image: { width: "100%", height: 220, borderRadius: 14, marginBottom: 12, backgroundColor: APP_COLORS.cielo },
  body: { fontSize: 16, lineHeight: 24, color: APP_COLORS.texto },
});
