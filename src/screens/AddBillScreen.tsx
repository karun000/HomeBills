import React, { useMemo, useRef, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import Screen from '../components/Screen';
import AppHeader from '../components/AppHeader';
import Card from '../components/Card';
import TextField from '../components/TextField';
import Button from '../components/Button';
import Icon from '../components/Icon';
import { useBills } from '../context/BillsContext';
import { Bill, categoryMeta, ElectricityRoom, money } from '../data/mock';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { BS_MONTHS_EN, BS_MONTHS_NE, BS_WEEKDAYS_EN, BS_WEEKDAYS_NE, bsMonthLabel, getBsMonth, localizeDigits, parseBs, todayBs } from '../utils/nepaliDate';

const categories = ['Electricity', 'Internet', 'Rent', 'Water Bill', 'Garbage Bill', 'Cooking Gas'];
type RoomInput = { id: string; name: string; previous: string; current: string };
const roomId = () => `${Date.now()}-${Math.random()}`;

export default function AddBillScreen({ navigation, route }: any) {
  const { addBill, updateBill, removeBill, bills } = useBills();
  const { colors: theme } = useTheme();
  const { t, language } = useLanguage();
  const existing = bills.find((bill) => bill.id === route?.params?.billId);
  const editing = Boolean(existing);

  const [date, setDate] = useState(() => existing?.date || todayBs());
  const [todayMonth] = useState(() => parseBs(todayBs()).month);
  const [nameInput, setNameInput] = useState<string | undefined>(existing?.name);
  const [category, setCategory] = useState(existing?.category || 'Electricity');
  const [amount, setAmount] = useState(existing?.amount == null ? '' : String(existing.amount));
  const [repeat, setRepeat] = useState(existing?.recurring ?? true);
  const [notes, setNotes] = useState(existing?.notes || '');
  const [rateInput, setRateInput] = useState<string | undefined>(existing?.rate?.toString());
  const saving = useRef(false);
  const [isSaving, setIsSaving] = useState(false);

  const lastElectricityBill = useMemo(() => {
    const candidates = bills.filter((bill) => bill.category === 'Electricity' && bill.id !== existing?.id
      && (bill.currentReading != null || bill.rooms?.length));
    const linkedBill = candidates.find((bill) => bill.id === existing?.previousBillId && bill.date <= date);
    return linkedBill ?? candidates
      .filter((bill) => editing ? bill.date < date : bill.date <= date)
      .sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || 0) - (a.updatedAt || 0))[0];
  }, [bills, date, editing, existing?.id, existing?.previousBillId]);

  const [roomInputs, setRooms] = useState<RoomInput[]>(() => {
    if (existing?.rooms?.length) return existing.rooms.map((room) => ({ id: room.id, name: room.name, previous: String(room.previousReading), current: String(room.currentReading) }));
    if (!editing && lastElectricityBill?.rooms?.length) return lastElectricityBill.rooms.map((room) => ({ id: room.id, name: room.name, previous: '', current: '' }));
    return [{ id: roomId(), name: 'Room 1', previous: String(existing?.previousReading ?? ''), current: String(existing?.currentReading ?? '') }];
  });
  const [firstRoomId] = useState(roomInputs[0].id);
  const [showCategories, setShowCategories] = useState(false);
  const initialDate = existing?.date || todayBs();
  const initialParts = initialDate.split('-').map(Number);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarYear, setCalendarYear] = useState(initialParts[0]);
  const [calendarMonth, setCalendarMonth] = useState(initialParts[1]);

  const electricity = category === 'Electricity';

  const monthName = (language === 'ne' ? BS_MONTHS_NE : BS_MONTHS_EN)[todayMonth - 1];
  const name = nameInput ?? `${t(category)} - ${monthName}`;
  const rate = rateInput ?? (!editing ? String(lastElectricityBill?.rate ?? '') : '');
  const rooms = roomInputs.map((room) => {
    const previousRoom = lastElectricityBill?.rooms?.find((item) => item.id === room.id)
      ?? lastElectricityBill?.rooms?.find((item) => item.name.trim().toLowerCase() === room.name.trim().toLowerCase());
    const previousReading = previousRoom?.currentReading ?? (
      room.id === firstRoomId && !lastElectricityBill?.rooms?.length
        ? lastElectricityBill?.currentReading
        : undefined
    );
    return {
      ...room,
      previous: previousReading == null ? room.previous : String(previousReading),
      inherited: previousReading != null,
    };
  });
  const r = Number(rate);
  const roomUnits = rooms.map((room) => room.current !== '' && room.previous !== '' ? Number(room.current) - Number(room.previous) : 0);
  const units = electricity ? roomUnits.reduce((sum, value) => sum + value, 0) : 0;
  const calculated = units >= 0 && rate !== '' ? Math.round(units * r * 100) / 100 : null;

  const save = async () => {
    if (saving.current) return;
    if (!name.trim() || !date) return Alert.alert('Missing details', 'Enter a bill name and date.');
    try { parseBs(date); } catch { return Alert.alert('Check date', 'Enter a valid Nepali date in YYYY-MM-DD format.'); }
    if (electricity && (!rooms.length || rooms.some((room, index) => !room.name.trim() || room.previous === '' || room.current === '' || !Number.isFinite(Number(room.previous)) || !Number.isFinite(Number(room.current)) || roomUnits[index] < 0) || rate === '' || !Number.isFinite(units) || units < 0 || !Number.isFinite(r) || r <= 0)) {
      return Alert.alert('Check readings', 'Enter a name for every room, make sure each current reading is at least its previous reading, and enter a positive rate.');
    }
    if (!electricity && (!amount || !Number.isFinite(Number(amount)) || Number(amount) < 0)) {
      return Alert.alert('Check amount', 'Enter a valid amount.');
    }

    const fields: Pick<Bill, 'name' | 'category' | 'amount' | 'date' | 'recurring' | 'notes' | 'previousBillId' | 'previousReading' | 'currentReading' | 'rate' | 'units' | 'rooms'> = {
      name: name.trim(),
      category,
      amount: electricity ? calculated : Number(amount),
      date,
      recurring: repeat,
      notes,
      previousBillId: electricity && rooms.some((room) => room.inherited) ? lastElectricityBill?.id : undefined,
      previousReading: electricity && rooms.length === 1 ? Number(rooms[0].previous) : undefined,
      currentReading: electricity && rooms.length === 1 ? Number(rooms[0].current) : undefined,
      rate: electricity ? r : undefined,
      units: electricity ? units : undefined,
      rooms: electricity ? rooms.map((room, index): ElectricityRoom => ({ id: room.id, name: room.name.trim(), previousReading: Number(room.previous), currentReading: Number(room.current), units: roomUnits[index] })) : undefined,
    };

    saving.current = true;
    setIsSaving(true);
    try {
      if (existing) await updateBill(existing.id, fields, { backgroundSync: true });
      else await addBill(fields, { backgroundSync: true });
      if (navigation.isFocused()) navigation.goBack();
    } catch {
      saving.current = false;
      setIsSaving(false);
      Alert.alert(t('Could not save bill'));
    }
  };

  const deleteBill = () => Alert.alert('Delete bill?', 'This cannot be undone.', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: async () => {
        await removeBill(existing!.id);
        navigation.goBack();
      },
    },
  ]);

  const meta = categoryMeta[category] || { icon: 'mdi:file-document-outline', tint: theme.primary };
  const monthInfo = getBsMonth(calendarYear, calendarMonth);
  const calendarCells: (number | null)[] = [
    ...Array(monthInfo.firstWeekday).fill(null),
    ...Array.from({ length: monthInfo.days }, (_, i) => i + 1),
  ];
  const openDatePicker = () => {
    try {
      const selected = parseBs(date);
      setCalendarYear(selected.year);
      setCalendarMonth(selected.month);
    } catch {
      const current = todayBs().split('-').map(Number);
      setCalendarYear(current[0]);
      setCalendarMonth(current[1]);
    }
    setShowDatePicker(true);
  };
  const changeCalendarMonth = (delta: number) => {
    const next = new Date(calendarYear, calendarMonth - 1 + delta, 1);
    const year = next.getFullYear();
    const month = next.getMonth() + 1;
    if (!getBsMonth(year, month).days) return;
    setCalendarYear(year);
    setCalendarMonth(month);
  };

  return (
    <Screen transparent scroll={false} style={styles.modalOverlay}>
      <View style={[styles.popup, { backgroundColor: theme.card }]}>
      <AppHeader title={editing ? t('Edit Bill') : t('Add Bill')} onBack={() => navigation.goBack()} center />
      <ScrollView
        style={styles.formScroll}
        contentContainerStyle={styles.formContent}
        showsVerticalScrollIndicator
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
      >
      <Card>
        <TextField label={t('Bill Name')} placeholder="e.g. Electricity" value={name} onChangeText={setNameInput} />
        <Text style={[styles.label, { color: theme.text }]}>{t('Category')}</Text>
        <TouchableOpacity
          style={[styles.select, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() => setShowCategories(!showCategories)}
        >
          <Icon name={meta.icon} size={18} color={meta.tint} />
          <Text style={{ flex: 1, color: theme.text }}>{t(category)}</Text>
          <Icon name="mdi:chevron-down" size={18} color={theme.muted} />
        </TouchableOpacity>
        {showCategories && (
          <View style={[styles.options, { borderColor: theme.border }]}>
            {categories.map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => {
                  setCategory(item);
                  setShowCategories(false);
                }}
                style={[styles.option, { backgroundColor: theme.card, borderBottomColor: theme.border }]}
              >
                <Text style={{ color: theme.text }}>{t(item)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        {electricity ? (
          <>
            {rooms.map((room, index) => (
              <View key={room.id} style={[styles.room, { borderColor: theme.border }]}>
                <View style={styles.roomHeader}>
                  <Text style={[styles.roomTitle, { color: theme.text }]}>Room {index + 1}</Text>
                  {rooms.length > 1 && <TouchableOpacity onPress={() => setRooms((items) => items.filter((item) => item.id !== room.id))}><Icon name="mdi:delete" size={20} color={theme.muted} /></TouchableOpacity>}
                </View>
                <TextField label={t('Room Name')} placeholder="e.g. Ground Floor" value={room.name} onChangeText={(value) => setRooms((items) => items.map((item) => item.id === room.id ? { ...item, name: value } : item))} />
                {!room.inherited && <TextField label={t('Previous Reading (unit)')} placeholder="0" value={room.previous} onChangeText={(value) => setRooms((items) => items.map((item) => item.id === room.id ? { ...item, previous: value } : item))} keyboardType="decimal-pad" />}
                <TextField label={t('Current Reading (unit)')} placeholder="0" value={room.current} onChangeText={(value) => setRooms((items) => items.map((item) => item.id === room.id ? { ...item, current: value } : item))} keyboardType="decimal-pad" />
                <View style={styles.roomReadings}>
                  <Text style={[styles.roomUnits, { color: theme.primary }]}>
                    {t('Units used')}: {roomUnits[index] >= 0 ? localizeDigits(roomUnits[index].toFixed(2), language) : t('Invalid')}
                  </Text>
                  <Text style={[styles.roomUnits, { color: theme.primary }]}>
                    {t('Previous reading')}: {room.previous === '' ? '—' : localizeDigits(room.previous, language)}
                  </Text>
                </View>
              </View>
            ))}
            <TouchableOpacity style={[styles.addRoom, { borderColor: theme.primary }]} onPress={() => setRooms((items) => [...items, { id: roomId(), name: `Room ${items.length + 1}`, previous: '', current: '' }])}>
              <Icon name="mdi:plus" size={18} color={theme.primary} />
              <Text style={{ color: theme.primary, fontWeight: '700' }}>Add Room</Text>
            </TouchableOpacity>
            <TextField label={t('Rate per Unit')} placeholder="0.00" value={rate} onChangeText={setRateInput} keyboardType="decimal-pad" />
            <View style={[styles.preview, { backgroundColor: theme.primarySoft }]}>
              <Text style={[styles.previewText, { color: theme.primary }]}>Units: {units >= 0 ? units.toFixed(2) : 'Invalid'}</Text>
              <Text style={[styles.previewText, { color: theme.primary }]}>Amount: {calculated == null ? '—' : money(calculated)}</Text>
            </View>
          </>
        ) : (
          <TextField label={t('Amount')} placeholder="0.00" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        )}
        <Text style={[styles.label, { color: theme.text }]}>{t('Date')}</Text>
        <TouchableOpacity onPress={openDatePicker} style={[styles.dateField, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Icon name="mdi:calendar-month-outline" size={19} color={theme.primary} />
          <Text style={{ flex: 1, color: theme.text }}>{localizeDigits(date, language)}</Text>
          <Icon name="mdi:chevron-down" size={18} color={theme.muted} />
        </TouchableOpacity>
        <View style={styles.repeat}>
          <Icon name="mdi:calendar-sync-outline" size={20} color={theme.muted} />
          <Text style={{ flex: 1, color: theme.text }}>{t('Repeat Monthly')}</Text>
          <Switch value={repeat} onValueChange={setRepeat} trackColor={{ true: theme.primary }} />
        </View>
        <TextField label={t('Notes (Optional)')} placeholder="Add a note..." value={notes} onChangeText={setNotes} />
      </Card>
      </ScrollView>
      <Button title={isSaving ? t('Saving…') : t(editing ? 'Save Changes' : 'Save Bill')} onPress={save} disabled={isSaving} style={{ marginTop: 16 }} />
      {editing && <Button title={t('Delete Bill')} variant="outline" onPress={deleteBill} disabled={isSaving} style={{ marginTop: 10 }} />}
      </View>
      <Modal visible={showDatePicker} transparent animationType="slide" onRequestClose={() => setShowDatePicker(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.datePicker, { backgroundColor: theme.card }]}>
            <View style={styles.datePickerHeader}>
              <Text style={[styles.datePickerTitle, { color: theme.text }]}>{t('Select Date')}</Text>
              <TouchableOpacity onPress={() => setShowDatePicker(false)}><Text style={{ color: theme.primary, fontWeight: '700' }}>{t('Done')}</Text></TouchableOpacity>
            </View>
            <View style={styles.monthNav}>
              <TouchableOpacity onPress={() => changeCalendarMonth(-1)}><Icon name="mdi:chevron-left" size={22} /></TouchableOpacity>
              <Text style={[styles.monthTitle, { color: theme.text }]}>{bsMonthLabel(calendarYear, calendarMonth, language)}</Text>
              <TouchableOpacity onPress={() => changeCalendarMonth(1)}><Icon name="mdi:chevron-right" size={22} /></TouchableOpacity>
            </View>
            <View style={styles.calendarGrid}>
              {(language === 'ne' ? BS_WEEKDAYS_NE : BS_WEEKDAYS_EN).map((day) => <Text key={day} style={[styles.weekday, { color: theme.muted }]}>{day}</Text>)}
              {calendarCells.map((day, index) => {
                const value = day ? `${calendarYear}-${String(calendarMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}` : '';
                  const selected = value === date;
                return <TouchableOpacity key={index} disabled={!day} onPress={() => { setDate(value); setShowDatePicker(false); }} style={[styles.dateCell, selected && { backgroundColor: theme.primarySoft, borderColor: theme.primary, borderWidth: 1 }]}>
                  {day && <Text style={{ color: theme.text, fontWeight: selected ? '800' : '400' }}>{localizeDigits(String(day), language)}</Text>}
                </TouchableOpacity>;
              })}
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flexGrow: 1, justifyContent: 'center', backgroundColor: 'rgba(15, 23, 42, 0.55)', paddingVertical: 22 },
  popup: { borderRadius: 22, padding: 4, height: '94%', overflow: 'hidden' },
  formScroll: { flex: 1 },
  formContent: { paddingBottom: 2 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, marginBottom: 8 },
  options: { borderWidth: 1, borderRadius: 12, marginBottom: 14, overflow: 'hidden' },
  option: { paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1 },
  repeat: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  dateField: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, marginBottom: 14 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  datePicker: { borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 30 },
  datePickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  datePickerTitle: { fontSize: 18, fontWeight: '800' },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  monthTitle: { fontSize: 16, fontWeight: '700' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: '14.28%', textAlign: 'center', fontSize: 11, marginBottom: 8 },
  dateCell: { width: '14.28%', height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  preview: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderRadius: 12, marginBottom: 14 },
  previewText: { fontWeight: '700' },
  room: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12 },
  roomHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  roomTitle: { fontSize: 14, fontWeight: '800' },
  roomReadings: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  roomUnits: { fontSize: 12, fontWeight: '700', marginBottom: 2 },
  addRoom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 12, paddingVertical: 11, marginBottom: 14 },
});
