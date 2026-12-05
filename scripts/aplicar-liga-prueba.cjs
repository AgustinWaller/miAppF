// Reemplazo expresamente solicitado de partidos y votaciones. No borra cuentas ni perfiles.
// Sin --apply solo verifica y muestra el plan. Exige una credencial administrativa válida.
const fs = require("node:fs");
const path = require("node:path");
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");

const isEmulator = process.argv.includes("--emulator");
const apply = process.argv.includes("--apply");
if (process.env.FIRESTORE_EMULATOR_HOST && !isEmulator) throw new Error("Usá --emulator para el emulador; no se aplicó nada.");
if (isEmulator && !process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Falta FIRESTORE_EMULATOR_HOST.");
const projectId = isEmulator ? "demo-final" : "miappf-2d9c0";
if (!isEmulator) {
  const file = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!file) throw new Error("Falta GOOGLE_APPLICATION_CREDENTIALS con la clave de Firebase.");
  const credential = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  if (credential.project_id !== projectId) throw new Error("La clave no corresponde a miappf-2d9c0.");
}
initializeApp(isEmulator ? { projectId } : { projectId, credential: applicationDefault() });
const db = getFirestore();
const planFile = path.resolve(".expo/plan-liga-prueba.json");
const plan = JSON.parse(fs.readFileSync(planFile, "utf8"));
if (plan.projectId !== "miappf-2d9c0" || !plan.simulation || plan.teams.length !== 16 || plan.matches.length !== 72 || plan.polls.length !== 16 || plan.favorites.length !== 100) throw new Error("Plan inválido.");
if (!isEmulator && Date.now() - fs.statSync(planFile).mtimeMs > 60 * 60 * 1000) throw new Error("El plan ya no está actualizado. Volvé a ejecutar scripts/preparar-liga-prueba.cjs.");

async function snapshotTree(ref, output) {
  const snap = await ref.get();
  if (snap.exists) output.push({ path: ref.path, data: snap.data() });
  for (const sub of await ref.listCollections()) {
    const docs = await sub.get();
    for (const doc of docs.docs) await snapshotTree(doc.ref, output);
  }
}
async function main() {
  const [teams, players, matches, polls, calendars, favorites, fixtureCalendars] = await Promise.all(["teams", "players", "matches", "votacion", "pollCalendars", "teamFavorites", "fixtureCalendars"].map(name => db.collection(name).get()));
  if (!isEmulator && (teams.size !== plan.existingCounts.teams || players.size !== plan.existingCounts.players || matches.size !== plan.existingCounts.matches || polls.size !== plan.existingCounts.polls)) {
    throw new Error("Los datos cambiaron desde que se preparó el plan. Generá uno nuevo antes de continuar.");
  }
  const pollDocs = [];
  for (const poll of polls.docs) {
    const children = await poll.ref.listCollections();
    for (const child of children) {
      if (child.id !== "votes") throw new Error(`La votación ${poll.id} tiene datos adicionales; no se eliminará automáticamente.`);
      const votes = await child.get();
      pollDocs.push(...votes.docs.map(d => d.ref));
    }
    pollDocs.push(poll.ref);
  }
  console.log(JSON.stringify({ teams: plan.teams.length, newPlayers: plan.newPlayers.length, updatedPlayers: plan.existingPlayerUpdates.length, oldMatches: matches.size, oldPolls: polls.size, newMatches: plan.matches.length, newPolls: plan.polls.length, fakeVotes: plan.votes.length, fakeFavorites: plan.favorites.length }));
  if (!apply) { console.log("Vista previa: no se realizaron cambios."); return; }

  // Respaldo local antes de cualquier modificación; incluye votos anidados.
  const backup = { projectId, savedAt: new Date().toISOString(), documents: [] };
  for (const snap of [teams, players, matches, polls, calendars, favorites, fixtureCalendars]) for (const doc of snap.docs) await snapshotTree(doc.ref, backup.documents);
  const backupDir = path.resolve(".expo/firebase-backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const backupPath = path.join(backupDir, `antes-liga-${Date.now()}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2), { flag: "wx", mode: 0o600 });
  console.log(`Respaldo guardado en ${backupPath}`);

  const operations = [];
  for (const ref of pollDocs) operations.push({ type: "delete", ref });
  for (const doc of matches.docs) operations.push({ type: "delete", ref: doc.ref });
  for (const doc of calendars.docs) operations.push({ type: "delete", ref: doc.ref });
  for (const doc of fixtureCalendars.docs) operations.push({ type: "delete", ref: doc.ref });
  for (const team of plan.teams) operations.push({ type: "set", ref: db.doc(`teams/${team.id}`), data: { name: team.name, divisionId: team.divisionId }, merge: true });
  for (const player of plan.existingPlayerUpdates) operations.push({ type: "update", ref: db.doc(`players/${player.id}`), data: { divisionId: player.divisionId } });
  for (const player of plan.newPlayers) { const { id, ...data } = player; operations.push({ type: "set", ref: db.doc(`players/${id}`), data }); }
  for (const match of plan.matches) { const { id, hasResult, ...data } = match; operations.push({ type: "set", ref: db.doc(`matches/${id}`), data }); }
  const now = Date.now();
  for (const poll of plan.polls) {
    const { id, abreIso, cierraIso, ...data } = poll;
    // Horarios reales relativos a la ejecución para que la fecha 8 quede abierta siete días.
    const end = data.abierto ? now + 7 * 86400000 : now - (8 - data.fechaNumero) * 7 * 86400000;
    const start = data.abierto ? now - 3600000 : end - 2 * 86400000;
    const fields = { ...data, abre: Timestamp.fromMillis(start), cierra: Timestamp.fromMillis(end) };
    if (!data.abierto) fields.cerradoEn = Timestamp.fromMillis(end);
    operations.push({ type: "set", ref: db.doc(`votacion/${id}`), data: fields });
    if (data.abierto) operations.push({ type: "set", ref: db.doc(`pollCalendars/${data.divisionId}`), data: { slots: [{ id, start: fields.abre, end: fields.cierra }] } });
  }
  for (const vote of plan.votes) { const { pollId, id, ...data } = vote; operations.push({ type: "set", ref: db.doc(`votacion/${pollId}/votes/${id}`), data: { ...data, usuarioId: id, createdAt: Timestamp.now() } }); }
  for (const favorite of plan.favorites) {
    const { teamId, userId, divisionId, simulated } = favorite;
    operations.push({ type: "set", ref: db.doc(`teamFavorites/${teamId}/votes/${userId}`), data: { userId, teamId, divisionId, simulated, createdAt: Timestamp.now() } });
    operations.push({ type: "set", ref: db.doc(`favoriteSelections/${userId}`), data: { teamId, divisionId, simulated } });
  }
  for (let i = 0; i < operations.length; i += 350) {
    const batch = db.batch();
    for (const op of operations.slice(i, i + 350)) {
      if (op.type === "delete") batch.delete(op.ref);
      else if (op.type === "update") batch.update(op.ref, op.data);
      else if (op.merge) batch.set(op.ref, op.data, { merge: true });
      else batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
  console.log("Datos aplicados. Conservá el respaldo; los perfiles y las cuentas no se modificaron.");
}
main().then(() => process.exit(0)).catch(error => { console.error("No se completó la carga:", error.code || error.message); process.exit(1); });
