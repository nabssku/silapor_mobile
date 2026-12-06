// =============================================
// DOCUMENT ATTACHMENT PICKER — Modul 5: Document Picker Access (expo-document-picker)
// Dipakai di halaman Buat Laporan untuk melampirkan dokumen pendukung
// (misalnya PDF berita acara, surat, atau foto dari galeri file).
// =============================================
//
// TABLE OF CONTENTS
// 1.1 IMPORT SECTION
// 1.2 HELPER formatFileSize
// 1.3 EXPORT DEFAULT FUNCTION
//     2.1 Function pickDocument (getDocumentAsync -> cek canceled -> assets[0])
//     2.2 Main Render
//         4.1 Judul
//         4.2 Tombol Pilih Dokumen
//         4.3 Informasi file (name, size, mimeType, uri) — conditional rendering

// 1.1 IMPORT SECTION
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { useTheme } from "../../context/ThemeContext";
import { ReportAttachment } from "../../types";
import { successFeedback, tapFeedback } from "../../functions/haptics";

interface DocumentAttachmentPickerProps {
  value: ReportAttachment | null;
  onChange: (attachment: ReportAttachment | null) => void;
  disabled?: boolean;
}

// 1.2 HELPER
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// 1.3 EXPORT DEFAULT FUNCTION
export default function DocumentAttachmentPicker({
  value,
  onChange,
  disabled,
}: DocumentAttachmentPickerProps) {
  const { theme } = useTheme();

  // 2.1 Function pickDocument
  const pickDocument = async (): Promise<void> => {
    tapFeedback();

    // getDocumentAsync() menampilkan UI pemilih file bawaan OS (tidak perlu permission)
    // dan mengembalikan DocumentPickerResult:
    //   - DocumentPickerCanceledResult -> canceled: true, assets: null
    //   - DocumentPickerSuccessResult  -> canceled: false, assets: DocumentPickerAsset[]
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/*", "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
      copyToCacheDirectory: true,
      multiple: false,
    });

    // Jika user menekan Cancel, jangan ubah state lampiran sebelumnya
    if (!result.canceled) {
      const asset = result.assets[0]; // multiple: false -> ambil file pertama
      onChange({
        name: asset.name,
        size: asset.size ?? null,
        mimeType: asset.mimeType ?? null,
        uri: asset.uri,
      });
      successFeedback();
    }
  };

  // 2.2 Main Render
  return (
    <View>
      {/* 4.1 Judul */}
      <Text style={{ fontSize: 14, fontWeight: "600", color: theme.text, marginBottom: 4 }}>
        Dokumen Pendukung (opsional)
      </Text>
      <Text style={{ fontSize: 12, color: theme.textSecondary, marginBottom: 12 }}>
        PDF, Word, atau gambar, misalnya berita acara atau surat pengantar.
      </Text>

      {/* 4.2 Tombol Pilih Dokumen */}
      <Pressable
        onPress={pickDocument}
        disabled={disabled}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          paddingVertical: 12,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: theme.primary,
          backgroundColor: theme.primarySubtle,
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <Ionicons name="document-attach-outline" size={18} color={theme.primary} />
        <Text style={{ color: theme.primary, fontWeight: "600", fontSize: 14 }}>
          {value ? "Ganti Dokumen" : "Pilih Dokumen"}
        </Text>
      </Pressable>

      {/* 4.3 Informasi file — hanya dirender jika sudah ada file terpilih */}
      {value && (
        <View
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 12,
            backgroundColor: theme.inputBg,
            borderWidth: 1,
            borderColor: theme.border,
            gap: 4,
          }}
        >
          <Text style={{ color: theme.text, fontSize: 13 }} numberOfLines={1}>
            Nama: <Text style={{ fontWeight: "700" }}>{value.name}</Text>
          </Text>
          <Text style={{ color: theme.text, fontSize: 13 }}>
            Ukuran: <Text style={{ fontWeight: "700" }}>{formatFileSize(value.size)}</Text>
          </Text>
          <Text style={{ color: theme.text, fontSize: 13 }}>
            Tipe: <Text style={{ fontWeight: "700" }}>{value.mimeType ?? "-"}</Text>
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 11 }} numberOfLines={2}>
            URI: {value.uri}
          </Text>
          <Pressable
            onPress={() => onChange(null)}
            disabled={disabled}
            hitSlop={6}
            style={{ marginTop: 6, alignSelf: "flex-start" }}
          >
            <Text style={{ color: theme.dangerText, fontWeight: "600", fontSize: 13 }}>
              Hapus Lampiran
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
