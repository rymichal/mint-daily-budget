import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Delete,
  Sparkles,
} from 'lucide-react-native';
import { useBudgetData } from '../db/BudgetDataContext';
import { useTheme } from '../theme/ThemeContext';
import { RADII } from '../theme/tokens';
import {
  applyKeypadInput,
  formatKeypadDisplay,
  KeypadKey,
  parseDollarsToCents,
} from '../utils/budget';
import {
  daysInMonth,
  firstDayOfWeek,
  formatMonthTitle,
  formatNiceDate,
  formatYMD,
  getTodayYMD,
  parseYMD,
  shiftMonth,
} from '../utils/dates';
import { CategoryIcon, getCategoryColor } from './CategoryIcons';

const KEYPAD_ROWS: KeypadKey[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'backspace'],
];

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function QuickAddModal() {
  const { theme, showDevBadges } = useTheme();
  const {
    categories,
    quickAdd,
    closeQuickAdd,
    addTransaction,
    editTransaction,
    deleteTransaction,
  } = useBudgetData();

  const editing = quickAdd.editingTransaction;
  const todayYMD = useMemo(() => getTodayYMD(), []);

  const [amountStr, setAmountStr] = useState<string>(() => {
    if (!editing) return '0';
    return (editing.amountCents / 100).toFixed(2).replace(/\.00$/, '');
  });
  const [categoryId, setCategoryId] = useState<string>(
    () => editing?.categoryId ?? categories[0]?.id ?? 'cat_groceries'
  );
  const [dateYMD, setDateYMD] = useState<string>(
    () => editing?.date ?? quickAdd.presetDate ?? todayYMD
  );
  const [note, setNote] = useState<string>(() => editing?.note ?? '');
  const [excludeFromBudget, setExcludeFromBudget] = useState<boolean>(
    () => editing?.excludeFromBudget ?? false
  );
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickerYear, setPickerYear] = useState<number>(
    () => parseYMD(editing?.date ?? quickAdd.presetDate ?? todayYMD).year
  );
  const [pickerMonth, setPickerMonth] = useState<number>(
    () => parseYMD(editing?.date ?? quickAdd.presetDate ?? todayYMD).month
  );
  const [saving, setSaving] = useState(false);

  const amountCents = parseDollarsToCents(amountStr);
  const canSave = amountCents !== null && amountCents > 0 && !saving;

  const handleKeyPress = (key: KeypadKey) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setAmountStr((prev) => applyKeypadInput(prev, key));
  };

  const handleSelectDate = (ymd: string) => {
    void Haptics.selectionAsync();
    const p = parseYMD(ymd);
    setDateYMD(ymd);
    setPickerYear(p.year);
    setPickerMonth(p.month);
    setShowDatePicker(false);
  };

  const handleQuickYesterday = () => {
    const t = parseYMD(todayYMD);
    const y = new Date(t.year, t.month - 1, t.day - 1);
    handleSelectDate(formatYMD(y.getFullYear(), y.getMonth() + 1, y.getDate()));
  };

  const handleShiftPickerMonth = (delta: number) => {
    void Haptics.selectionAsync();
    const next = shiftMonth(pickerYear, pickerMonth, delta);
    setPickerYear(next.year);
    setPickerMonth(next.month);
  };

  const handleSave = async () => {
    const cents = parseDollarsToCents(amountStr);
    if (cents === null || cents <= 0) {
      Alert.alert('Enter an Amount', 'Please enter an amount greater than $0.');
      return;
    }
    const resolvedCategoryId =
      categoryId || categories[0]?.id || 'cat_groceries';
    setSaving(true);
    try {
      if (editing) {
        await editTransaction(editing.id, {
          amountCents: cents,
          categoryId: resolvedCategoryId,
          date: dateYMD,
          note,
          excludeFromBudget,
          status:
            editing.status === 'pending_review' ? 'confirmed' : undefined,
          merchant: editing.merchant,
        });
      } else {
        await addTransaction({
          amountCents: cents,
          categoryId: resolvedCategoryId,
          date: dateYMD,
          note,
          excludeFromBudget,
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      closeQuickAdd();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editing) return;
    Alert.alert('Delete Expense?', 'This will remove the transaction from your budget.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          void deleteTransaction(editing.id).then(closeQuickAdd);
        },
      },
    ]);
  };

  const handleQuickTypeStub = () => {
    void Haptics.selectionAsync();
    Alert.alert(
      'Voice & Quick Type · Planned for M5',
      'In Milestone 5 you will be able to type or speak phrases like "spent 50 at target on video game" and pre-fill this sheet automatically.',
      [{ text: 'Got it' }]
    );
  };

  // Mini calendar cells for inline date picker
  const pickerCells = useMemo(() => {
    const lead = firstDayOfWeek(pickerYear, pickerMonth);
    const total = daysInMonth(pickerYear, pickerMonth);
    const arr: (string | null)[] = [];
    for (let i = 0; i < lead; i++) arr.push(null);
    for (let d = 1; d <= total; d++) arr.push(formatYMD(pickerYear, pickerMonth, d));
    return arr;
  }, [pickerYear, pickerMonth]);

  return (
    <Modal
      visible={quickAdd.visible}
      transparent
      animationType="slide"
      onRequestClose={closeQuickAdd}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalWrap}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}
          onPress={closeQuickAdd}
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.sheetBg,
              borderTopColor: theme.border,
            },
          ]}
        >
          {/* Top Bar */}
          <View style={styles.topBar}>
            <Pressable onPress={closeQuickAdd} hitSlop={10}>
              <Text style={[styles.topAction, { color: theme.textMuted }]}>
                Cancel
              </Text>
            </Pressable>
            <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />
            {editing ? (
              <Pressable onPress={handleDelete} hitSlop={10}>
                <Text style={[styles.topAction, { color: theme.bad }]}>
                  Delete
                </Text>
              </Pressable>
            ) : showDevBadges ? (
              <Pressable
                onPress={handleQuickTypeStub}
                hitSlop={8}
                style={[
                  styles.quickTypePill,
                  {
                    backgroundColor: theme.plannedBg,
                    borderColor: theme.plannedBorder,
                  },
                ]}
              >
                <Sparkles size={12} color={theme.plannedText} strokeWidth={2} />
                <Text style={[styles.quickTypeText, { color: theme.plannedText }]}>
                  AI · M5
                </Text>
              </Pressable>
            ) : (
              <View style={styles.topSpacer} />
            )}
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.sheetBody}
          >
            {/* Amount + Date Chip */}
            <View style={styles.amountRow}>
              <Text
                style={[styles.amountText, { color: theme.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatKeypadDisplay(amountStr)}
              </Text>
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  setShowDatePicker((v) => !v);
                }}
                style={({ pressed }) => [
                  styles.dateChip,
                  {
                    backgroundColor: showDatePicker
                      ? theme.accentSoft
                      : theme.surfaceAlt,
                    borderColor: showDatePicker ? theme.accent : theme.border,
                  },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <CalendarIcon size={14} color={theme.accent} strokeWidth={2} />
                <Text style={[styles.dateChipText, { color: theme.text }]}>
                  {formatNiceDate(dateYMD, todayYMD)}
                </Text>
              </Pressable>
            </View>

            {/* Inline Compact Date Picker */}
            {showDatePicker ? (
              <View
                style={[
                  styles.datePickerCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                  },
                ]}
              >
                <View style={styles.dateQuickRow}>
                  <Pressable
                    onPress={() => handleSelectDate(todayYMD)}
                    style={[
                      styles.dateQuickBtn,
                      {
                        backgroundColor:
                          dateYMD === todayYMD ? theme.ctaBg : theme.surfaceAlt,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dateQuickText,
                        {
                          color:
                            dateYMD === todayYMD ? theme.ctaText : theme.textSec,
                        },
                      ]}
                    >
                      Today
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleQuickYesterday}
                    style={[
                      styles.dateQuickBtn,
                      { backgroundColor: theme.surfaceAlt },
                    ]}
                  >
                    <Text style={[styles.dateQuickText, { color: theme.textSec }]}>
                      Yesterday
                    </Text>
                  </Pressable>
                  <View style={styles.pickerNav}>
                    <Pressable
                      onPress={() => handleShiftPickerMonth(-1)}
                      hitSlop={8}
                      style={[
                        styles.pickerNavBtn,
                        { backgroundColor: theme.surfaceAlt },
                      ]}
                    >
                      <ChevronLeft size={14} color={theme.textSec} strokeWidth={2} />
                    </Pressable>
                    <Text style={[styles.pickerMonthLabel, { color: theme.text }]}>
                      {formatMonthTitle(pickerYear, pickerMonth)}
                    </Text>
                    <Pressable
                      onPress={() => handleShiftPickerMonth(1)}
                      hitSlop={8}
                      style={[
                        styles.pickerNavBtn,
                        { backgroundColor: theme.surfaceAlt },
                      ]}
                    >
                      <ChevronRight size={14} color={theme.textSec} strokeWidth={2} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.miniWeekRow}>
                  {WEEKDAY_LETTERS.map((w, i) => (
                    <Text
                      key={`${w}-${i}`}
                      style={[styles.miniWeekText, { color: theme.textMuted }]}
                    >
                      {w}
                    </Text>
                  ))}
                </View>

                <View style={styles.miniGrid}>
                  {pickerCells.map((cell, idx) => {
                    if (!cell) {
                      return <View key={`empty-${idx}`} style={styles.miniCell} />;
                    }
                    const dayNum = parseYMD(cell).day;
                    const isSel = cell === dateYMD;
                    const isToday = cell === todayYMD;
                    return (
                      <Pressable
                        key={cell}
                        onPress={() => handleSelectDate(cell)}
                        style={[
                          styles.miniCell,
                          isSel && { backgroundColor: theme.selBg },
                          isToday &&
                            !isSel && {
                              borderWidth: 1,
                              borderColor: theme.todayRing,
                            },
                        ]}
                      >
                        <Text
                          style={[
                            styles.miniCellText,
                            {
                              color: isSel
                                ? theme.selText
                                : isToday
                                  ? theme.todayText
                                  : theme.text,
                              fontWeight: isSel || isToday ? '700' : '500',
                            },
                          ]}
                        >
                          {dayNum}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Horizontal Category Pills */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.catStrip}
            >
              {categories.map((cat) => {
                const color = getCategoryColor(cat, theme.mode);
                const active = cat.id === categoryId;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setCategoryId(cat.id);
                    }}
                    style={({ pressed }) => [
                      styles.catPill,
                      {
                        backgroundColor: active
                          ? `${color}26`
                          : theme.surfaceAlt,
                        borderColor: active ? color : 'transparent',
                      },
                      pressed && { transform: [{ scale: 0.96 }] },
                    ]}
                  >
                    <CategoryIcon name={cat.icon} size={15} color={color} />
                    <Text
                      style={[
                        styles.catPillText,
                        { color: active ? theme.text : theme.textSec },
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Optional Note Input */}
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Add note (optional, e.g. Trader Joe's)"
              placeholderTextColor={theme.textMuted}
              returnKeyType="done"
              maxLength={80}
              style={[
                styles.noteInput,
                {
                  backgroundColor: theme.surface,
                  color: theme.text,
                  borderColor: theme.border,
                },
              ]}
            />

            {/* Exclude from Monthly Budget Toggle */}
            <View
              style={[
                styles.excludeRow,
                {
                  backgroundColor: excludeFromBudget
                    ? theme.warnSoft
                    : theme.surface,
                  borderColor: excludeFromBudget
                    ? theme.warn
                    : theme.border,
                },
              ]}
            >
              <View style={styles.excludeCopy}>
                <Text style={[styles.excludeTitle, { color: theme.text }]}>
                  Exclude from monthly budget
                </Text>
                <Text style={[styles.excludeSub, { color: theme.textMuted }]}>
                  Saved in history, won&apos;t count against cap
                </Text>
              </View>
              <Switch
                value={excludeFromBudget}
                onValueChange={(val) => {
                  void Haptics.selectionAsync();
                  setExcludeFromBudget(val);
                }}
                trackColor={{ false: theme.track, true: theme.warn }}
                thumbColor={theme.surface}
              />
            </View>

            {/* Tactile Pill Numeric Keypad */}
            <View style={styles.keypad}>
              {KEYPAD_ROWS.map((row, rowIdx) => (
                <View key={`row-${rowIdx}`} style={styles.keypadRow}>
                  {row.map((key) => (
                    <Pressable
                      key={key}
                      onPress={() => handleKeyPress(key)}
                      style={({ pressed }) => [
                        styles.keyBtn,
                        { backgroundColor: theme.keyBg },
                        pressed && {
                          transform: [{ scale: 0.95 }],
                          opacity: 0.8,
                        },
                      ]}
                    >
                      {key === 'backspace' ? (
                        <Delete size={20} color={theme.text} strokeWidth={2} />
                      ) : (
                        <Text style={[styles.keyText, { color: theme.text }]}>
                          {key}
                        </Text>
                      )}
                    </Pressable>
                  ))}
                </View>
              ))}
            </View>

            {/* Primary Save CTA */}
            <Pressable
              disabled={!canSave}
              onPress={() => void handleSave()}
              style={({ pressed }) => [
                styles.saveBtn,
                {
                  backgroundColor: theme.ctaBg,
                  opacity: !canSave ? 0.38 : pressed ? 0.9 : 1,
                },
              ]}
            >
              <Text style={[styles.saveBtnText, { color: theme.ctaText }]}>
                {editing
                  ? editing.status === 'pending_review'
                    ? 'Approve & Save'
                    : 'Save Changes'
                  : 'Save Expense'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalWrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 24,
    maxHeight: '92%',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  topAction: {
    fontSize: 13,
    fontWeight: '600',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  topSpacer: {
    width: 48,
  },
  quickTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  quickTypeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  sheetBody: {
    gap: 12,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 2,
  },
  amountText: {
    fontSize: 40,
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  dateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  dateChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  datePickerCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  dateQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  dateQuickBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  dateQuickText: {
    fontSize: 11,
    fontWeight: '600',
  },
  pickerNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 'auto',
  },
  pickerNavBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerMonthLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  miniWeekRow: {
    flexDirection: 'row',
  },
  miniWeekText: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
  },
  miniGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  miniCell: {
    width: '14.285%',
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniCellText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  catStrip: {
    gap: 8,
    paddingVertical: 2,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1.5,
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  noteInput: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13,
  },
  excludeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  excludeCopy: {
    flex: 1,
    gap: 1,
  },
  excludeTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  excludeSub: {
    fontSize: 11,
  },
  keypad: {
    gap: 8,
    paddingTop: 2,
  },
  keypadRow: {
    flexDirection: 'row',
    gap: 8,
  },
  keyBtn: {
    flex: 1,
    height: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 20,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  saveBtn: {
    height: 50,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
