import { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AR_REG, FINDES, HORAS, PAISES, planAJson, planPorDefecto, perTxt, soloDigitos, validar, type Plan } from "./plan";

const CLAVE = "ruta2027_plan";
const dia = (s: string) => { const [y, m, d] = s.split("-").map(Number); return `${["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][new Date(y, m - 1, d).getDay()]} ${d}/${m}`; };

function Chip({ t, on, onPress }: { t: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={({ pressed }) => [s.chip, (on || pressed) && s.chipOn]}>
      {({ pressed }) => <Text style={[s.chipT, (on || pressed) && s.chipTOn]}>{t}</Text>}
    </Pressable>
  );
}

export default function Planear({ onVer }: { onVer: (json: string) => void }) {
  const [P, setP] = useState<Plan>(planPorDefecto);
  const [errs, setErrs] = useState<string[]>([]);
  const set = (c: Partial<Plan>) => { setP((p) => ({ ...p, ...c })); setErrs([]); };

  useEffect(() => {
    AsyncStorage.getItem(CLAVE).then((v) => {
      if (!v) return;
      try { setP({ ...planPorDefecto(), ...JSON.parse(v), ops: null }); } catch {}
    }).catch(() => {});
  }, []);

  const per = useMemo(() => perTxt(P), [P]);
  const alt = (lista: string[], x: string) => (lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x]);

  const ver = () => {
    const e = validar(P);
    setErrs(e);
    if (e.length) return;
    const json = planAJson(P);
    AsyncStorage.setItem(CLAVE, json).catch(() => {});
    onVer(json);
  };

  return (
    <KeyboardAvoidingView style={s.raiz} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <Text style={s.h1}>Armá tu escapada</Text>

        <View style={s.card}>
          <Text style={s.h2}>¿Cuánto querés gastar?</Text>
          <Text style={s.sub}>Total del viaje para todos: traslados, alojamiento, comidas y actividades.</Text>
          <View style={s.fila}>
            <Chip t="Tope máximo" on={P.modo === "max"} onPress={() => set({ modo: "max" })} />
            <Chip t="Aproximado" on={P.modo === "aprox"} onPress={() => set({ modo: "aprox" })} />
          </View>
          <View style={s.fila}>
            <TextInput style={[s.campo, { flex: 1 }]} keyboardType="numeric" inputMode="numeric" placeholder="Ej: 800000"
              placeholderTextColor="#9CC4F0" value={P.monto} onChangeText={(t) => set({ monto: soloDigitos(t) })} accessibilityLabel="Presupuesto" />
            <Chip t="ARS" on={P.moneda === "ARS"} onPress={() => set({ moneda: "ARS" })} />
            <Chip t="USD" on={P.moneda === "USD"} onPress={() => set({ moneda: "USD" })} />
          </View>
          <Text style={s.hint}>{per || " "}</Text>

          <Text style={s.label}>Personas</Text>
          <TextInput style={s.campo} keyboardType="numeric" inputMode="numeric" value={String(P.personas)}
            onChangeText={(t) => set({ personas: soloDigitos(t) })} accessibilityLabel="Personas" />
          <Text style={s.label}>Salen desde</Text>
          <TextInput style={s.campo} placeholder="Ej: Mendoza" placeholderTextColor="#9CC4F0" value={P.salida}
            onChangeText={(t) => set({ salida: t })} accessibilityLabel="Salen desde" />

          <Text style={s.label}>Viajan en</Text>
          <View style={s.fila}>
            {([["auto", "Auto"], ["micro", "Micro"], ["avion", "Avión"]] as const).map(([v, t]) => (
              <Chip key={v} t={t} on={P.transporte === v} onPress={() => set({ transporte: v })} />
            ))}
          </View>
          {P.transporte === "auto" && (
            <>
              <Text style={s.label}>Manejo máximo por día</Text>
              <View style={s.fila}>{HORAS.map((h) => <Chip key={h} t={`${h} h`} on={P.horas === h} onPress={() => set({ horas: h })} />)}</View>
            </>
          )}

          <Text style={s.label}>Países limítrofes y más</Text>
          <View style={s.fila}>
            {PAISES.map((pa) => (
              <Chip key={pa} t={pa === "Más lejos" ? "Más lejos (Europa, Caribe…)" : pa} on={P.paises.includes(pa)}
                onPress={() => set({ paises: alt(P.paises, pa), zonas: pa === "Argentina" ? [] : P.zonas })} />
            ))}
          </View>
          {P.paises.includes("Argentina") && (
            <>
              <Text style={s.label}>Zonas de Argentina</Text>
              <View style={s.fila}>
                {AR_REG.map((r) => <Chip key={r} t={r} on={P.zonas.includes("Argentina|" + r)} onPress={() => set({ zonas: alt(P.zonas, "Argentina|" + r) })} />)}
              </View>
              <Text style={s.hint}>Sin zonas marcadas, busca en todo el país.</Text>
            </>
          )}
        </View>

        <View style={s.card}>
          <Text style={s.h2}>¿Cuándo?</Text>
          <Text style={s.sub}>Fines de semana largos de 2027 según la ley de feriados. Faltan confirmar los días turísticos.</Text>
          <View style={s.fila}>
            {FINDES.map(([a, b, nm]) => (
              <Chip key={a} t={`${nm}\n${dia(a)} al ${dia(b)}`} on={P.desde === a && P.hasta === b} onPress={() => set({ desde: a, hasta: b })} />
            ))}
          </View>
        </View>

        {errs.map((e) => <Text key={e} style={s.err} accessibilityLiveRegion="polite">{e}</Text>)}
        <Text style={s.hint}>Los 3 presupuestos se arman en la pestaña App: ahí tocá "Ver 3 presupuestos".</Text>
      </ScrollView>
      <View style={s.pie}>
        <Pressable onPress={ver} accessibilityRole="button" style={({ pressed }) => [s.ir, pressed && s.irOn]}>
          <Text style={s.irT}>Ver 3 presupuestos</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: "#0B1426" },
  scroll: { padding: 16, paddingBottom: 24 },
  h1: { color: "#FFE9B0", fontSize: 24, fontWeight: "700", marginBottom: 12 },
  card: { backgroundColor: "#16233F", borderRadius: 14, padding: 16, marginBottom: 14 },
  h2: { color: "#FFE9B0", fontSize: 18, fontWeight: "600" },
  sub: { color: "#9CC4F0", fontSize: 14, marginTop: 4, marginBottom: 10 },
  label: { color: "#9CC4F0", fontSize: 14, marginTop: 12, marginBottom: 6 },
  hint: { color: "#2DD4BF", fontSize: 14, marginTop: 6 },
  fila: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  campo: { minHeight: 48, backgroundColor: "#0B1426", color: "#FFE9B0", borderRadius: 10, borderWidth: 1, borderColor: "#2A3D63", paddingHorizontal: 12, fontSize: 16 },
  chip: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 22, borderWidth: 1, borderColor: "#2A3D63", justifyContent: "center", alignItems: "center", backgroundColor: "#0B1426" },
  chipOn: { backgroundColor: "#FFC857", borderColor: "#FFC857" },
  chipT: { color: "#FFE9B0", fontSize: 14, textAlign: "center" },
  chipTOn: { color: "#0B1426", fontWeight: "700" },
  err: { color: "#FFC857", fontSize: 14, marginBottom: 4 },
  pie: { padding: 12, backgroundColor: "#0B1426", borderTopWidth: 1, borderTopColor: "#243556" },
  ir: { minHeight: 52, borderRadius: 14, backgroundColor: "#FFC857", alignItems: "center", justifyContent: "center" },
  irOn: { backgroundColor: "#2DD4BF" },
  irT: { color: "#0B1426", fontSize: 17, fontWeight: "700" },
});
