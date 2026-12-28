// =============================================
// MASTER DATA — Kategori kerusakan & lokasi kampus
// Baca untuk semua akun login, tulis hanya admin (ditegakkan RLS).
// =============================================

import { supabase } from "../lib/supabase";
import { getErrorMessage, isNetworkError } from "../lib/network";
import { Category, Location } from "../types";

export interface CatalogInput {
  name: string;
  description?: string | null;
}

interface CatalogRow {
  id: number;
  name: string;
  description: string | null;
}

type CatalogTable = "categories" | "locations";

function toCatalogError(
  error: { code?: string; message: string },
  label: string
): Error {
  // 42P01/PGRST205: tabel belum ada, PGRST202: fungsi belum ada
  if (["42P01", "PGRST205", "PGRST202"].includes(error.code ?? "")) {
    return new Error(
      "Database belum siap untuk kategori & lokasi. Jalankan supabase_master_data.sql di SQL Editor Supabase."
    );
  }
  if (error.code === "23505") {
    return new Error(`Nama ${label} sudah digunakan. Gunakan nama lain.`);
  }
  if (error.code === "23503") {
    return new Error(
      `${label === "kategori" ? "Kategori" : "Lokasi"} masih dipakai oleh laporan, jadi tidak dapat dihapus.`
    );
  }
  if (error.code === "23514") {
    return new Error(`Nama ${label} tidak boleh kosong.`);
  }
  if (error.code === "42501") {
    return new Error(`Hanya admin yang dapat mengubah data ${label}.`);
  }
  if (isNetworkError(error)) {
    return new Error(
      getErrorMessage(error, "Butuh koneksi internet untuk memproses data.")
    );
  }
  return new Error(error.message);
}

function mapCatalogRow(row: CatalogRow): Category & Location {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
  };
}

async function fetchCatalog(table: CatalogTable, label: string) {
  const { data, error } = await supabase
    .from(table)
    .select("id, name, description")
    .order("id");

  if (error) throw toCatalogError(error, label);
  return ((data as CatalogRow[]) ?? []).map(mapCatalogRow);
}

async function createCatalogItem(
  table: CatalogTable,
  input: CatalogInput,
  label: string
) {
  const name = input.name.trim();
  if (!name) throw new Error(`Nama ${label} wajib diisi.`);

  const { data, error } = await supabase
    .from(table)
    .insert({ name, description: input.description?.trim() || null })
    .select("id, name, description")
    .single();

  if (error || !data) {
    throw toCatalogError(
      error ?? { message: `Gagal menambah ${label}.` },
      label
    );
  }
  return mapCatalogRow(data as CatalogRow);
}

async function updateCatalogItem(
  table: CatalogTable,
  id: number,
  input: CatalogInput,
  label: string
) {
  const name = input.name.trim();
  if (!name) throw new Error(`Nama ${label} wajib diisi.`);

  const { data, error } = await supabase
    .from(table)
    .update({ name, description: input.description?.trim() || null })
    .eq("id", id)
    .select("id, name, description")
    .single();

  if (error || !data) {
    throw toCatalogError(
      error ?? { message: `Gagal memperbarui ${label}.` },
      label
    );
  }
  return mapCatalogRow(data as CatalogRow);
}

async function deleteCatalogItem(
  table: CatalogTable,
  id: number,
  label: string
) {
  const { data, error } = await supabase
    .from(table)
    .delete()
    .eq("id", id)
    .select("id");

  if (error) throw toCatalogError(error, label);
  if (!data || data.length === 0) {
    throw new Error(
      `${label === "kategori" ? "Kategori" : "Lokasi"} tidak ditemukan atau Anda bukan admin.`
    );
  }
}

export async function fetchCategories(): Promise<Category[]> {
  return (await fetchCatalog("categories", "kategori")) as Category[];
}

export async function fetchLocations(): Promise<Location[]> {
  return (await fetchCatalog("locations", "lokasi")) as Location[];
}

export async function createCategory(input: CatalogInput): Promise<Category> {
  return (await createCatalogItem(
    "categories",
    input,
    "kategori"
  )) as Category;
}

export async function updateCategory(
  id: number,
  input: CatalogInput
): Promise<Category> {
  return (await updateCatalogItem(
    "categories",
    id,
    input,
    "kategori"
  )) as Category;
}

export async function deleteCategory(id: number): Promise<void> {
  await deleteCatalogItem("categories", id, "kategori");
}

export async function createLocation(input: CatalogInput): Promise<Location> {
  return (await createCatalogItem("locations", input, "lokasi")) as Location;
}

export async function updateLocation(
  id: number,
  input: CatalogInput
): Promise<Location> {
  return (await updateCatalogItem(
    "locations",
    id,
    input,
    "lokasi"
  )) as Location;
}

export async function deleteLocation(id: number): Promise<void> {
  await deleteCatalogItem("locations", id, "lokasi");
}
