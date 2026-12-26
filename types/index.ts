// =============================================
// TYPE & INTERFACE — Modul 1 Requirement
// =============================================

// Union type untuk status laporan
export type ReportStatus = "pending" | "in_progress" | "resolved" | "rejected";

// Union type untuk prioritas
export type ReportPriority = "rendah" | "sedang" | "tinggi";

// Union type untuk role user
export type UserRole = "mahasiswa" | "dosen" | "admin" | "teknisi";

// Interface User
export interface User {
  readonly id: string;
  name: string;
  nimNidn: string;
  email: string;
  noTelp?: string | null;
  pic: string;
  role: UserRole;
  createdAt: string;
}

// Baris tabel user_profiles: sumber role & status penangguhan akun
export interface UserProfile {
  readonly id: string;
  email: string | null;
  full_name: string;
  nim_nidn: string | null;
  prodi: string | null;
  role: UserRole;
  is_suspended: boolean;
  suspended_reason: string | null;
  suspended_at: string | null;
  created_at: string;
}

// Interface Category
export interface Category {
  readonly id: number;
  name: string;
  description?: string | null;
}

// Interface Location
export interface Location {
  readonly id: number;
  name: string;
  description?: string | null;
}

// =============================================
// MODUL 5 — Device Access
// =============================================

// Koordinat GPS yang diambil dari expo-location (LocationObject.coords)
export interface DeviceLocation {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

// Metadata file dari expo-document-picker (DocumentPickerAsset)
export interface ReportAttachment {
  name: string;
  size: number | null;
  mimeType: string | null;
  uri: string;
}

// Interface Report (main data)
export interface Report {
  readonly id: string;
  title: string;
  description: string;
  photoUrl?: string | null;
  gps?: DeviceLocation | null;
  attachment?: ReportAttachment | null;
  completionPhotoUrl?: string | null;
  status: ReportStatus;
  priority: ReportPriority;
  reporter?: User;
  technician?: User | null;
  category?: Category;
  location?: Location;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

// Interface Feedback
export interface Feedback {
  readonly id: number;
  reportId: string;
  userId: string;
  comment: string;
  rating: number; // 1-5
  createdAt: string;
}

// Interface untuk Dashboard Stats
export interface DashboardStats {
  total: number;
  aktif: number;
  selesai: number;
  ditolak: number;
}

// Interface untuk menu item di home
export interface MenuItem {
  readonly id: number;
  title: string;
  icon: string;
  color: string;
  route: string;
}

// =============================================
// MODUL 3 — Interface untuk response External API
// Generic <T>: tipe isi "data" bisa diganti-ganti (di sini Report[])
// =============================================
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
}

// =============================================
// MODUL 3 — Interface untuk respons API cuaca (Open-Meteo)
// =============================================

// Komponen cuaca yang dikembalikan oleh Open-Meteo
export interface WeatherCurrent {
  time: string;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature: number;
}

// Response utama dari API cuaca
export interface WeatherResponse {
  latitude: number;
  longitude: number;
  current: WeatherCurrent;
}