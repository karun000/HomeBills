import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Screen from '../components/Screen';
import AppHeader from '../components/AppHeader';
import Card from '../components/Card';
import MonthPill from '../components/MonthPill';
import DonutChart from '../components/DonutChart';
import Icon from '../components/Icon';
import { money } from '../data/mock';
import { useBills } from '../context/BillsContext';
import { useTheme } from '../context/ThemeContext';
import { colors } from '../theme';
import { useLanguage } from '../context/LanguageContext';
import { todayBs } from '../utils/nepaliDate';

export default function InsightsScreen() {
  const { bills } = useBills();
  const { colors: theme } = useTheme();
  const { t } = useLanguage();
  const monthPrefix = todayBs().slice(0, 7) + '-';
  const categoryTotals = new Map<string, { name: string; amount: number; color: string }>();
  for (const bill of bills) {
    if (!bill.date.startsWith(monthPrefix) || bill.amount == null) continue;
    const category = categoryTotals.get(bill.category);
    if (category) category.amount += bill.amount;
    else categoryTotals.set(bill.category, { name: bill.category, amount: bill.amount, color: bill.tint });
  }
  const total = [...categoryTotals.values()].reduce((sum, category) => sum + category.amount, 0);
  const shownCategories = [...categoryTotals.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((category) => ({ ...category, pct: total ? category.amount / total * 100 : 0 }));
  return (
    <Screen>
      <AppHeader title={t('Insights')} showLogo />
      <View style={{ alignItems: 'flex-end', marginBottom: 10 }}><MonthPill /></View>

      <Card>
        <View style={styles.between}>
          <View>
            <Text style={[styles.muted, { color: theme.muted }]}>{t('Total Expenses')}</Text>
            <Text style={[styles.big, { color: theme.text }]}>{money(total)}</Text>
          </View>
          <View style={styles.chartIcon}><Icon name="mdi:chart-bar" size={22} color={colors.primary} /></View>
        </View>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={[styles.cardTitle, { color: theme.text }]}>{t('Spending by Category')}</Text>
        <DonutChart total={money(total)} data={shownCategories} />
        <View style={{ marginTop: 14, gap: 8 }}>
          {shownCategories.map((c) => (
            <View key={c.name} style={styles.row}>
              <View style={[styles.dot, { backgroundColor: c.color }]} />
              <Text style={[styles.catName, { color: theme.text }]}>{t(c.name)}</Text>
              <Text style={[styles.pct, { color: theme.muted }]}>{Math.round(c.pct)}%</Text>
              <Text style={[styles.amt, { color: theme.text }]}>{money(c.amount)}</Text>
            </View>
          ))}
        </View>
        {shownCategories.length === 0 && (
          <Text style={[styles.muted, { color: theme.muted }]}>{t('No expenses recorded this BS month.')}</Text>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { fontSize: 11, color: colors.muted },
  big: { fontSize: 28, fontWeight: '800', color: colors.text, marginVertical: 2 },
  chartIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontWeight: '700', color: colors.text, marginBottom: 12 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  catName: { flex: 1, fontSize: 12, color: colors.text },
  pct: { width: 40, fontSize: 12, color: colors.muted, textAlign: 'right' },
  amt: { minWidth: 70, fontSize: 12, fontWeight: '700', color: colors.text, textAlign: 'right' },
});
