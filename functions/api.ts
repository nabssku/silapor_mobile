// =============================================
// API SERVICE — Modul 3: Asynchronous & API Call
// Menerapkan: Promise, resolve(), reject(), fetch(), .then(), .catch()
// =============================================

import { WeatherResponse } from "../types";

const API_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=-7.9797&longitude=112.6304&current=temperature_2m,relative_humidity_2m,apparent_temperature";


// Mengambil data cuaca dari External API (Open-Meteo).
// Fungsi ini langsung mengembalikan Promise<WeatherResponse>
export function getWeather(): Promise<WeatherResponse> {
    return new Promise((resolve, reject) => {
        fetch(API_URL)
            .then((response) => {
                // Kalau server balas error (404, 500, dll), lempar ke .catch()
                if (!response.ok) {
                    throw new Error(`Server error (status ${response.status})`);
                }
                return response.json();
            })
            .then((data: WeatherResponse) => {
                // Validasi sederhana: respons harus berisi current
                if (data && data.current) {
                    // resolve() = operasi berhasil, kirim datanya
                    resolve(data);
                } else {
                    // reject() = operasi gagal, kirim pesan errornya
                    reject("Format data cuaca tidak valid");
                }
            })
            .catch((error) => {
                // Gagal total (internet mati, server down, dll)
                reject(error instanceof Error ? error.message : "Gagal mengambil data cuaca");
            });
    });
}
