import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Screen from '../components/Screen';
import AppHeader from '../components/AppHeader';
import Card from '../components/Card';
import SectionHeader from '../components/SectionHeader';
import Icon from '../components/Icon';
import { Bill, money } from '../data/mock';
import { radius, shadow } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { bsMonthLabel, getBsMonth, todayBs, formatBsLong, localizeDigits, parseBs, BS_WEEKDAYS_EN, BS_WEEKDAYS_NE } from '../utils/nepaliDate';
import { useBills } from '../context/BillsContext';
import { useLanguage } from '../context/LanguageContext';

const dayKey = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export default function CalendarScreen() {
  const { colors: theme } = useTheme();
  const { language, t } = useLanguage();
  const { bills } = useBills();
  const today = todayBs();
  const [selectedDate, setSelectedDate] = useState(today);
  const { year, month, day: selectedDay } = parseBs(selectedDate);

  const monthInfo = getBsMonth(year, month);
  const previousMonth = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const nextMonth = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  const previousDays = getBsMonth(previousMonth.year, previousMonth.month).days;
  const nextDays = getBsMonth(nextMonth.year, nextMonth.month).days;
  const monthPrefix = dayKey(year, month, 1).slice(0, 8);
  const billsByDay = new Map<string, Bill[]>();
  for (const bill of bills) {
    if (!bill.date.startsWith(monthPrefix)) continue;
    const dayBills = billsByDay.get(bill.date);
    if (dayBills) dayBills.push(bill);
    else billsByDay.set(bill.date, [bill]);
  }

  const selectedBills = billsByDay.get(selectedDate) ?? [];
  const total = selectedBills.reduce((sum, bill) => sum + (bill.amount ?? 0), 0);
  const cells: (number | null)[] = [
    ...Array(monthInfo.firstWeekday).fill(null),
    ...Array.from({ length: monthInfo.days }, (_, index) => index + 1),
  ];

  return (
    <Screen>
      <AppHeader title={t('Calendar')} showLogo />
      <Card>
        <View style={styles.nav}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('Previous month')}
            disabled={!previousDays}
            style={styles.arrow}
            onPress={() => setSelectedDate(dayKey(previousMonth.year, previousMonth.month, Math.min(selectedDay, previousDays)))}
          >
            <Icon name="mdi:chevron-left" size={22} color={previousDays ? theme.text : theme.muted} />
          </TouchableOpacity>
          <Text style={[styles.month, { color: theme.text }]}>{bsMonthLabel(year, month, language)}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('Next month')}
            disabled={!nextDays}
            style={styles.arrow}
            onPress={() => setSelectedDate(dayKey(nextMonth.year, nextMonth.month, Math.min(selectedDay, nextDays)))}
          >
            <Icon name="mdi:chevron-right" size={22} color={nextDays ? theme.text : theme.muted} />
          </TouchableOpacity>
        </View>
        <View style={styles.grid}>
          {(language === 'ne' ? BS_WEEKDAYS_NE : BS_WEEKDAYS_EN).map((day) => (
            <Text key={day} style={[styles.dow, { color: theme.muted }]}>{day}</Text>
          ))}
          {cells.map((day, index) => {
            if (day === null) return <View key={`empty-${index}`} style={styles.cell} />;
            const date = dayKey(year, month, day);
            const selected = date === selectedDate;
            const dayBills = billsByDay.get(date);
            return (
              <TouchableOpacity
                key={date}
                accessibilityRole="button"
                accessibilityLabel={formatBsLong(date, language)}
                accessibilityState={{ selected }}
                onPress={() => setSelectedDate(date)}
                style={styles.cell}
              >
                <View style={[styles.day, {
                  backgroundColor: selected ? theme.primarySoft : theme.card,
                  borderColor: selected || date === today ? theme.primary : theme.card,
                }]}>
                  <Text style={[styles.dayText, { color: theme.text }, selected && styles.selectedDay]}>
                    {localizeDigits(String(day), language)}
                  </Text>
                  {dayBills && <View style={[styles.dayMarker, { backgroundColor: theme.primary }]} />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </Card>

      <SectionHeader title={`${t('Recorded Bills')} · ${formatBsLong(selectedDate, language)}`} />
      {selectedBills.length > 0 && (
        <Text style={[styles.dayTotal, { color: theme.text }]}>{t('Total Expenses')} · {money(total)}</Text>
      )}
      {selectedBills.map((bill) => (
        <View key={bill.id} style={[styles.rem, { backgroundColor: theme.card }]}>
          <View style={[styles.remIcon, { backgroundColor: bill.tint + '22' }]}>
            <Icon name={bill.icon} size={22} color={bill.tint} />
          </View>
          <View style={styles.billInfo}>
            <Text style={[styles.billName, { color: theme.text }]}>{bill.name}</Text>
            <Text style={[styles.billDetail, { color: theme.muted }]}>
              {bill.amount == null ? t('Awaiting Reading') : money(bill.amount)}
            </Text>
          </View>
        </View>
      ))}
      {selectedBills.length === 0 && (
        <Text style={[styles.empty, { color: theme.muted }]}>{t('No bills recorded on this date.')}</Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  month: { fontWeight: '700', fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dow: { width: '14.28%', textAlign: 'center', fontSize: 10, marginBottom: 6 },
  cell: { width: '14.28%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  day: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 12 },
  selectedDay: { fontWeight: '800' },
  dayMarker: { position: 'absolute', bottom: 3, width: 4, height: 4, borderRadius: 2 },
  dayTotal: { fontWeight: '700', marginBottom: 10 },
  empty: { fontSize: 12, textAlign: 'center', marginBottom: 12 },
  rem: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, padding: 12, marginBottom: 8, ...shadow },
  remIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  billInfo: { flex: 1 },
  billName: { fontWeight: '700' },
  billDetail: { fontSize: 11 },
});
