import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Haptics from "expo-haptics";
import Svg, { Circle, Path } from "react-native-svg";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import Web, { type WebRef } from "./src/Web";
import { PESTANAS, jsIrA, parseMensaje, type PestanaId } from "./src/pestanas";

const FONDO = "#0B1426";
const BARRA = "#16233F";
const BORDE = "#24365C";
const ACTIVO = "#FFC857";
const TEXTO_ACTIVO = "#172033";
const INACTIVO = "#9CC4F0";

function Barra({ activa, onIr }: { activa: PestanaId; onIr: (id: PestanaId) => void }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.barra, { paddingBottom: bottom }]} accessibilityRole="tablist">
      {PESTANAS.map((p) => {
        const on = p.id === activa;
        const color = on ? TEXTO_ACTIVO : INACTIVO;
        return (
          <Pressable
            key={p.id}
            onPress={() => onIr(p.id)}
            accessibilityRole="tab"
            accessibilityLabel={p.titulo}
            accessibilityState={{ selected: on }}
            style={styles.tab}
          >
            <View style={[styles.pildora, on && { backgroundColor: ACTIVO }]}>
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <Path d={p.d} />
                {p.c && <Circle cx={p.c[0]} cy={p.c[1]} r={p.c[2]} />}
              </Svg>
              <Text style={[styles.texto, { color }]}>{p.titulo}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function Pantalla() {
  const web = useRef<WebRef | null>(null);
  const [activa, setActiva] = useState<PestanaId>("planear");
  const insets = useSafeAreaInsets();

  const ir = useCallback((id: PestanaId) => {
    const js = jsIrA(id);
    if (!js) return;
    setActiva(id);
    (web.current as { injectJavaScript?: (s: string) => void } | null)?.injectJavaScript?.(js);
    Haptics.selectionAsync().catch(() => {});
  }, []);

  const onMessage = useCallback((data: string) => {
    const id = parseMensaje(data);
    if (id) setActiva(id);
  }, []);

  return (
    <View style={[styles.raiz, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <StatusBar style="light" />
      <View style={styles.cuerpo}>
        <Web webRef={web} onMessage={onMessage} />
      </View>
      <Barra activa={activa} onIr={ir} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Pantalla />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: FONDO },
  cuerpo: { flex: 1 },
  barra: { flexDirection: "row", backgroundColor: BARRA, borderTopWidth: 1, borderTopColor: BORDE },
  tab: { flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", paddingVertical: 4 },
  pildora: { minWidth: 62, alignItems: "center", justifyContent: "center", paddingHorizontal: 8, paddingVertical: 6, borderRadius: 14, gap: 2 },
  texto: { fontSize: 11, fontWeight: "700" },
});
