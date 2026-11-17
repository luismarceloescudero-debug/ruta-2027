// Versión web (vista previa con `expo export --platform web`): react-native-webview no corre en el navegador,
// así que se muestra el sitio en un iframe. En Android/iOS se usa src/Web.tsx.
const SITIO = "https://ruta-2027.mescudero.workers.dev";

export type WebRef = unknown;

export default function Web(_: { webRef: { current: WebRef | null }; onMessage: (data: string) => void }) {
  return <iframe src={SITIO} title="Ruta 2027" style={{ border: 0, width: "100%", height: "100%", background: "#0B1426" }} />;
}
