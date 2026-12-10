import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Icon from './Icon';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { bsMonthLabel, todayBs } from '../utils/nepaliDate';

type Props = { label?: string } & (
  | { options: { value: number; label: string }[]; selected: number; onSelect: (value: number) => void }
  | { options?: undefined; selected?: undefined; onSelect?: undefined }
);

export default function MonthPill({ label, options, selected, onSelect }: Props) {
  const { colors: theme } = useTheme();
  const { language, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [year, month] = todayBs().split('-').map(Number);
  const monthLabel = label ?? bsMonthLabel(year, month, language);
  const pillStyle = [styles.pill, { backgroundColor: theme.bg }];
  const title = <Text style={[styles.text, { color: theme.text }]}>{monthLabel}</Text>;

  if (!options) return <View style={pillStyle}>{title}</View>;

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`${t('Select Month')} · ${monthLabel}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={pillStyle}
      >
        {title}
        <Icon name="mdi:chevron-down" size={16} color={theme.muted} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessible={false} />
          <View style={[styles.panel, { backgroundColor: theme.card }]} accessibilityViewIsModal>
            <View style={styles.panelHeader}>
              <Text style={[styles.heading, { color: theme.text }]}>{t('Select Month')}</Text>
              <TouchableOpacity onPress={() => setOpen(false)} accessibilityRole="button">
                <Text style={[styles.text, { color: theme.text }]}>{t('Cancel')}</Text>
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.options}>
              {options.map((option) => (
                <TouchableOpacity
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selected === option.value }}
                  style={[styles.option, selected === option.value && { backgroundColor: theme.primarySoft }]}
                  onPress={() => {
                    onSelect(option.value);
                    setOpen(false);
                  }}
                >
                  <Text style={[styles.text, { color: theme.text }]}>{option.label}</Text>
                  {selected === option.value && <Icon name="mdi:check" size={18} color={theme.text} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, flexShrink: 1 },
  text: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  overlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(15, 23, 42, 0.65)' },
  panel: { maxHeight: '75%', borderRadius: 16, padding: 14 },
  panelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: 8 },
  heading: { fontSize: 16, fontWeight: '700' },
  options: { flexGrow: 0 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, borderRadius: 8 },
});
