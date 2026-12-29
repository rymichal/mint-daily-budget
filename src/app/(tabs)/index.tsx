import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react-native';
import { CategoryIcon, getCategoryColor } from '../../components/CategoryIcons';
import { DevBadge } from '../../components/DevStatus';
import { MonthJumpModal } from '../../components/MonthJumpModal';
import { PendingInboxModal } from '../../components/PendingInboxModal';
import { useBudgetData } from '../../db/BudgetDataContext';
import { useTheme } from '../../theme/ThemeContext';
import { RADII } from '../../theme/tokens';
import {
  computeMonthStats,
  formatMoney,
  formatWholeOrCents,
} from '../../utils/budget';
import {
  daysInMonth,
  firstDayOfWeek,
  formatNiceDate,
  formatYM,
  formatYMD,
  getTodayYMD,
  MONTH_NAMES,
  parseYMD,
} from '../../utils/dates';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function CalendarScreen() {
  const { theme } = useTheme();
  const {
    viewYear,
    viewMonth,
    selectedDate,
    allCategoriesById,
    monthTransactions,
    pendingTransactions,
    getBudgetForMonth,
    setSelectedDate,
    setViewYearMonth,
    goToPrevMonth,
    goToNextMonth,
    jumpToToday,
    openQuickAdd,
    openEditTransaction,
  } = useBudgetData();
  const insets = useSafeAreaInsets();
  const [jumpOpen, setJumpOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);

  const todayYMD = useMemo(() => getTodayYMD(), []);
  const monthKey = formatYM(viewYear, viewMonth);
  const budgetCents = getBudgetForMonth(monthKey);

  const stats = useMemo(
    () =>
      computeMonthStats(
        viewYear,
        viewMonth,
        monthTransactions,
        budgetCents,
        todayYMD
      ),
    [viewYear, viewMonth, monthTransactions, budgetCents, todayYMD]
  );

  const calendarCells = useMemo(() => {
    const lead = firstDayOfWeek(viewYear, viewMonth);
    const total = daysInMonth(viewYear, viewMonth);
    const arr: (string | null)[] = [];
    for (let i = 0; i < lead; i++) arr.push(null);
    for (let d = 1; d <= total; d++) arr.push(formatYMD(viewYear, viewMonth, d));
    return arr;
  }, [viewYear, viewMonth]);

  const selectedDayTransactions = useMemo(
    () => monthTransactions.filter((t) => t.date === selectedDate),
    [monthTransactions, selectedDate]
  );
  const selectedDayTotal = useMemo(
    () =>
      selectedDayTransactions.reduce(
        (sum, t) => (t.excludeFromBudget ? sum : sum + t.amountCents),
        0
      ),
    [selectedDayTransactions]
  );
  const selectedDayExcludedTotal = useMemo(
    () =>
      selectedDayTransactions.reduce(
        (sum, t) => (t.excludeFromBudget ? sum + t.amountCents : sum),
        0
      ),
    [selectedDayTransactions]
  );

  const pctBar = Math.min(100, Math.max(0, stats.pctUsed));
  const barColor =
    stats.remainingCents < 0
      ? theme.bad
      : stats.pctUsed > 85
        ? theme.warn
        : theme.accent;

  const dailyPillText = stats.isPastMonth
    ? `Avg ${formatMoney(stats.avgDailySpentCents)}/d`
    : `${
        stats.remainingCents < 0
          ? '$0'
          : formatWholeOrCents(stats.dailySafeCents)
      }/day · ${stats.daysLeft}d`;

  const todayParsed = parseYMD(todayYMD);
  const isViewingTodayMonth =
    viewYear === todayParsed.year && viewMonth === todayParsed.month;

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.bg }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 104,
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Editorial Left-Aligned Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            setJumpOpen(true);
          }}
          style={styles.titleWrap}
        >
          <View style={styles.titleRow}>
            <Text style={[styles.monthTitle, { color: theme.text }]}>
              {MONTH_NAMES[viewMonth - 1]}{' '}
              <Text style={[styles.yearTitle, { color: theme.textMuted }]}>
                {viewYear}
              </Text>
            </Text>
            <ChevronDown size={16} color={theme.textMuted} strokeWidth={2} />
          </View>
          {!isViewingTodayMonth ? (
            <Text style={[styles.jumpHint, { color: theme.accent }]}>
              Tap to jump year / today
            </Text>
          ) : null}
        </Pressable>

        <View style={styles.headerRight}>
          <DevBadge stage="live" milestone="MVP" />
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              goToPrevMonth();
            }}
            accessibilityLabel="Previous month"
            style={({ pressed }) => [
              styles.circleBtn,
              {
                backgroundColor: theme.surface,
                borderColor: theme.cardBorder,
              },
              pressed && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <ChevronLeft size={16} color={theme.textSec} strokeWidth={2} />
          </Pressable>
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              goToNextMonth();
            }}
            accessibilityLabel="Next month"
            style={({ pressed }) => [
              styles.circleBtn,
              {
                backgroundColor: theme.surface,
                borderColor: theme.cardBorder,
              },
              pressed && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <ChevronRight size={16} color={theme.textSec} strokeWidth={2} />
          </Pressable>
        </View>
      </View>

      {/* Pending Auto-Capture Review Banner (M6) */}
      {pendingTransactions.length > 0 ? (
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            setInboxOpen(true);
          }}
          style={({ pressed }) => [
            styles.pendingBanner,
            {
              backgroundColor: theme.accentSoft,
              borderColor: theme.accent,
            },
            pressed && { opacity: 0.85 },
          ]}
        >
          <View style={styles.pendingBannerLeft}>
            <Bell size={15} color={theme.accent} strokeWidth={2.2} />
            <Text style={[styles.pendingBannerText, { color: theme.text }]}>
              {pendingTransactions.length} pending Venmo/Amex expense
              {pendingTransactions.length === 1 ? '' : 's'}
            </Text>
          </View>
          <Text style={[styles.pendingBannerAction, { color: theme.accent }]}>
            Review →
          </Text>
        </Pressable>
      ) : null}

      {/* Unified Budget Strip Card */}
      <View
        style={[
          styles.stripCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <View style={styles.stripTop}>
          <View style={styles.remainingRow}>
            <Text
              style={[
                styles.remainingValue,
                {
                  color: stats.remainingCents < 0 ? theme.bad : theme.text,
                },
              ]}
            >
              {stats.remainingCents < 0 ? '-' : ''}
              {formatMoney(Math.abs(stats.remainingCents))}
            </Text>
            <Text style={[styles.remainingLabel, { color: theme.textMuted }]}>
              {stats.remainingCents < 0 ? 'over cap' : 'left'}
            </Text>
          </View>
          <View
            style={[
              styles.dailyPill,
              { backgroundColor: theme.surfaceAlt },
            ]}
          >
            <Text style={[styles.dailyPillText, { color: theme.textSec }]}>
              {dailyPillText}
            </Text>
          </View>
        </View>

        <View style={[styles.progressTrack, { backgroundColor: theme.track }]}>
          <View
            style={[
              styles.progressFill,
              { width: `${pctBar}%`, backgroundColor: barColor },
            ]}
          />
        </View>
      </View>

      {/* Unified Spend-Heatmap Calendar Card */}
      <View
        style={[
          styles.calendarCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <View style={styles.weekdayRow}>
          {WEEKDAYS.map((day, idx) => (
            <Text
              key={`${day}-${idx}`}
              style={[styles.weekdayText, { color: theme.textMuted }]}
            >
              {day}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {calendarCells.map((ymd, idx) => {
            if (!ymd) {
              return <View key={`empty-${idx}`} style={styles.dayCellWrap} />;
            }
            const dayNum = parseYMD(ymd).day;
            const cents = stats.byDay[ymd] ?? 0;
            const exclCents = stats.byDayExcluded[ymd] ?? 0;
            const isSel = ymd === selectedDate;
            const isToday = ymd === todayYMD;

            let bg = 'transparent';
            if (cents > 0) {
              if (cents <= stats.dailyTargetCents * 0.7) bg = theme.heatLow;
              else if (cents <= stats.dailyTargetCents * 1.4) bg = theme.heatMid;
              else bg = theme.heatHigh;
            }
            if (isSel) bg = theme.selBg;

            const numColor = isSel
              ? theme.selText
              : isToday
                ? theme.todayText
                : theme.text;
            const subColor =
              cents > 0
                ? isSel
                  ? theme.selSub
                  : theme.textSec
                : theme.textMuted;
            const displayAmt =
              cents > 0
                ? formatMoney(cents, true)
                : exclCents > 0
                  ? `(${formatMoney(exclCents, true)})`
                  : '·';

            return (
              <View key={ymd} style={styles.dayCellWrap}>
                <Pressable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSelectedDate(ymd);
                  }}
                  style={({ pressed }) => [
                    styles.dayCell,
                    { backgroundColor: bg },
                    isSel && {
                      borderWidth: 1.5,
                      borderColor: theme.selRing,
                    },
                    isToday &&
                      !isSel && {
                        borderWidth: 1.5,
                        borderColor: theme.todayRing,
                      },
                    pressed && { transform: [{ scale: 0.94 }] },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayNum,
                      {
                        color: numColor,
                        fontWeight: isSel || isToday ? '700' : '500',
                      },
                    ]}
                  >
                    {dayNum}
                  </Text>
                  <Text
                    style={[
                      styles.dayAmt,
                      {
                        color: subColor,
                        opacity: cents > 0 ? 1 : exclCents > 0 ? 0.72 : 0.45,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {displayAmt}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>

      {/* Unified Selected Day Transactions Card */}
      <View
        style={[
          styles.dayCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <View
          style={[
            styles.dayHeader,
            { borderBottomColor: theme.border },
          ]}
        >
          <Text style={[styles.dayHeaderTitle, { color: theme.text }]}>
            {formatNiceDate(selectedDate, todayYMD)}
          </Text>
          <View style={styles.dayHeaderRight}>
            <Text
              style={[
                styles.dayHeaderTotal,
                {
                  color:
                    selectedDayTotal > 0 ? theme.textSec : theme.textMuted,
                },
              ]}
            >
              {formatMoney(selectedDayTotal)}
              {selectedDayExcludedTotal > 0
                ? ` (+${formatMoney(selectedDayExcludedTotal, true)} excl)`
                : ''}
            </Text>
            <Pressable
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                openQuickAdd(selectedDate);
              }}
              style={({ pressed }) => [
                styles.inlineAddBtn,
                { backgroundColor: theme.accentSoft },
                pressed && { opacity: 0.75 },
              ]}
            >
              <Plus size={13} color={theme.accent} strokeWidth={2.5} />
              <Text style={[styles.inlineAddText, { color: theme.accent }]}>
                Add
              </Text>
            </Pressable>
          </View>
        </View>

        {selectedDayTransactions.length === 0 ? (
          <View style={styles.emptyDay}>
            <Text style={[styles.emptyDayText, { color: theme.textMuted }]}>
              No expenses logged for this day
            </Text>
          </View>
        ) : (
          <View>
            {selectedDayTransactions.map((txn, idx) => {
              const cat = allCategoriesById[txn.categoryId];
              const color = cat
                ? getCategoryColor(cat, theme.mode)
                : theme.textMuted;
              const catName = cat?.name ?? 'Other';

              return (
                <Pressable
                  key={txn.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    openEditTransaction(txn);
                  }}
                  style={({ pressed }) => [
                    styles.txnRow,
                    idx > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: theme.border,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <View style={styles.txnLeft}>
                    <View
                      style={[
                        styles.txnIconWrap,
                        { backgroundColor: `${color}22` },
                      ]}
                    >
                      <CategoryIcon
                        name={cat?.icon ?? 'tag'}
                        size={16}
                        color={color}
                      />
                    </View>
                    <View style={styles.txnCopy}>
                      <Text
                        style={[
                          styles.txnTitle,
                          {
                            color: txn.excludeFromBudget
                              ? theme.textSec
                              : theme.text,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {txn.note || catName}
                      </Text>
                      <View style={styles.txnSubRow}>
                        <Text
                          style={[styles.txnSub, { color: theme.textMuted }]}
                          numberOfLines={1}
                        >
                          {catName}
                        </Text>
                        {txn.excludeFromBudget ? (
                          <View
                            style={[
                              styles.excludedPill,
                              { backgroundColor: theme.warnSoft },
                            ]}
                          >
                            <Text
                              style={[
                                styles.excludedPillText,
                                { color: theme.warn },
                              ]}
                            >
                              Not in budget
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.txnAmount,
                      {
                        color: txn.excludeFromBudget
                          ? theme.textMuted
                          : theme.text,
                        textDecorationLine: txn.excludeFromBudget
                          ? 'line-through'
                          : 'none',
                      },
                    ]}
                  >
                    {formatMoney(txn.amountCents)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <MonthJumpModal
        key={jumpOpen ? `${viewYear}-${viewMonth}` : 'closed'}
        visible={jumpOpen}
        currentYear={viewYear}
        currentMonth={viewMonth}
        onClose={() => setJumpOpen(false)}
        onSelect={setViewYearMonth}
        onJumpToday={jumpToToday}
      />

      <PendingInboxModal
        visible={inboxOpen}
        onClose={() => setInboxOpen(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  titleWrap: {
    flexShrink: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  monthTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  yearTitle: {
    fontWeight: '400',
  },
  jumpHint: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  circleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stripCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  pendingBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  pendingBannerText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pendingBannerAction: {
    fontSize: 12,
    fontWeight: '700',
  },
  stripTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  remainingRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexShrink: 1,
  },
  remainingValue: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  remainingLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  dailyPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  dailyPillText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  calendarCard: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayText: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    paddingBottom: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellWrap: {
    width: '14.285%',
    padding: 2,
  },
  dayCell: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayNum: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  dayAmt: {
    fontSize: 10,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  dayCard: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  dayHeaderTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  dayHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dayHeaderTotal: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  inlineAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  inlineAddText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyDay: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  emptyDayText: {
    fontSize: 12,
  },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  txnLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  txnIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txnCopy: {
    flex: 1,
    gap: 2,
  },
  txnTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  txnSub: {
    fontSize: 12,
  },
  txnSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  excludedPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: RADII.pill,
  },
  excludedPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  txnAmount: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
