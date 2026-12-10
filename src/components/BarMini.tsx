import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';

type MonthlyBar = { month: number; label: string; amount: number; accessibilityLabel: string };

export default function BarMini({ bars, selected, onSelect }: {
  bars: MonthlyBar[];
  selected: number;
  onSelect: (month: number) => void;
}) {
  const { colors: theme } = useTheme();
  const maxAmount = Math.max(0, ...bars.map((bar) => bar.amount));

  return (
    <View style={styles.row}>
      {bars.map((bar) => {
        const active = bar.month === selected;
        const height = maxAmount ? Math.max(3, (bar.amount / maxAmount) * 64) : 3;
        return (
          <TouchableOpacity
            key={bar.month}
            style={styles.column}
            accessibilityRole="button"
            accessibilityLabel={bar.accessibilityLabel}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(bar.month)}
          >
            <View style={styles.track}>
              <View style={[styles.bar, { height, backgroundColor: active ? theme.primary : theme.primarySoft }]} />
            </View>
            <Text style={[styles.label, { color: active ? theme.text : theme.muted }, active && styles.selectedLabel]}>
              {bar.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginTop: 10 },
  column: { flex: 1, minWidth: 0, alignItems: 'center', borderRadius: 8, paddingVertical: 4 },
  track: { height: 64, justifyContent: 'flex-end', alignItems: 'center', width: '100%' },
  bar: { width: '50%', maxWidth: 24, borderRadius: 4 },
  label: { width: '100%', fontSize: 11, textAlign: 'center', marginTop: 4 },
  selectedLabel: { fontWeight: '700' },
});
