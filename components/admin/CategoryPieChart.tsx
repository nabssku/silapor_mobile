// =============================================
// PIE CHART — Proporsi laporan per kategori, dengan legenda angka
// Ketuk irisan atau baris legenda untuk menyorot satu kategori
// =============================================

import { useState } from "react";
import { GestureResponderEvent, Pressable, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "../../context/ThemeContext";
import { CategorySlice } from "../../functions";

const SIZE = 200;
const CENTER = SIZE / 2;
const RADIUS = 96;

const pointAt = (fraction: number): string => {
  const angle = fraction * 2 * Math.PI - Math.PI / 2;
  return `${CENTER + RADIUS * Math.cos(angle)} ${CENTER + RADIUS * Math.sin(angle)}`;
};

const formatPercent = (count: number, total: number): string =>
  `${((count / total) * 100).toFixed(1).replace(".", ",")}%`;

export default function CategoryPieChart({ data }: { data: CategorySlice[] }) {
  const { theme } = useTheme();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const total = data.reduce((sum, item) => sum + item.count, 0);
  const slices = data.filter((item) => item.count > 0);
  const ranked = [...data].sort((a, b) => b.count - a.count);
  const activeId = slices.some((s) => s.id === selectedId) ? selectedId : null;

  const toggle = (id: number) =>
    setSelectedId((prev) => (prev === id ? null : id));
  const opacityOf = (id: number) =>
    activeId === null || activeId === id ? 1 : 0.3;

  // Cari irisan dari sudut titik sentuh. onPress langsung di elemen SVG
  // memunculkan error di web, jadi sentuhan ditangkap satu Pressable.
  const handlePiePress = (event: GestureResponderEvent) => {
    const native = event.nativeEvent as unknown as {
      locationX?: number;
      locationY?: number;
      offsetX?: number;
      offsetY?: number;
    };
    const dx = (native.locationX ?? native.offsetX ?? CENTER) - CENTER;
    const dy = (native.locationY ?? native.offsetY ?? CENTER) - CENTER;
    if (Math.hypot(dx, dy) > RADIUS) return;

    const turn = (Math.atan2(dy, dx) / (2 * Math.PI) + 1.25) % 1;
    let passed = 0;
    const hit = slices.find((item) => {
      passed += item.count;
      return turn * total < passed;
    });
    if (hit) toggle(hit.id);
  };

  let cursor = 0;

  return (
    <View>
      <Pressable
        onPress={handlePiePress}
        accessibilityRole="image"
        accessibilityLabel={`Pie chart kategori kerusakan. ${ranked
          .filter((item) => item.count > 0)
          .map((item) => `${item.name} ${formatPercent(item.count, total)}`)
          .join(", ")}`}
        style={{
          width: SIZE,
          height: SIZE,
          alignSelf: "center",
          marginVertical: 12,
        }}
      >
        <Svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          pointerEvents="none"
        >
          {slices.length === 1 ? (
            <Circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill={slices[0].color}
            />
          ) : (
            slices.map((item) => {
              const start = cursor / total;
              cursor += item.count;
              const end = cursor / total;
              const largeArc = end - start > 0.5 ? 1 : 0;
              return (
                <Path
                  key={item.id}
                  d={`M ${CENTER} ${CENTER} L ${pointAt(start)} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${pointAt(end)} Z`}
                  fill={item.color}
                  fillOpacity={opacityOf(item.id)}
                  stroke={theme.card}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
              );
            })
          )}
        </Svg>
      </Pressable>

      {ranked.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => toggle(item.id)}
          disabled={item.count === 0}
          accessibilityRole="button"
          accessibilityState={{ selected: activeId === item.id }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            minHeight: 44,
            paddingHorizontal: 8,
            borderRadius: 8,
            backgroundColor:
              activeId === item.id ? theme.primarySubtle : "transparent",
          }}
        >
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 3,
              marginRight: 10,
              backgroundColor: item.color,
            }}
          />
          <Text style={{ flex: 1, fontSize: 14, color: theme.text }}>
            {item.name}
          </Text>
          <Text
            style={{ fontSize: 14, fontWeight: "700", color: theme.text }}
          >
            {item.count}
          </Text>
          <Text
            style={{
              width: 62,
              textAlign: "right",
              fontSize: 13,
              color: theme.textSecondary,
            }}
          >
            {formatPercent(item.count, total)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
