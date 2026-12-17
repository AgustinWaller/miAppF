import { APP_COLORS } from "../theme/colors";
import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";

export default function InstallAppButton({ compact = false }) {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const update = () => setAvailable(!(window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone));
    update();
    window.addEventListener("futbolinstallavailable", update);
    window.addEventListener("appinstalled", update);
    return () => {
      window.removeEventListener("futbolinstallavailable", update);
      window.removeEventListener("appinstalled", update);
    };
  }, []);
  if (Platform.OS !== "web" || !available) return null;
  const install = async () => {
    const prompt = window.futbolInstallPrompt;
    if (prompt) {
      window.futbolInstallPrompt = null;
      await prompt.prompt();
      return;
    }
    const isApple = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    window.alert(isApple
      ? "En Safari, tocá Compartir y elegí Agregar a pantalla de inicio."
      : "Abrí el menú del navegador y elegí Instalar aplicación o Agregar a pantalla principal.");
  };
  return <Pressable accessibilityRole="button" onPress={install} style={compact ? styles.compact : styles.button}>
    <Text style={compact ? styles.compactText : styles.text}>Instalar en este celular</Text>
  </Pressable>;
}
const styles = StyleSheet.create({
  button: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 12 },
  text: { color: "#fff", fontSize: 14, fontWeight: "700", textDecorationLine: "underline" },
  compact: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 12 },
  compactText: { color: APP_COLORS.campo, fontSize: 14, fontWeight: "800" },
});
