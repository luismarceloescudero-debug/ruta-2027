import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView, type WebViewNavigation } from "react-native-webview";
import { destino } from "./src/destino";

const SITIO = "https://ruta-2027.mescudero.workers.dev";
const FONDO = "#0B1426";

function abrirAfuera(url: string) {
  if (destino(url, SITIO) === "sistema") Linking.openURL(url).catch(() => {});
  else WebBrowser.openBrowserAsync(url).catch(() => {});
}

export default function App() {
  const web = useRef<ComponentRef<typeof WebView>>(null);
  const puedeVolver = useRef(false);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!puedeVolver.current) return false;
      web.current?.goBack();
      return true;
    });
    return () => sub.remove();
  }, []);

  const permitir = useCallback((req: { url: string }) => {
    if (destino(req.url, SITIO) === "adentro") return true;
    abrirAfuera(req.url);
    return false;
  }, []);

  const onNav = useCallback((n: WebViewNavigation) => {
    puedeVolver.current = n.canGoBack;
  }, []);

  const reintentar = () => {
    setFallo(false);
    web.current?.reload();
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.raiz}>
        <StatusBar style="light" />
        <WebView
          ref={web}
          source={{ uri: SITIO }}
          style={[styles.web, fallo && styles.oculto]}
          containerStyle={styles.web}
          javaScriptEnabled
          domStorageEnabled
          pullToRefreshEnabled
          setSupportMultipleWindows={false}
          allowsBackForwardNavigationGestures
          onShouldStartLoadWithRequest={permitir}
          onNavigationStateChange={onNav}
          onLoadStart={() => setFallo(false)}
          onError={() => setFallo(true)}
          onHttpError={(e: { nativeEvent: { statusCode: number } }) => e.nativeEvent.statusCode >= 500 && setFallo(true)}
        />
        {fallo && (
          <View style={styles.error}>
            <Text style={styles.titulo}>No se pudo cargar Ruta 2027</Text>
            <Text style={styles.texto}>Revisá tu conexión a internet e intentá de nuevo.</Text>
            <Pressable style={styles.boton} onPress={reintentar} accessibilityRole="button">
              <Text style={styles.botonTexto}>Reintentar</Text>
            </Pressable>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: FONDO },
  web: { flex: 1, backgroundColor: FONDO },
  oculto: { opacity: 0 },
  error: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: FONDO, alignItems: "center", justifyContent: "center", padding: 24 },
  titulo: { color: "#fff", fontSize: 20, fontWeight: "600", marginBottom: 8, textAlign: "center" },
  texto: { color: "#B8C2D6", fontSize: 15, marginBottom: 24, textAlign: "center" },
  boton: { backgroundColor: "#fff", paddingHorizontal: 28, paddingVertical: 12, borderRadius: 10 },
  botonTexto: { color: FONDO, fontSize: 16, fontWeight: "600" },
});
