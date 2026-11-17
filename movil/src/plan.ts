// Lógica pura del formulario Planear. Misma forma JSON que `ruta2027_plan` de la web (index.html: PLAN_DEF / savePlan).
export type Plan = {
  excl: string[];
  lv: boolean[];
  lvErr: string[];
  monto: string;
  moneda: "ARS" | "USD";
  modo: "max" | "aprox";
  transporte: "auto" | "micro" | "avion";
  horas: number;
  personas: number | string;
  paises: string[];
  zonas: string[];
  foco: string | null;
  prm: null;
  destino: string;
  salida: string;
  desde: string;
  hasta: string;
  mes: number;
  ops: null;
  nivel: number;
  err: string;
};

export const PAISES = ["Argentina", "Chile", "Uruguay", "Brasil", "Paraguay", "Bolivia", "Más lejos"];
export const AR_REG = ["Patagonia", "Cuyo", "Noroeste", "Centro", "Litoral", "Costa Atlántica", "Buenos Aires"];
export const HORAS = [4, 5, 6, 7, 8, 9, 10];
export const FINDES: [string, string, string][] = [
  ["2027-01-01", "2027-01-03", "Año Nuevo"], ["2027-02-06", "2027-02-09", "Carnaval"], ["2027-03-24", "2027-03-28", "Semana Santa"],
  ["2027-04-02", "2027-04-04", "Malvinas"], ["2027-06-19", "2027-06-21", "Belgrano y Güemes"], ["2027-07-09", "2027-07-11", "9 de Julio"],
  ["2027-08-14", "2027-08-16", "San Martín"], ["2027-10-09", "2027-10-11", "Diversidad Cultural"], ["2027-11-20", "2027-11-22", "Soberanía (a confirmar)"],
];

export function planPorDefecto(): Plan {
  return {
    excl: [], lv: [false, false, false], lvErr: [], monto: "", moneda: "ARS", modo: "max", transporte: "auto", horas: 7,
    personas: 2, paises: ["Argentina"], zonas: [], foco: null, prm: null, destino: "", salida: "", desde: "", hasta: "",
    mes: 0, ops: null, nivel: 0, err: "",
  };
}

const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const nights = (a: string, b: string) => (a && b ? Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5) : 0);
export const money = (v: number | string, c: string) => `${c} ${Math.round(Number(v) || 0).toLocaleString("es-AR")}`;

export function perTxt(P: Pick<Plan, "monto" | "moneda" | "personas" | "desde" | "hasta">): string {
  const monto = Number(P.monto), pers = Number(P.personas) || 1, n = nights(P.desde, P.hasta);
  if (!monto) return "";
  return money(monto, P.moneda) + (pers > 1 ? `, ${money(monto / pers, P.moneda)} por persona` : "") + (n ? `, ${money(monto / n, P.moneda)} por noche` : "");
}

export function validar(P: Plan): string[] {
  const e: string[] = [];
  if (!(Number(P.monto) > 0)) e.push("Poné cuánto querés gastar.");
  if (!P.salida.trim()) e.push("Poné desde dónde salen.");
  if (!P.desde || !P.hasta) e.push("Elegí un finde largo.");
  if (!(Number(P.personas) >= 1)) e.push("Las personas deben ser al menos 1.");
  return e;
}

// Normaliza lo escrito en un campo numérico: solo dígitos.
export const soloDigitos = (s: string) => s.replace(/\D/g, "");

// Forma exacta que guarda savePlan(): todo menos `loading`. Personas y horas como número.
export function planAJson(P: Plan): string {
  return JSON.stringify({ ...P, personas: Math.max(1, Math.min(20, Math.round(Number(P.personas)) || 1)), horas: Number(P.horas) });
}

// JS que corre antes de cargar index.html. JSON.stringify doble: literal JS seguro (sin inyección).
export function jsInyectar(json: string): string {
  return `try{localStorage.setItem("ruta2027_plan",${JSON.stringify(json)});}catch(e){}true;`;
}
