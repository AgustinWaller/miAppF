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
import { sendEmailVerification,sendPasswordResetEmail,signOut,getMultiFactorResolver,TotpMultiFactorGenerator, signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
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

export function VerifyScreen({navigation,onVerified}) {
  const [busy,setBusy] = useState(false);
  const [note,setNote] = useState("");
  const [sent,setSent] = useState(0);
  const run = async action => {
    if (busy) return;
    const user = auth.currentUser;
    if (!user) return;
    setBusy(true);
    try {
      if (action==="send") {
        if (Date.now()-sent<60000) return setNote("Esperá un minuto para solicitar otro correo.");
        auth.languageCode="es";
        await sendEmailVerification(user);
        setSent(Date.now());
        setNote("Correo enviado. Revisá también la carpeta de spam.");
      } else if (action==="verify") {
        await user.reload();
        if (!user.emailVerified) return setNote("Todavía falta abrir el enlace que llegó a tu correo.");
        await user.getIdToken(true);
        if (auth.currentUser?.uid===user.uid) onVerified();
      } else await signOut(auth);
    } catch { setNote("No se pudo completar. Revisá tu conexión y volvé a intentar en unos minutos."); }
    finally { setBusy(false); }
  };
  return <LinearGradient colors={["#102f70","#4080cd"]} style={styles.background}>
    <ScrollView contentContainerStyle={styles.layout}>
      <View style={styles.container}>
        <Text style={styles.title}>Verificá tu correo</Text>
        <Text style={styles.rememberText}>Pedí el enlace para {auth.currentUser?.email}. Abrilo y volvé acá para activar la cuenta.</Text>
        {!!note && <Text accessibilityLiveRegion="polite" style={styles.notice}>{note}</Text>}
        <TouchableOpacity style={styles.button} disabled={busy} onPress={()=>run("send")}><Text style={styles.buttonText}>Enviar enlace</Text></TouchableOpacity>
        <TouchableOpacity disabled={busy} onPress={()=>run("verify")}><Text style={styles.toggle}>Ya verifiqué mi correo</Text></TouchableOpacity>
        <TouchableOpacity onPress={()=>navigation.navigate("Demo")}><Text style={styles.toggle}>Probar la demo</Text></TouchableOpacity>
        <TouchableOpacity disabled={busy} onPress={()=>run("exit")}><Text style={styles.toggle}>Cerrar sesión</Text></TouchableOpacity>
      </View>
    </ScrollView>
  </LinearGradient>;
}

export default function LoginScreen({navigation}) {
  const [note,setNote]=useState("");
  const [resolver,setResolver]=useState(null);
  const [code,setCode]=useState("");
  const [lastReset,setLastReset]=useState(0);
  const reset = async () => {
    if (loading) return;
    setErrorMsg("");setNote("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setErrorMsg("Escribí primero tu correo en el campo Email.");
    if (Date.now()-lastReset<60000) return setNote("Esperá un minuto para volver a solicitar el enlace.");
    setLoading(true);
    try {
      auth.languageCode="es";
      await sendPasswordResetEmail(auth,email.trim());
      setLastReset(Date.now());
      setNote("Si el correo está registrado, recibirás un enlace para cambiar la contraseña. Revisá también el spam.");
    } catch { setErrorMsg("No pudimos solicitar el enlace. Revisá el correo e intentá en unos minutos."); }
    finally { setLoading(false); }
  };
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
      setNote("");
      if (resolver) {
        const factor=resolver.hints.find(h=>h.factorId==="totp");
        await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(factor.uid,code));
      } else if (registerMode) {
        if(password.length<10) return setErrorMsg("Usá al menos 10 caracteres para crear tu contraseña.");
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
      if (err?.code==="auth/multi-factor-auth-required") {
        const next=getMultiFactorResolver(auth,err);
        if (next.hints.some(h=>h.factorId==="totp")) setResolver(next);
        else setErrorMsg("Tu método de verificación no está disponible en esta versión.");
      } else setErrorMsg(resolver ? "El código no es válido o venció. Intentá de nuevo." : loginError(err));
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

          {!!note && <Text accessibilityLiveRegion="polite" style={styles.notice}>{note}</Text>}
          {resolver ? <TextInput value={code} onChangeText={setCode} style={styles.input} placeholder="Código del autenticador" maxLength={6} keyboardType="number-pad"/> : <>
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

          </>}
          <TouchableOpacity style={styles.button} onPress={handleSubmit} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>
                {resolver ? "Confirmar código" : registerMode ? "Registrarse" : "Ingresar"}
              </Text>
            )}
          </TouchableOpacity>

          {resolver ? <TouchableOpacity onPress={()=>{setResolver(null);setCode("");setErrorMsg("");}}><Text style={styles.toggle}>Cancelar</Text></TouchableOpacity> : <>
          {!registerMode && <TouchableOpacity disabled={loading} onPress={reset}><Text style={styles.toggle}>Olvidé mi contraseña</Text></TouchableOpacity>}
          <TouchableOpacity onPress={() => {setRegisterMode(!registerMode);setErrorMsg("");setNote("");}}>
            <Text style={styles.toggle}>
              {registerMode
                ? "¿Ya tenés cuenta? Iniciar sesión"
                : "¿No tenés cuenta? Crear una"}
            </Text>
          </TouchableOpacity>
          </>}
          <TouchableOpacity accessibilityRole="button" style={styles.demo} onPress={()=>navigation.navigate("Demo")}><Text style={{color:"#164285",fontWeight:"800"}}>Probar demo sin cuenta</Text></TouchableOpacity>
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
  demo:{backgroundColor:"#E2EFFF",padding:13,alignItems:"center",marginTop:18,borderRadius:12},
  notice:{color:"#154982",marginBottom:10,marginTop:8,lineHeight:19},
  error: {
    color: "#A32F2F",
    marginBottom: 10,
    textAlign: "center",
  },
});
