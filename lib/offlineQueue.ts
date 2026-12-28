// =============================================
// OFFLINE QUEUE — Antrean laporan yang dibuat tanpa koneksi
// Menyalin foto/lampiran ke folder permanen agar tidak hilang sebelum sinkron.
// =============================================

import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import type { User } from "@supabase/supabase-js";
import type { CreateReportInput } from "../functions/supabaseReports";
import type { PendingReport, PendingReportPayload } from "./offlineStorage";
import type { Report, UserRole } from "../types";

const OFFLINE_DIR_NAME = "silapor-offline";
const VALID_ROLES: UserRole[] = ["mahasiswa", "dosen", "admin", "teknisi"];

function resolveUserRole(rawRole: unknown): UserRole {
  if (typeof rawRole === "string" && VALID_ROLES.includes(rawRole as UserRole)) {
    return rawRole as UserRole;
  }
  return "mahasiswa";
}

// UUID v4 sederhana; memakai crypto.randomUUID jika tersedia (Hermes/Web modern)
export function generateUuid(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return cryptoObj.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function getFileExtension(uri: string, fallback: string): string {
  const match = uri.split("?")[0].match(/\.([a-zA-Z0-9]{1,8})$/);
  return match ? match[1].toLowerCase() : fallback;
}

/**
 * Salin file ke folder permanen aplikasi (Paths.document).
 * Jika gagal (mis. platform web / URI khusus), pakai URI asli.
 */
async function copyToPermanentStorage(
  uri: string,
  userId: string,
  prefix: string
): Promise<string> {
  if (Platform.OS === "web") return uri;

  try {
    const directory = new Directory(Paths.document, OFFLINE_DIR_NAME, userId);
    if (!directory.exists) {
      directory.create({ idempotent: true, intermediates: true });
    }

    const source = new File(uri);
    if (!source.exists) return uri;

    const extension = getFileExtension(uri, "bin");
    const random = Math.random().toString(36).slice(2, 8);
    const destination = new File(
      directory,
      `${prefix}-${Date.now()}-${random}.${extension}`
    );
    await source.copy(destination, { overwrite: true });
    return destination.uri;
  } catch (error) {
    console.warn("[SiLapor Offline] Gagal menyalin file ke penyimpanan permanen:", error);
    return uri;
  }
}

async function deletePermanentFile(uri: string | null | undefined): Promise<void> {
  if (!uri || Platform.OS === "web") return;
  if (!uri.includes(OFFLINE_DIR_NAME)) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn("[SiLapor Offline] Gagal menghapus file sementara:", error);
  }
}

export async function createPendingReport(params: {
  user: User;
  input: CreateReportInput;
  localId?: string;
  clientId?: string;
}): Promise<PendingReport> {
  const { user, input } = params;
  const localId = params.localId ?? `temp-${Date.now()}`;
  const clientId = params.clientId ?? generateUuid();

  const photoUri = input.photoUri
    ? await copyToPermanentStorage(input.photoUri, user.id, "photo")
    : null;

  let attachment = input.attachment ?? null;
  if (attachment) {
    const copiedUri = await copyToPermanentStorage(
      attachment.uri,
      user.id,
      "doc"
    );
    attachment = { ...attachment, uri: copiedUri };
  }

  const payload: PendingReportPayload = {
    title: input.title.trim(),
    description: input.description.trim(),
    category: {
      id: input.category.id,
      name: input.category.name,
      description: input.category.description ?? null,
    },
    location: {
      id: input.location.id,
      name: input.location.name,
      description: input.location.description ?? null,
    },
    priority: input.priority ?? "sedang",
    gps: input.gps ?? null,
    photoUri,
    attachment,
  };

  return {
    localId,
    clientId,
    userId: user.id,
    createdAt: new Date().toISOString(),
    payload,
    status: "pending",
    error: null,
    attempts: 0,
  };
}

export async function removePendingFiles(pending: PendingReport): Promise<void> {
  await deletePermanentFile(pending.payload.photoUri);
  await deletePermanentFile(pending.payload.attachment?.uri);
}

export function pendingToReport(pending: PendingReport, user: User): Report {
  const { payload } = pending;
  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    user.email?.split("@")[0] ||
    "Civitas Akademika";
  const nimNidn =
    (user.user_metadata?.nim_nidn as string | undefined) || "-";

  return {
    id: pending.localId,
    title: payload.title,
    description: payload.description,
    photoUrl: payload.photoUri ?? null,
    completionPhotoUrl: null,
    gps: payload.gps ?? null,
    attachment: payload.attachment ?? null,
    status: "pending",
    priority: payload.priority ?? "sedang",
    createdAt: pending.createdAt,
    updatedAt: pending.createdAt,
    category: {
      id: payload.category.id,
      name: payload.category.name,
      description: payload.category.description ?? null,
    },
    location: {
      id: payload.location.id,
      name: payload.location.name,
      description: payload.location.description ?? null,
    },
    reporter: {
      id: user.id,
      name: displayName,
      nimNidn,
      email: user.email ?? "",
      pic: "",
      role: resolveUserRole(user.user_metadata?.role),
      createdAt: pending.createdAt,
    },
    technician: null,
    notes: null,
  };
}
