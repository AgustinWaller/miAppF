import { db, storage } from "./firebase";
import { collection, doc, getDocs, updateDoc, runTransaction, serverTimestamp } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";

function normalizePlayer(raw, id) {
  const r = { id, ...raw };
  return {
    ...r,
    divisionId: r.divisionId || r.divisionalId || r.division || "A",
    name: r.name || r.nombre || r.displayName || "",
    teamId: r.teamId || r.equipoId || "",
    teamName: r.teamName || r.equipo || "",
    photoUrl: r.photoUrl || r.photoURL || r.foto || r.imageUrl || "",
  };
}

/** Trae jugadores por división con shape normalizado */
export async function getPlayersByDivision(divisionId = "A", { order = "asc" } = {}) {
  const snap = await getDocs(collection(db, "players"));
  const all = snap.docs.map(d => normalizePlayer(d.data(), d.id));
  const filtered = all.filter(p => divisionId === "AB" || (p.divisionId || "A") === divisionId);
  return filtered.sort((a, b) => a.name.localeCompare(b.name) * (order === "desc" ? -1 : 1));
}

export async function uploadPlayerPhoto(playerId, uri, contentType = "image/jpeg") {
  if (!playerId || !uri) throw new Error("Elegí un jugador y una foto.");
  const response = await fetch(uri);
  if (!response.ok) throw new Error("No se pudo leer la imagen seleccionada.");
  const blob = await response.blob();
  if (blob.size > 5 * 1024 * 1024) throw new Error("La foto debe pesar menos de 5 MB.");
  const object = ref(storage, `players/${playerId}/${Date.now()}-${Math.random().toString(36).slice(2)}`);
  await uploadBytes(object, blob, { contentType: blob.type || contentType });
  const photoUrl = await getDownloadURL(object);
  await updateDoc(doc(db, "players", playerId), { photoUrl });
  return photoUrl;
}

export function playerNameKey(name) {
  return String(name || "").trim().replace(/\s+/g, " ")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
}

export async function createPlayers({ names, teamId, divisionId }) {
  if (!teamId || !["A", "B"].includes(divisionId)) throw new Error("No se pudo identificar el equipo.");
  if (!Array.isArray(names) || names.length === 0 || names.length > 100) throw new Error("Seleccioná entre 1 y 100 jugadores.");
  const clean = names.map(name => String(name || "").trim().replace(/\s+/g, " "));
  if (clean.some(name => !name || name.length > 120)) throw new Error("Los nombres deben tener entre 1 y 120 caracteres.");
  const keys = clean.map(playerNameKey);
  if (new Set(keys).size !== keys.length) throw new Error("Hay nombres repetidos en la selección.");
  const existing = await getPlayersByDivision(divisionId);
  const used = new Set(existing.filter(p => p.teamId === teamId).map(p => playerNameKey(p.name)));
  if (keys.some(key => used.has(key))) throw new Error("El plantel cambió y ya contiene uno de esos nombres. Volvé a abrir la carga.");

  const players = clean.map(name => ({ name, ref: doc(collection(db, "players")) }));
  const indices = keys.map(key => doc(db, "playerNameKeys", encodeURIComponent(teamId) + ":" + encodeURIComponent(key)));
  await runTransaction(db, async transaction => {
    const snapshots = await Promise.all(indices.map(ref => transaction.get(ref)));
    if (snapshots.some(snapshot => snapshot.exists())) throw new Error("Uno de los jugadores ya se agregó. Volvé a abrir la carga.");
    players.forEach((player, index) => {
      transaction.set(player.ref, { name: player.name, teamId, divisionId, photoUrl: "", createdAt: serverTimestamp() });
      transaction.set(indices[index], { playerId: player.ref.id, teamId });
    });
  });
}
