import React, {useState} from "react";
import {View,Text,TextInput,Pressable,Platform} from "react-native";
import {multiFactor,TotpMultiFactorGenerator} from "firebase/auth";

export default function SecondFactor({user}) {
  const [secret,setSecret]=useState(null);
  const [code,setCode]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  if (Platform.OS!=="web" || process.env.EXPO_PUBLIC_ENABLE_TOTP!=="true") return null;
  const factors=multiFactor(user);
  if (factors.enrolledFactors.some(f=>f.factorId==="totp")) return <Text>Autenticador activo</Text>;
  const submit=async()=>{
    setBusy(true);setMessage("");
    try {
      if (!secret) setSecret(await TotpMultiFactorGenerator.generateSecret(await factors.getSession()));
      else {
        await factors.enroll(TotpMultiFactorGenerator.assertionForEnrollment(secret,code),"Liga de Colonia");
        setSecret(null);setCode("");
      }
    } catch { setMessage("Revisá el código. Si el problema sigue, volvé a iniciar sesión e intentá de nuevo."); }
    finally {setBusy(false);}
  };
  return <View style={{gap:10,paddingVertical:12}}>
    {!!secret && <>
      <Text>Ingresá esta clave en tu autenticador y confirmá el código de seis dígitos. Mantené la clave en privado.</Text>
      <Text selectable>{secret.secretKey}</Text>
      <TextInput placeholder="Código" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode}/>
      <Pressable onPress={()=>{setSecret(null);setCode("");}}><Text>Cancelar</Text></Pressable>
    </>}
    {!!message && <Text>{message}</Text>}
    <Pressable disabled={busy} onPress={submit}><Text style={{fontWeight:"800",color:"#205294"}}>{secret?"Confirmar código":"Activar doble verificación"}</Text></Pressable>
  </View>;
}
