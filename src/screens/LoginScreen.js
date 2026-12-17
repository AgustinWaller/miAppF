import { APP_COLORS } from "../theme/colors";
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Switch,
  Image,
  ScrollView,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { auth } from "../services/firebase";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import InstallAppButton from "../components/InstallAppButton";

const REMEMBERED_EMAIL_KEY = "app.rememberedEmail";

function loginError(error) {
  switch (error?.code) {
    case "auth/invalid-email": return "Revisá el formato del correo electrónico.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found": return "El correo o la contraseña son incorrectos.";
    case "auth/email-already-in-use": return "Ya existe una cuenta con ese correo. Iniciá sesión.";
    case "auth/weak-password": return "La contraseña debe tener al menos 6 caracteres.";
    case "auth/too-many-requests": return "Se hicieron demasiados intentos. Esperá unos minutos y probá de nuevo.";
    case "auth/network-request-failed": return "No pudimos conectarnos. Revisá tu conexión a internet.";
    case "auth/operation-not-allowed": return "El ingreso con correo todavía no está habilitado en Firebase.";
    default: return "No se pudo ingresar. Intentá de nuevo.";
  }
}

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [registerMode, setRegisterMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [rememberMe, setRememberMe] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(REMEMBERED_EMAIL_KEY)
      .then((saved) => {
        if (saved && mounted) {
          setEmail(saved);
          setRememberMe(true);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async () => {
    setLoading(true);
    setErrorMsg("");

    try {
      if (registerMode) {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }

      if (rememberMe && email) {
        await AsyncStorage.setItem(REMEMBERED_EMAIL_KEY, email);
      } else {
        await AsyncStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }
    } catch (err) {
      setErrorMsg(loginError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient
      colors={[APP_COLORS.azulProfundo, APP_COLORS.azulOscuro, APP_COLORS.azulMedio]}
      style={styles.background}
    >
      <View pointerEvents="none" style={styles.watermark}>
        <Image source={require("../../assets/escudo-liga-colonia.png")} resizeMode="contain" style={styles.watermarkImage} />
      </View>
      <ScrollView contentContainerStyle={styles.layout} keyboardShouldPersistTaps="handled">
        <View style={styles.container}>
          <View style={styles.brand}>
            <Image source={require("../../assets/escudo-liga-colonia.png")} resizeMode="contain" style={styles.crest} />
            <Text style={styles.leagueName}>Liga de Fútbol de Colonia</Text>
          </View>
          <Text accessibilityRole="header" style={styles.title}>{registerMode ? "Crear cuenta" : "Iniciar sesión"}</Text>

          {errorMsg ? <Text style={styles.error}>{errorMsg}</Text> : null}

          <TextInput
            placeholder="Email"
            placeholderTextColor={APP_COLORS.textoSecundario}
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
          />

          <TextInput
            placeholder="Contraseña"
            placeholderTextColor={APP_COLORS.textoSecundario}
            secureTextEntry
            style={styles.input}
            value={password}
            onChangeText={setPassword}
          />

          <View style={styles.rememberRow}>
            <Text style={styles.rememberText}>Recordar cuenta</Text>
            <Switch
              value={rememberMe}
              onValueChange={setRememberMe}
              thumbColor={APP_COLORS.blanco}
              trackColor={{ false: APP_COLORS.bordeOscuro, true: APP_COLORS.campo }}
            />
          </View>

          <TouchableOpacity style={styles.button} onPress={handleSubmit} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>
                {registerMode ? "Registrarse" : "Ingresar"}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setRegisterMode(!registerMode)}>
            <Text style={styles.toggle}>
              {registerMode
                ? "¿Ya tenés cuenta? Iniciar sesión"
                : "¿No tenés cuenta? Crear una"}
            </Text>
          </TouchableOpacity>
          <InstallAppButton compact />
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
  },
  watermark: { position: "absolute", right: 0, bottom: 0, width: 280, height: 310, opacity: 0.12, overflow: "hidden" },
  watermarkImage: { position: "absolute", right: -56, bottom: -68, width: 340, height: 370 },
  layout: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
  },
  container: {
    width: "100%",
    maxWidth: 430,
    padding: 24,
    borderRadius: 22,
    backgroundColor: APP_COLORS.blanco,
  },
  brand: { alignItems: "center", gap: 9, marginBottom: 18 },
  crest: { width: 63, height: 72 },
  leagueName: { color: APP_COLORS.azulOscuro, fontSize: 15, fontWeight: "800", textAlign: "center" },
  title: {
    fontSize: 26,
    color: APP_COLORS.texto,
    textAlign: "center",
    marginBottom: 18,
    fontWeight: "900",
  },
  input: {
    backgroundColor: APP_COLORS.fondo,
    borderColor: APP_COLORS.borde,
    borderWidth: 1,
    color: APP_COLORS.texto,
    minHeight: 48,
    paddingHorizontal: 13,
    borderRadius: 10,
    marginBottom: 10,
  },
  button: {
    backgroundColor: APP_COLORS.campo,
    padding: 13,
    borderRadius: 10,
    marginTop: 10,
  },
  buttonText: {
    color: APP_COLORS.blanco,
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center",
  },
  toggle: {
    color: APP_COLORS.campo,
    textAlign: "center",
    marginTop: 15,
    textDecorationLine: "underline",
  },
  rememberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
    marginTop: 4,
  },
  rememberText: {
    color: APP_COLORS.texto,
    fontWeight: "600",
  },
  error: {
    color: "#A32F2F",
    marginBottom: 10,
    textAlign: "center",
  },
});
