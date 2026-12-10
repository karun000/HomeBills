import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Screen from '../components/Screen';
import AppHeader from '../components/AppHeader';
import Card from '../components/Card';
import MonthPill from '../components/MonthPill';
import BarMini from '../components/BarMini';
import SectionHeader from '../components/SectionHeader';
import Icon from '../components/Icon';
import { Bill, money } from '../data/mock';
import { useBills } from '../context/BillsContext';
import { colors, radius, shadow } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { BS_MONTHS_EN, BS_MONTHS_NE, bsMonthLabel, formatBsLong, localizeDigits, todayBs } from '../utils/nepaliDate';

const MONTHS_SHOWN = 4;
const monthIndex = (date: string) => {
  const [year, month] = date.split('-').map(Number);
  return month >= 1 && month <= 12 ? year * 12 + month - 1 : NaN;
};
const fourMonthsEndingAt = (month: number) =>
  Array.from({ length: MONTHS_SHOWN }, (_, index) => month - MONTHS_SHOWN + 1 + index);

export default function DashboardScreen({ navigation }: any) {
  const { bills } = useBills();
  const { colors: theme } = useTheme();
  const { t, language } = useLanguage();
  const currentMonth = monthIndex(todayBs());
  const [{ selectedMonth, chartEnd }, setMonthView] = useState({
    selectedMonth: currentMonth,
    chartEnd: currentMonth,
  });
  const monthlyExpenses = new Map<number, { bills: Bill[]; total: number }>();
  for (const bill of bills) {
    const index = monthIndex(bill.date);
    if (!Number.isFinite(index)) continue;
    const entry = monthlyExpenses.get(index) ?? { bills: [], total: 0 };
    entry.bills.push(bill);
    entry.total += Number.isFinite(bill.amount) ? bill.amount ?? 0 : 0;
    monthlyExpenses.set(index, entry);
  }
  const selected = monthlyExpenses.get(selectedMonth);
  const latest = (selected?.bills ?? []).sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).slice(0, 3);
  const monthNames = language === 'ne' ? BS_MONTHS_NE : BS_MONTHS_EN;
  const monthLabel = (index: number) => bsMonthLabel(Math.floor(index / 12), index % 12 + 1, language);
  const chartMonths = fourMonthsEndingAt(chartEnd);
  const monthOptions = [...new Set([...fourMonthsEndingAt(currentMonth), ...monthlyExpenses.keys(), ...chartMonths])]
    .sort((a, b) => b - a)
    .map((index) => ({ value: index, label: monthLabel(index) }));
  const expenseLabel = (amount: number) => localizeDigits(money(amount, language === 'ne' ? 'रु.' : 'NPR'), language);
  const bars = chartMonths.map((index) => {
    const amount = monthlyExpenses.get(index)?.total ?? 0;
    return {
      month: index,
      label: monthNames[index % 12],
      amount,
      accessibilityLabel: `${monthLabel(index)} · ${expenseLabel(amount)}`,
    };
  });
  const selectMonth = (month: number) => {
    setMonthView({ selectedMonth: month, chartEnd: chartMonths.includes(month) ? chartEnd : month });
  };
  return (
    <Screen>
      <AppHeader title="Home Bills" showLogo onSettings={() => navigation.navigate('More')} />

      <Card>
        <View style={styles.between}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>{t('Monthly Summary')}</Text>
          <MonthPill label={monthLabel(selectedMonth)} options={monthOptions} selected={selectedMonth} onSelect={selectMonth} />
        </View>
        <View style={styles.summary}>
          <Text style={[styles.big, { color: theme.text }]}>{expenseLabel(selected?.total ?? 0)}</Text>
          <Text style={[styles.muted, { color: theme.muted }]}>{t('Total Expenses')}</Text>
        </View>
        <BarMini bars={bars} selected={selectedMonth} onSelect={selectMonth} />
      </Card>

      <SectionHeader title={t('Recent Expenses')} action={t('View All')} onAction={() => navigation.navigate('Bills')} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {latest.map((b) => (
          <TouchableOpacity key={b.id} onPress={() => navigation.navigate('AddBill', { billId: b.id })} style={[styles.upCard, { backgroundColor: theme.card }]}>
            <Icon name={b.icon} size={26} color={b.tint} />
            <Text style={[styles.upName, { color: theme.text }]}>{b.name}</Text>
            <Text style={[styles.upAmt, { color: theme.text }]}>{b.amount == null ? t('Awaiting Reading') : expenseLabel(b.amount)}</Text>
            <Text style={[styles.muted, { color: theme.muted, fontSize: 10, marginBottom: 8 }]}>{t('Date')}: {formatBsLong(b.date, language)}</Text>
            {b.category === 'Electricity' && (b.rooms?.length ? b.rooms.map((room) => <Text key={room.id} style={[styles.muted, { color: theme.muted }]}>{room.name}: {localizeDigits(String(room.units), language)} {t('units')}</Text>) : <Text style={[styles.muted, { color: theme.muted }]}>{localizeDigits(String(b.units ?? '—'), language)} {t('units')} × {localizeDigits(String(b.rate ?? '—'), language)}</Text>)}
          </TouchableOpacity>
        ))}
      </View>

      {latest.length === 0 && <Text style={{ color: theme.muted }}>{t('No bills recorded this BS month.')}</Text>}

      <SectionHeader title={t('Quick Actions')} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Action icon="mdi:plus" label={t('Add Bill')} bg={colors.primary} fg="#fff" onPress={() => navigation.navigate('AddBill')} />
        <Action icon="mdi:calendar-check-outline" label={t('View Calendar')} bg={theme.card} fg={theme.text} onPress={() => navigation.navigate('Calendar')} />
        <Action icon="mdi:chart-bar" label={t('See Insights')} bg={theme.card} fg={theme.teal} onPress={() => navigation.navigate('Insights')} />
      </View>
    </Screen>
  );
}

function Action({ icon, label, bg, fg, onPress }: any) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.action, { backgroundColor: bg }]}>
      <Icon name={icon} size={30} color={fg === '#fff' ? '#fff' : fg} />
      <Text style={[styles.actionText, { color: fg === colors.teal ? colors.text : fg }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  summary: { marginTop: 8 },
  between: { gap: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { flexShrink: 1, fontWeight: '700', fontSize: 14, color: colors.text },
  big: { fontSize: 32, fontWeight: '800', color: colors.text },
  muted: { color: colors.muted, fontSize: 11 },
  upCard: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: 12, ...shadow, gap: 2 },
  upName: { fontSize: 12, fontWeight: '600', color: colors.text, marginTop: 6 },
  upAmt: { fontSize: 15, fontWeight: '800', color: colors.text },
  action: { flex: 1, height: 100, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 8 },
  actionText: { fontSize: 11, fontWeight: '600' },
});
