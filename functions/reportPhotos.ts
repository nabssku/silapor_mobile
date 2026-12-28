// =============================================
// REPORT PHOTOS — Upload foto bukti ke Supabase Storage
// File disimpan di bucket "report-photos", URL publiknya di kolom reports.photo_uri.
// =============================================

import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import { supabase } from "../lib/supabase";

const BUCKET = "report-photos";
const PUBLIC_URL_MARKER = `/storage/v1/object/public/${BUCKET}/`;

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
};

function getExtension(uri: string): string {
  const match = uri.split("?")[0].match(/\.([a-z0-9]+)$/i);
  const extension = match?.[1].toLowerCase() ?? "";
  return extension in MIME_BY_EXTENSION ? extension : "jpg";
}

async function readPhoto(
  uri: string
): Promise<{ body: ArrayBuffer; extension: string }> {
  // Di web, URI foto berupa blob:/data: tanpa ekstensi, jadi tipenya dibaca dari Blob
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    const extension =
      Object.keys(MIME_BY_EXTENSION).find(
        (key) => MIME_BY_EXTENSION[key] === blob.type
      ) ?? "jpg";
    return { body: await blob.arrayBuffer(), extension };
  }
  return {
    body: await new File(uri).arrayBuffer(),
    extension: getExtension(uri),
  };
}

/** Mengunggah foto lokal dan mengembalikan URL publiknya. */
export async function uploadReportPhoto(
  uri: string,
  userId: string
): Promise<string> {
  const { body, extension } = await readPhoto(uri);
  // Folder pertama harus user id: policy Storage hanya mengizinkan folder sendiri
  const random = Math.random().toString(36).slice(2, 10);
  const path = `${userId}/${Date.now()}-${random}.${extension}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, body, { contentType: MIME_BY_EXTENSION[extension] });

  if (error) {
    throw new Error(
      error.message.includes("Bucket not found")
        ? "Bucket foto belum dibuat di Supabase. Jalankan bagian 5 supabase_schema.sql di SQL Editor."
        : `Gagal mengunggah foto: ${error.message}`
    );
  }

  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Menghapus foto dari Storage. Kegagalan hanya dicatat, tidak menggagalkan aksi utama. */
export async function removeReportPhoto(
  photoUrl: string | null | undefined
): Promise<void> {
  const path = photoUrl?.split(PUBLIC_URL_MARKER)[1];
  if (!path) return;
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) console.warn("Foto gagal dihapus dari Storage:", error.message);
}

/** expo-sharing hanya menerima file lokal, jadi file dari cloud diunduh ke cache dulu. */
export async function getShareableUri(uri: string): Promise<string> {
  if (!uri.startsWith("https://")) return uri;
  const name = uri.split("?")[0].split("/").pop() || "foto-laporan.jpg";
  const file = await File.downloadFileAsync(uri, new File(Paths.cache, name), {
    idempotent: true,
  });
  return file.uri;
}
