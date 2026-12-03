import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { WebView, type WebViewNavigation } from "react-native-webview";
import { destino } from "./destino";
import { JS_ANTES, JS_SINCRONIA } from "./pestanas";

export type WebRef = ComponentRef<typeof WebView>;

const SITIO = "https://ruta-2027.mescudero.workers.dev";
const FONDO = "#0B1426";

function abrirAfuera(url: string) {
  const d = destino(url, SITIO);
  if (d === "sistema" || d === "app") Linking.openURL(url).catch(() => {});
  else if (d === "navegador") WebBrowser.openBrowserAsync(url).catch(() => {});
}

export default function Web({ webRef, onMessage }: { webRef: RefObject<WebRef | null>; onMessage: (data: string) => void }) {
  const web = webRef;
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
  }, [web]);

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
    <View style={styles.raiz}>
        <WebView
          ref={web}
          source={{ uri: SITIO }}
          injectedJavaScriptBeforeContentLoaded={JS_ANTES}
          injectedJavaScript={JS_SINCRONIA}
          onMessage={(e: { nativeEvent: { data: string } }) => onMessage(e.nativeEvent.data)}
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
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: FONDO },
  web: { flex: 1, backgroundColor: FONDO },
  oculto: { opacity: 0 },
  error: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: FONDO, alignItems: "center", justifyContent: "center", padding: 24 },
  titulo: { color: "#FFE9B0", fontSize: 20, fontWeight: "600", marginBottom: 8, textAlign: "center" },
  texto: { color: "#9CC4F0", fontSize: 15, marginBottom: 24, textAlign: "center" },
  boton: { backgroundColor: "#FFE9B0", paddingHorizontal: 28, paddingVertical: 12, borderRadius: 10 },
  botonTexto: { color: FONDO, fontSize: 16, fontWeight: "600" },
});
