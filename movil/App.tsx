import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import Planear from "./src/Planear";
import Web from "./src/Web";
import { jsInyectar } from "./src/plan";

type Pestana = "planear" | "app";

export default function App() {
  const [tab, setTab] = useState<Pestana>("planear");
  const [web, setWeb] = useState<{ n: number; js?: string }>({ n: 0 }); // WebView se crea al primer uso; n nuevo = recarga con el plan
  const [visitada, setVisitada] = useState(false);

  const verPresupuestos = useCallback((json: string) => {
    setWeb((w) => ({ n: w.n + 1, js: jsInyectar(json) }));
    setVisitada(true);
    setTab("app");
  }, []);

  const irApp = () => {
    setVisitada(true);
    setTab("app");
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.raiz} edges={["top", "left", "right", "bottom"]}>
        <StatusBar style="light" />
        <View style={styles.cuerpo}>
          <View style={[styles.cuerpo, tab !== "planear" && styles.oculto]}>
            <Planear onVer={verPresupuestos} />
          </View>
          {visitada && (
            <View style={[styles.cuerpo, tab !== "app" && styles.oculto]}>
              <Web key={web.n} activa={tab === "app"} js={web.js} />
            </View>
          )}
        </View>
        <View style={styles.barra} accessibilityRole="tablist">
          <Tab titulo="Planear" activa={tab === "planear"} onPress={() => setTab("planear")} />
          <Tab titulo="App" activa={tab === "app"} onPress={irApp} />
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Tab({ titulo, activa, onPress }: { titulo: string; activa: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: activa }}
      style={({ pressed }) => [styles.tab, (activa || pressed) && styles.tabActiva]}
    >
      <Text style={[styles.tabTexto, activa && styles.tabTextoActivo]}>{titulo}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: "#0B1426" },
  cuerpo: { flex: 1 },
  oculto: { display: "none" },
  barra: { flexDirection: "row", backgroundColor: "#16233F", borderTopWidth: 1, borderTopColor: "#243556" },
  tab: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", borderTopWidth: 3, borderTopColor: "transparent" },
  tabActiva: { borderTopColor: "#FFC857" },
  tabTexto: { color: "#9CC4F0", fontSize: 15, fontWeight: "600" },
  tabTextoActivo: { color: "#FFC857" },
});
