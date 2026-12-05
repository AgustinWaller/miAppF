import { Platform, Share } from "react-native";

export async function shareContent({ title, message, url }) {
  if (Platform.OS !== "web") return Share.share({ title, message, ...(url ? { url } : {}) });
  const text = [message, url].filter(Boolean).join("\n");
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text });
    } catch (error) {
      if (error.name !== "AbortError") throw error;
    }
    return;
  }
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      window.alert("Texto copiado. Podés pegarlo donde quieras compartirlo.");
      return;
    } catch {
      // El navegador puede bloquear el portapapeles; ofrecer una copia manual.
    }
  }
  window.prompt("Copiá este texto para compartirlo", text);
}
