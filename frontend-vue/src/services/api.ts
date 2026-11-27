/**
 * Serviço de API do Frota F8 — ponte entre o frontend Vue e o backend FastAPI.
 *
 * Configuração:
 *   Defina VITE_API_URL no .env do Vue (ex.: VITE_API_URL=http://localhost:8000/api/v1).
 *
 * Uso:
 *   import { auth, vehicles, fuelRecords } from "@/services/api";
 *   await auth.login(email, senha);
 *   const lista = await vehicles.list();
 *   await fuelRecords.create({ date: "2026-07-01", plate: "ABC1D23", ... });
 */
import axios, { type AxiosInstance } from "axios";

const BASE_URL =
  (import.meta as any).env?.VITE_API_URL ?? "http://localhost:8000/api/v1";

const TOKEN_KEY = "frota_f8_token";

export const http: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

// Injeta o Bearer token em toda requisição.
http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Em 401, limpa o token (o app pode redirecionar para o login).
http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
    }
    return Promise.reject(error);
  },
);

// ─────────────────────────────── Tipos ───────────────────────────────
export interface Base44Fields {
  id: string;
  legacy_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface VehicleCategory extends Base44Fields {
  name: string;
  description: string | null;
  is_active: boolean;
}

export interface Vehicle extends Base44Fields {
  plate: string;
  category_id: string;
  category_name: string;
  vehicle_model: string | null;
  chassis: string | null;
  renavan: string | null;
  year: string | null;
  company: string | null;
  driver: string | null;
  weight_class: "leve" | "pesado" | null;
  tracker: boolean;
  is_active: boolean;
}

export interface FuelCostType extends Base44Fields {
  cost_name: string;
  cost_type: string;
  is_active: boolean;
}

export interface FuelRecord extends Base44Fields {
  date: string;
  vehicle_id: string;
  fuel_cost_type_id: string;
  plate: string;
  vehicle_model: string | null;
  category_name: string | null;
  cost_name: string;
  cost_type: string;
  unit: "LT" | "UN";
  km: number | null;
  quantity: number;
  total_value: number;
  supplier: string | null;
  invoice_number: string | null;
  observation: string | null;
}

export interface MaintenanceClassification extends Base44Fields {
  name: string;
  is_active: boolean;
}

export interface MaintenanceCostType extends Base44Fields {
  classification: string;
  cost_group: string;
  cost_type: string;
  is_active: boolean;
}

export interface MaintenanceRecord extends Base44Fields {
  date: string;
  vehicle_id: string;
  classification_id: string;
  maintenance_cost_type_id: string | null;
  plate: string;
  vehicle_model: string | null;
  category_name: string | null;
  classification: string;
  cost_group: string;
  cost_type: string;
  km: number | null;
  total_value: number;
  supplier: string | null;
  invoice_number: string | null;
  attachment_url: string | null;
  observation: string | null;
}

export interface OperationalCost extends Base44Fields {
  name: string;
  description: string | null;
  is_active: boolean;
}

export interface OperationalCostRecord extends Base44Fields {
  date: string;
  operational_cost_id: string;
  vehicle_id: string | null;
  cost_name: string;
  plate: string | null;
  vehicle_model: string | null;
  category_name: string | null;
  km: number | null;
  total_value: number;
  supplier: string | null;
  invoice_number: string | null;
  attachment_url: string | null;
  observation: string | null;
}

export interface VehicleDocument extends Base44Fields {
  plate: string;
  vehicle_id: string | null;
  vehicle_model: string | null;
  category_name: string | null;
  doc_type: string;
  doc_name: string | null;
  due_date: string;
  amount: number | null;
  paid: boolean;
  payment_date: string | null;
  agency: string | null;
  recurrence: string | null;
  attachment_url: string | null;
  observation: string | null;
}

export interface BillingRecord extends Base44Fields {
  date: string;
  plate: string;
  vehicle_id: string | null;
  vehicle_model: string | null;
  category_name: string | null;
  km_rodado: number | null;
  num_viagens: number | null;
  qt_entregue: number | null;
  valor_frete: number | null;
  valor_faturado: number;
  daily_expenses: number | null;
  helper_name: string | null;
  km_inicial: number | null;
  km_final: number | null;
  tipo_carga: string | null;
  motorista: string | null;
  cliente: string | null;
  tipo_operacao: string | null;
  nota_numero: string | null;
  observation: string | null;
}

export interface Driver extends Base44Fields {
  name: string;
  cnh_number: string | null;
  cnh_category: string | null;
  cnh_expiry: string | null;
  is_active: boolean;
  observation: string | null;
}

export interface TrafficFine extends Base44Fields {
  plate: string;
  vehicle_id: string | null;
  driver_id: string | null;
  driver_name: string | null;
  fine_date: string;
  due_date: string;
  amount: number;
  description: string | null;
  paid: boolean;
  payment_date: string | null;
  attachment_url: string | null;
  observation: string | null;
}

export type TireStatus = "estoque" | "em_uso" | "descartado";
export type TireMovementType = "montagem" | "retirada" | "recapagem" | "troca_posicao";

export interface Tire extends Base44Fields {
  code: string;
  dot: string | null;
  brand: string | null;
  model: string | null;
  status: TireStatus;
  retread_count: number;
  vehicle_id: string | null;
  plate: string | null;
  position: string | null;
  observation: string | null;
  max_retreads: number;
  retread_alert: boolean;
}

export interface TireMovement extends Base44Fields {
  tire_id: string;
  date: string;
  movement_type: TireMovementType;
  vehicle_id: string | null;
  plate: string | null;
  position: string | null;
  km: number | null;
  reason: string | null;
  service: string | null;
  observation: string | null;
}

export type RequestStatus = "aguardando" | "definido" | "em_uso" | "devolvido";
export type PhotoKey = "oleo" | "motor" | "arref" | "km";
export type PhotoSet = Record<PhotoKey, string>;
export type LatLng = [number, number];

export interface RouteData {
  o: LatLng;
  p: LatLng[];
  line: LatLng[] | null;
  round_trip: boolean;
}

export interface VehicleRequest extends Base44Fields {
  requester_id: string;
  requester_name: string;
  use_date: string;
  start_time: string; // "HH:MM:SS"
  end_time: string;
  destination: string;
  purpose: string;
  notes: string | null;
  estimated_km: number | null;
  km_source: "rota" | "manual" | null;
  status: RequestStatus;
  vehicle_id: string | null;
  plate: string | null;
  vehicle_model: string | null;
  pickup_at: string | null;
  km_out: number | null;
  return_at: string | null;
  km_in: number | null;
  has_route: boolean;
  photos_pickup: PhotoSet | null;
  photos_return: PhotoSet | null;
}

export interface VehicleRequestDetail extends VehicleRequest {
  route: RouteData | null;
}

export interface Availability {
  date: string;
  reservable: number;
  busy: { vehicle_id: string; start_time: string; end_time: string }[];
}

export interface VehicleRequestCreate {
  use_date: string;
  start_time: string;
  end_time: string;
  destination: string;
  purpose: string;
  notes: string | null;
  estimated_km: number;
  km_source: "rota" | "manual";
  route: RouteData | null;
}

export interface StepPayload {
  km: number;
  date: string;
  time: string;
  photos: PhotoSet;
}

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  role: "admin" | "user";
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Token {
  access_token: string;
  token_type: string;
}

/** Payload de criação/edição = a entidade sem os campos gerenciados pelo servidor. */
export type Payload<T> = Partial<Omit<T, keyof Base44Fields>>;
export type ListParams = { skip?: number; limit?: number };

// ─────────────────────── CRUD genérico por recurso ───────────────────
function createResource<T>(path: string) {
  return {
    list: (params: ListParams = {}) =>
      http.get<T[]>(path, { params }).then((r) => r.data),
    get: (id: string) => http.get<T>(`${path}/${id}`).then((r) => r.data),
    create: (payload: Payload<T>) =>
      http.post<T>(path, payload).then((r) => r.data),
    update: (id: string, payload: Payload<T>) =>
      http.put<T>(`${path}/${id}`, payload).then((r) => r.data),
    remove: (id: string) => http.delete(`${path}/${id}`).then(() => undefined),
  };
}

// ───────────────────────────── Autenticação ──────────────────────────
export const auth = {
  async login(email: string, password: string): Promise<Token> {
    const { data } = await http.post<Token>("/auth/login/json", { email, password });
    localStorage.setItem(TOKEN_KEY, data.access_token);
    return data;
  },
  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
  },
  isAuthenticated(): boolean {
    return !!localStorage.getItem(TOKEN_KEY);
  },
  register: (payload: { email: string; password: string; full_name?: string }) =>
    http.post<User>("/auth/register", payload).then((r) => r.data),
  me: () => http.get<User>("/auth/me").then((r) => r.data),
  changePassword: (current_password: string, new_password: string) =>
    http
      .post("/auth/change-password", { current_password, new_password })
      .then((r) => r.data),
};

// ───────────────────────────── Recursos ──────────────────────────────
export const vehicleCategories = createResource<VehicleCategory>("/vehicle-categories");
export const vehicles = createResource<Vehicle>("/vehicles");
export const fuelCostTypes = createResource<FuelCostType>("/fuel-cost-types");
export const fuelRecords = createResource<FuelRecord>("/fuel-records");

export interface FuelBulkResult {
  created: number;
  skipped: number;
  errors: { index: number; plate?: string; reason: string }[];
}
/** Importação em massa de abastecimentos (planilha/PDF → /fuel-records/bulk). */
export const importFuelRecords = (records: any[]) =>
  http.post<FuelBulkResult>("/fuel-records/bulk", { records }).then((r) => r.data);
export const maintenanceClassifications = createResource<MaintenanceClassification>(
  "/maintenance-classifications",
);
export const maintenanceCostTypes = createResource<MaintenanceCostType>(
  "/maintenance-cost-types",
);
export const maintenanceRecords = createResource<MaintenanceRecord>("/maintenance-records");
export const operationalCosts = createResource<OperationalCost>("/operational-costs");
export const operationalCostRecords = createResource<OperationalCostRecord>(
  "/operational-cost-records",
);
export const vehicleDocuments = createResource<VehicleDocument>("/vehicle-documents");
export const billingRecords = createResource<BillingRecord>("/billing-records");
export const drivers = createResource<Driver>("/drivers");
export const trafficFines = createResource<TrafficFine>("/traffic-fines");
export const tires = createResource<Tire>("/tires");

/** Movimentações de pneu: só listar e criar (a API recalcula o estado do pneu). */
export const tireMovements = {
  list: (params: ListParams & { tire_id?: string } = {}) =>
    http.get<TireMovement[]>("/tire-movements", { params }).then((r) => r.data),
  create: (payload: Payload<TireMovement>) =>
    http.post<TireMovement>("/tire-movements", payload).then((r) => r.data),
};
/** Reservas de veículo: o fluxo (definir, retirar, devolver) é validado pela API. */
const VR = "/vehicle-requests";
export const vehicleRequests = {
  list: (params: ListParams = {}) =>
    http.get<VehicleRequest[]>(VR, { params }).then((r) => r.data),
  get: (id: string) => http.get<VehicleRequestDetail>(`${VR}/${id}`).then((r) => r.data),
  availability: (day: string) =>
    http.get<Availability>(`${VR}/availability`, { params: { day } }).then((r) => r.data),
  pendingByVehicle: (plate: string) =>
    http.get<VehicleRequestDetail>(`${VR}/by-vehicle/${encodeURIComponent(plate)}`).then((r) => r.data),
  create: (payload: VehicleRequestCreate) =>
    http.post<VehicleRequest>(VR, payload).then((r) => r.data),
  assign: (id: string, vehicle_id: string) =>
    http.put<VehicleRequest>(`${VR}/${id}/assign`, { vehicle_id }).then((r) => r.data),
  pickup: (id: string, payload: StepPayload) =>
    http.post<VehicleRequest>(`${VR}/${id}/pickup`, payload).then((r) => r.data),
  returnVehicle: (id: string, payload: StepPayload) =>
    http.post<VehicleRequest>(`${VR}/${id}/return`, payload).then((r) => r.data),
  remove: (id: string) => http.delete(`${VR}/${id}`).then(() => undefined),
};
export const users = createResource<User>("/users");

// ─────────── Atalhos nomeados (estilo pedido: getVehicles, etc.) ──────
export const getVehicles = vehicles.list;
export const getVehicle = vehicles.get;
export const createVehicle = vehicles.create;
export const updateVehicle = vehicles.update;
export const deleteVehicle = vehicles.remove;

export const getFuelRecords = fuelRecords.list;
export const createFuelRecord = fuelRecords.create;
export const updateFuelRecord = fuelRecords.update;
export const deleteFuelRecord = fuelRecords.remove;

export const getMaintenanceRecords = maintenanceRecords.list;
export const createMaintenanceRecord = maintenanceRecords.create;

export const getOperationalCostRecords = operationalCostRecords.list;
export const createOperationalCostRecord = operationalCostRecords.create;

export const getVehicleDocuments = vehicleDocuments.list;
export const createVehicleDocument = vehicleDocuments.create;
export const updateVehicleDocument = vehicleDocuments.update;
export const deleteVehicleDocument = vehicleDocuments.remove;

export const getBillingRecords = billingRecords.list;
export const createBillingRecord = billingRecords.create;
export const updateBillingRecord = billingRecords.update;
export const deleteBillingRecord = billingRecords.remove;

export async function uploadFile(file: File): Promise<{ url: string }> {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await http.post<{ url: string; pathname: string }>("/upload", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export default {
  http,
  auth,
  vehicleCategories,
  vehicles,
  fuelCostTypes,
  fuelRecords,
  maintenanceClassifications,
  maintenanceCostTypes,
  maintenanceRecords,
  operationalCosts,
  operationalCostRecords,
  vehicleDocuments,
  billingRecords,
  drivers,
  trafficFines,
  tires,
  tireMovements,
  users,
};
