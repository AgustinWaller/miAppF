import {
  doc,
  getDocs,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  collection,
} from "firebase/firestore";
import {
  getDownloadURL,
  ref,
  uploadBytes,
} from "firebase/storage";
import { db, storage } from "./firebase";

const COLLECTION = "profiles";

const profileDoc = (uid) => doc(db, COLLECTION, uid);

export async function fetchProfile(uid) {
  if (!uid) return null;
  const snap = await getDoc(profileDoc(uid));
  return snap.exists() ? { id: uid, ...snap.data() } : null;
}

export function listenProfile(uid, cb) {
  if (!uid) return () => {};
  return onSnapshot(
    profileDoc(uid),
    (snap) => cb(snap.exists() ? { id: uid, ...snap.data() } : null),
    () => cb(null)
  );
}

export async function saveProfile(uid, payload) {
  if (!uid) throw new Error("UID requerido");
  await setDoc(
    profileDoc(uid),
    {
      ...payload,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function listProfiles() {
  const snap = await getDocs(collection(db, COLLECTION));
  return snap.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => String(a.displayName || a.email || "").localeCompare(String(b.displayName || b.email || "")));
}

export async function setProfileRole(uid, role) {
  if (!uid) throw new Error("Falta identificar el usuario.");
  if (!["usuario", "corresponsal", "admin"].includes(role)) {
    throw new Error("El rol indicado no es válido.");
  }
  await updateDoc(profileDoc(uid), { role, roleUpdatedAt: serverTimestamp() });
}

export async function uploadProfilePhoto(uid, localUri) {
  if (!uid || !localUri) return null;
  const storageRef = ref(storage, `profiles/${uid}.jpg`);
  try {
    console.log("upload start", uid, localUri);
    const response = await fetch(localUri);
    if (!response.ok) throw new Error("No se pudo leer la foto seleccionada.");
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) throw new Error("Elegí un archivo de imagen.");
    if (blob.size >= 5 * 1024 * 1024) throw new Error("La foto debe pesar menos de 5 MB.");
    console.log("upload blob", { size: blob.size, type: blob.type });
    await uploadBytes(storageRef, blob, {
      contentType: blob.type || "image/jpeg",
    });
    return getDownloadURL(storageRef);
  } catch (err) {
    console.log(
      "storage error",
      err?.code,
      err?.message,
      err?.customData?.serverResponse || ""
    );
    throw err;
  }
}
