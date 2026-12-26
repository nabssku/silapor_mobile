// =============================================
// BAR CHART — Jumlah laporan per bulan. Ketuk batang untuk melihat angkanya
// =============================================

import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useTheme } from "../../context/ThemeContext";

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const PLOT_HEIGHT = 120;

export default function MonthlyBarChart({ data }: { data: number[] }) {
  const { theme } = useTheme();
  const [selected, setSelected] = useState<number | null>(null);

  const max = Math.max(...data, 1);
  const active = selected ?? data.indexOf(Math.max(...data));

  return (
    <View>
      <Text
        style={{ fontSize: 13, color: theme.textSecondary, marginBottom: 12 }}
      >
        {selected === null ? "Terbanyak: " : ""}
        {MONTHS[active]}, {data[active]} laporan
      </Text>
      <View style={{ flexDirection: "row" }}>
        {data.map((count, index) => (
          <Pressable
            key={MONTHS[index]}
            onPress={() =>
              setSelected((prev) => (prev === index ? null : index))
            }
            accessibilityRole="button"
            accessibilityLabel={`${MONTHS[index]}, ${count} laporan`}
            style={{ flex: 1, alignItems: "center" }}
          >
            <View
              style={{
                height: PLOT_HEIGHT,
                width: "100%",
                paddingHorizontal: 3,
                justifyContent: "flex-end",
                borderBottomWidth: 1,
                borderBottomColor: theme.border,
              }}
            >
              <View
                style={{
                  height: (count / max) * PLOT_HEIGHT,
                  backgroundColor: theme.primary,
                  opacity: index === active ? 1 : 0.45,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
            </View>
            <Text
              style={{
                fontSize: 10,
                marginTop: 6,
                color: index === active ? theme.text : theme.textSecondary,
                fontWeight: index === active ? "700" : "400",
              }}
            >
              {MONTHS[index].slice(0, 3)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
