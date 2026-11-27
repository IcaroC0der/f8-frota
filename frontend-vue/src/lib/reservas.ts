import type { LatLng, PhotoKey, RequestStatus } from "@/services/api";

/** Horário de funcionamento da reserva (a API valida o mesmo intervalo). */
export const OPEN_FROM = "07:00";
export const OPEN_TO = "19:00";
export const HOURS = Array.from({ length: 12 }, (_, i) => i + 7); // 07..18
export const HOUR_PX = 64;

export const PURPOSES = [
  "Visita a cliente",
  "Visita técnica em campo",
  "Reunião externa",
  "Entrega ou retirada de material",
  "Outra",
];

export const PHOTOS: { key: PhotoKey; title: string; hint: string }[] = [
  { key: "oleo", title: "Placa com a vareta de óleo", hint: "Vareta junto à placa, com a marca do óleo e a placa legíveis." },
  { key: "motor", title: "Motor", hint: "Capô aberto, com o motor inteiro na imagem." },
  { key: "arref", title: "Nível do líquido de arrefecimento", hint: "Reservatório com as marcas de nível. Não abra a tampa com o motor quente." },
  { key: "km", title: "Quilometragem", hint: "Painel com o número do hodômetro legível." },
];

export const STATUS_META: Record<RequestStatus, { label: string; tone: string }> = {
  aguardando: { label: "Aguardando veículo", tone: "bg-warning/10 text-warning border-warning/30" },
  definido: { label: "Veículo definido", tone: "bg-ink text-white border-ink" },
  em_uso: { label: "Em uso", tone: "bg-brand-500 text-ink border-brand-500" },
  devolvido: { label: "Devolvido", tone: "bg-success/10 text-success border-success/20" },
};

/** Mapa: sede ilustrativa (Goiânia) e cidades atalho. Ajuste para a realidade da operação. */
export const SEDE: LatLng = [-16.6869, -49.2648];
export const CIDADES: Record<string, LatLng> = {
  "Anápolis": [-16.3281, -48.9534],
  "Aparecida de Goiânia": [-16.8198, -49.2469],
  "Senador Canedo": [-16.7084, -49.0914],
  "Trindade": [-16.6517, -49.4927],
  "Goianira": [-16.4947, -49.427],
  "Inhumas": [-16.3611, -49.5001],
};
export const TILES_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
/** Servidor de demonstração do OSRM: sem garantia de disponibilidade. Em produção, aponte
 *  VITE_OSRM_URL para uma instância própria (ex.: https://osrm.suaempresa.com/route/v1/driving/). */
export const OSRM_URL: string =
  (import.meta as any).env?.VITE_OSRM_URL ?? "https://router.project-osrm.org/route/v1/driving/";

const pad = (n: number) => String(n).padStart(2, "0");
const isoLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const todayISO = () => isoLocal(new Date());
export const nowHM = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoLocal(d);
};
export const hh = (h: number) => `${pad(h)}:00`;
/** "08:00:00" -> "08:00" */
export const hm = (t: string) => t.slice(0, 5);
/** Quanto do dia (em horas decimais) corresponde a um horário "HH:MM". */
export const hoursOf = (t: string) => Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60;
export const isPast = (day: string, time: string) =>
  day < todayISO() || (day === todayISO() && time < nowHM());
/** Data e hora de um ISO naive da API ("2026-11-27T08:00:00"). */
export const dt = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}` : "—");

export const km1 = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Reduz a foto (lado maior 1280px, JPEG) antes de enviar, para poupar dados móveis. */
export function reduceImage(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível ler a imagem."));
    };
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(
        (b) =>
          b
            ? resolve(new File([b], `foto-${Date.now()}.jpg`, { type: "image/jpeg" }))
            : reject(new Error("Não foi possível processar a imagem.")),
        "image/jpeg",
        0.75,
      );
    };
    img.src = url;
  });
}

/** Limita os pontos da linha da rota guardada (a API aceita até 5000). */
export function thin(line: LatLng[], max = 1500): LatLng[] {
  if (line.length <= max) return line;
  const step = Math.ceil(line.length / max);
  return line.filter((_, i) => i % step === 0 || i === line.length - 1);
}
