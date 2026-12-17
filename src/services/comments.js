import {
  doc, writeBatch, limit,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "./firebase";

const MAX_COMMENT_LENGTH = 500;

function listenComments(root, targetId, cb, onError) {
  if (!targetId) return () => {};
  const q = query(
    collection(db, root, String(targetId), "messages"),
    orderBy("createdAt", "desc"), limit(100)
  );
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))),
    (error) => {
      if (onError) onError(error);
      else cb([]);
    }
  );
}

async function addComment(root, targetId, { text, userId, displayName, photoUrl, division }) {
  const body = String(text || "").trim();
  if (!targetId || !body || !userId) {
    throw new Error("Iniciá sesión y escribí un comentario para continuar.");
  }
  if (body.length > MAX_COMMENT_LENGTH) {
    throw new Error(`El comentario puede tener hasta ${MAX_COMMENT_LENGTH} caracteres.`);
  }
  const ref = collection(db, root, String(targetId), "messages");
  const message = doc(ref);
  const batch = writeBatch(db);
  batch.set(doc(db,"commentLimits",userId),{root,targetId:String(targetId),message:message.id,at:serverTimestamp()});
  batch.set(message, {
    body,
    userId,
    displayName: displayName && !displayName.includes("@") ? displayName.slice(0,80) : "Hincha",
    photoUrl: photoUrl || "",
    divisionId: division || "",
    createdAt: serverTimestamp(),
  });
  await batch.commit();
}

export function listenMatchComments(matchId, cb, onError) {
  return listenComments("matchComments", matchId, cb, onError);
}

export function listenNewsComments(newsId, cb, onError) {
  return listenComments("newsComments", newsId, cb, onError);
}

export function addMatchComment(payload) {
  return addComment("matchComments", payload?.matchId, payload || {});
}

export function addNewsComment(payload) {
  return addComment("newsComments", payload?.newsId, payload || {});
}
