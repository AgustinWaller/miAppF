// Por defecto solo informa. Con --apply actualiza equipos y planteles juntos.
// Ejecutar con GOOGLE_APPLICATION_CREDENTIALS apuntando a una credencial válida del proyecto.
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const projectId = "miappf-2d9c0";
const changes = [{ id: "progreso", from: "B", to: "A" }, { id: "barriosur", from: "A", to: "B" }];
initializeApp({ projectId, credential: applicationDefault() });
const db = getFirestore();
const apply = process.argv.includes("--apply");

async function main() {
  await db.runTransaction(async tx => {
    const refs = changes.map(c => db.collection("teams").doc(c.id));
    const queries = changes.map(c => db.collection("players").where("teamId", "==", c.id));
    const teamDocs = await Promise.all(refs.map(ref => tx.get(ref)));
    const squads = await Promise.all(queries.map(query => tx.get(query)));
    for (let i = 0; i < changes.length; i++) {
      const change = changes[i], team = teamDocs[i];
      if (!team.exists) throw new Error(`No existe el equipo ${change.id}.`);
      const current = team.get("divisionId") || "A";
      if (![change.from, change.to].includes(current)) throw new Error(`División inesperada en ${change.id}: ${current}`);
      for (const player of squads[i].docs) {
        const value = player.get("divisionId") || "A";
        if (![change.from, change.to].includes(value)) throw new Error(`División inesperada en jugador ${player.id}.`);
      }
    }
    for (let i = 0; i < changes.length; i++) {
      const change = changes[i];
      console.log(`${change.id}: ${teamDocs[i].get("divisionId")} → ${change.to}; jugadores: ${squads[i].size}`);
      if (apply) {
        tx.update(refs[i], { divisionId: change.to });
        for (const player of squads[i].docs) tx.update(player.ref, { divisionId: change.to });
      }
    }
  });
  console.log(apply ? "Equipos y jugadores actualizados. Los partidos históricos no se modificaron." : "Vista previa: no se realizaron cambios. Usá --apply para aplicar.");
}
main().catch(error => { console.error("No se pudo completar el cambio:", error.code || error.message); process.exitCode = 1; });
