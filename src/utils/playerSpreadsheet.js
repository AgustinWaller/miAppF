import Papa from "papaparse";
import { readSheet } from "read-excel-file/universal";
import { strFromU8 } from "fflate";

const normalize = value => String(value || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export async function parsePlayerSpreadsheet(fileName, buffer) {
  const extension = String(fileName).toLowerCase().split(".").pop();
  let rows;
  if (extension === "xlsx") {
    rows = await readSheet(buffer);
  } else if (extension === "csv") {
    const text = strFromU8(new Uint8Array(buffer)).replace(/^\uFEFF/, "");
    const result = Papa.parse(text, { skipEmptyLines: "greedy" });
    if (result.errors.some(error => error.code !== "UndetectableDelimiter")) throw new Error("No pudimos leer el CSV. Revisá su formato.");
    rows = result.data;
  } else {
    throw new Error("Elegí una planilla .xlsx o un archivo .csv.");
  }
  if (!rows.length) throw new Error("La planilla está vacía.");
  const headers = rows[0].map(normalize);
  const full = headers.findIndex(name => ["nombre completo", "nombre y apellido", "jugador", "name"].includes(name));
  const first = headers.findIndex(name => ["nombre", "nombres"].includes(name));
  const last = headers.findIndex(name => ["apellido", "apellidos"].includes(name));
  if (full < 0 && first < 0) throw new Error("La primera fila debe contener Nombre y Apellido, o Nombre completo.");
  const names = rows.slice(1).map(row => {
    const parts = full >= 0 ? [row[full]] : [row[first], last >= 0 ? row[last] : ""];
    if (parts.some(value => value != null && typeof value !== "string")) throw new Error("Los nombres y apellidos deben ser texto.");
    return parts.filter(Boolean).join(" ").trim().replace(/\s+/g, " ");
  }).filter(Boolean);
  if (!names.length) throw new Error("No encontramos jugadores en la planilla.");
  if (names.length > 100) throw new Error("La planilla admite hasta 100 jugadores por carga.");
  if (names.some(name => name.length > 120)) throw new Error("Un nombre supera los 120 caracteres.");
  return names;
}
