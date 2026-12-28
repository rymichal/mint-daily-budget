import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Plus,
} from 'lucide-react-native';
import { CategoryIcon, getCategoryColor } from '../../components/CategoryIcons';
import { DevBadge } from '../../components/DevStatus';
import { MonthJumpModal } from '../../components/MonthJumpModal';
import { useBudgetData } from '../../db/BudgetDataContext';
import { useTheme } from '../../theme/ThemeContext';
import { RADII } from '../../theme/tokens';
import {
  computeMonthStats,
  formatMoney,
  formatWholeOrCents,
} from '../../utils/budget';
import {
  formatYM,
  getTodayYMD,
  MONTH_NAMES,
} from '../../utils/dates';

export default function BudgetScreen() {
  const { theme } = useTheme();
  const {
    viewYear,
    viewMonth,
    allCategoriesById,
    monthTransactions,
    getBudgetForMonth,
    setViewYearMonth,
    goToPrevMonth,
    goToNextMonth,
    jumpToToday,
    openQuickAdd,
    openEditTransaction,
  } = useBudgetData();
  const insets = useSafeAreaInsets();
  const [expandedCategoryId, setExpandedCategoryId] = useState<string | null>(
    null
  );
  const [jumpOpen, setJumpOpen] = useState(false);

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

  const txnsByCategory = useMemo(() => {
    const map: Record<string, typeof monthTransactions> = {};
    for (const t of monthTransactions) {
      if (t.excludeFromBudget) continue;
      if (!map[t.categoryId]) map[t.categoryId] = [];
      map[t.categoryId].push(t);
    }
    return map;
  }, [monthTransactions]);

  const excludedTxns = useMemo(
    () => monthTransactions.filter((t) => t.excludeFromBudget),
    [monthTransactions]
  );

  const paceMeta = useMemo(() => {
    if (stats.isFutureMonth) {
      return {
        label: 'Upcoming',
        color: theme.accent,
        bg: theme.accentSoft,
      };
    }
    if (stats.remainingCents < 0) {
      return {
        label: 'Over cap',
        color: theme.bad,
        bg: theme.badSoft,
      };
    }
    if (stats.paceDiffCents >= 0) {
      return {
        label: 'On track',
        color: theme.good,
        bg: theme.goodSoft,
      };
    }
    return {
      label: 'Fast pace',
      color: theme.warn,
      bg: theme.warnSoft,
    };
  }, [stats, theme]);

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
      {/* Editorial Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            setJumpOpen(true);
          }}
          style={styles.titleRow}
        >
          <Text style={[styles.title, { color: theme.text }]}>
            {MONTH_NAMES[viewMonth - 1]}{' '}
            <Text style={[styles.subtitle, { color: theme.textMuted }]}>
              {viewYear}
            </Text>
          </Text>
          <ChevronDown size={16} color={theme.textMuted} strokeWidth={2} />
        </Pressable>
        <View style={styles.headerRight}>
          <DevBadge stage="live" milestone="MVP" />
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              setExpandedCategoryId(null);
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
              setExpandedCategoryId(null);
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

      {/* Editorial Hero Card */}
      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <View style={styles.heroTop}>
          <View>
            <Text style={[styles.heroLabel, { color: theme.textMuted }]}>
              {stats.remainingCents < 0
                ? 'Over Monthly Cap'
                : 'Remaining Budget'}
            </Text>
            <Text
              style={[
                styles.heroValue,
                {
                  color: stats.remainingCents < 0 ? theme.bad : theme.text,
                },
              ]}
            >
              {formatMoney(Math.abs(stats.remainingCents))}
            </Text>
          </View>
          <View style={[styles.pacePill, { backgroundColor: paceMeta.bg }]}>
            <Text style={[styles.paceText, { color: paceMeta.color }]}>
              {paceMeta.label}
            </Text>
          </View>
        </View>

        {/* Multi-Segment Category Bar */}
        <View style={styles.barSection}>
          <View style={[styles.stackedBar, { backgroundColor: theme.track }]}>
            {stats.spentCents > 0
              ? stats.byCategory.map((item) => {
                  const cat = allCategoriesById[item.categoryId];
                  const color = cat
                    ? getCategoryColor(cat, theme.mode)
                    : theme.accent;
                  const flexWeight = Math.max(1, item.totalCents);
                  return (
                    <View
                      key={item.categoryId}
                      style={[
                        styles.barSegment,
                        { flex: flexWeight, backgroundColor: color },
                      ]}
                    />
                  );
                })
              : null}
          </View>
          <View style={styles.barCaptionRow}>
            <Text style={[styles.barCaption, { color: theme.textMuted }]}>
              {Math.round(stats.pctUsed)}% of{' '}
              {formatWholeOrCents(stats.budgetCents)} used
            </Text>
            <Text style={[styles.barCaption, { color: theme.textMuted }]}>
              {stats.isPastMonth
                ? 'Completed'
                : `${stats.daysLeft}d remaining`}
            </Text>
          </View>
        </View>

        {/* 3-Metric Compact Footer */}
        <View
          style={[styles.metricsRow, { borderTopColor: theme.border }]}
        >
          <View style={styles.metricCol}>
            <Text style={[styles.metricLabel, { color: theme.textMuted }]}>
              Spent
            </Text>
            <Text style={[styles.metricValue, { color: theme.text }]}>
              {formatMoney(stats.spentCents)}
            </Text>
          </View>
          <View style={styles.metricCol}>
            <Text style={[styles.metricLabel, { color: theme.textMuted }]}>
              Budget Cap
            </Text>
            <Text style={[styles.metricValue, { color: theme.text }]}>
              {formatWholeOrCents(stats.budgetCents)}
            </Text>
          </View>
          <View style={styles.metricCol}>
            <Text style={[styles.metricLabel, { color: theme.textMuted }]}>
              {stats.isPastMonth ? 'Avg / day' : 'Safe / day'}
            </Text>
            <Text style={[styles.metricValue, { color: theme.accent }]}>
              {stats.isPastMonth
                ? formatMoney(stats.avgDailySpentCents)
                : stats.remainingCents < 0
                  ? '$0.00'
                  : formatMoney(stats.dailySafeCents)}
            </Text>
          </View>
        </View>
      </View>

      {/* Unified Category Breakdown List */}
      <View
        style={[
          styles.listCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <View
          style={[styles.listHeader, { borderBottomColor: theme.border }]}
        >
          <Text style={[styles.listHeaderTitle, { color: theme.text }]}>
            By Category
          </Text>
          <Text style={[styles.listHeaderHint, { color: theme.textMuted }]}>
            {stats.byCategory.length > 0 ? 'Tap to inspect' : `${viewYear}`}
          </Text>
        </View>

        {stats.byCategory.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyTitle, { color: theme.textSec }]}>
              No expenses in {MONTH_NAMES[viewMonth - 1]} yet
            </Text>
            <Pressable
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                openQuickAdd();
              }}
              style={[styles.emptyBtn, { backgroundColor: theme.accentSoft }]}
            >
              <Plus size={14} color={theme.accent} strokeWidth={2.4} />
              <Text style={[styles.emptyBtnText, { color: theme.accent }]}>
                Log First Expense
              </Text>
            </Pressable>
          </View>
        ) : (
          <View>
            {stats.byCategory.map((item, idx) => {
              const cat = allCategoriesById[item.categoryId];
              const color = cat
                ? getCategoryColor(cat, theme.mode)
                : theme.textMuted;
              const catName = cat?.name ?? 'Other';
              const sharePct =
                stats.spentCents > 0
                  ? Math.round((item.totalCents / stats.spentCents) * 100)
                  : 0;
              const isOpen = expandedCategoryId === item.categoryId;
              const catTxns = txnsByCategory[item.categoryId] ?? [];

              return (
                <View
                  key={item.categoryId}
                  style={
                    idx > 0
                      ? { borderTopWidth: 1, borderTopColor: theme.border }
                      : undefined
                  }
                >
                  <Pressable
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setExpandedCategoryId((prev) =>
                        prev === item.categoryId ? null : item.categoryId
                      );
                    }}
                    style={({ pressed }) => [
                      styles.catRow,
                      pressed && { opacity: 0.78 },
                    ]}
                  >
                    <View style={styles.catLeft}>
                      <View
                        style={[
                          styles.catIconWrap,
                          { backgroundColor: `${color}22` },
                        ]}
                      >
                        <CategoryIcon
                          name={cat?.icon ?? 'tag'}
                          size={16}
                          color={color}
                        />
                      </View>
                      <View style={styles.catCopy}>
                        <Text
                          style={[styles.catName, { color: theme.text }]}
                          numberOfLines={1}
                        >
                          {catName}
                        </Text>
                        <Text
                          style={[styles.catCount, { color: theme.textMuted }]}
                        >
                          {item.count} txn{item.count === 1 ? '' : 's'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.catRight}>
                      <View
                        style={[
                          styles.sharePill,
                          { backgroundColor: theme.surfaceAlt },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sharePillText,
                            { color: theme.textSec },
                          ]}
                        >
                          {sharePct}%
                        </Text>
                      </View>
                      <Text style={[styles.catTotal, { color: theme.text }]}>
                        {formatMoney(item.totalCents)}
                      </Text>
                      {isOpen ? (
                        <ChevronUp
                          size={14}
                          color={theme.textMuted}
                          strokeWidth={2}
                        />
                      ) : (
                        <ChevronDown
                          size={14}
                          color={theme.textMuted}
                          strokeWidth={2}
                        />
                      )}
                    </View>
                  </Pressable>

                  {isOpen ? (
                    <View
                      style={[
                        styles.drillWrap,
                        { borderTopColor: theme.border },
                      ]}
                    >
                      {catTxns.map((txn) => (
                        <Pressable
                          key={txn.id}
                          onPress={() => {
                            void Haptics.selectionAsync();
                            openEditTransaction(txn);
                          }}
                          style={({ pressed }) => [
                            styles.drillRow,
                            { backgroundColor: theme.bg },
                            pressed && { opacity: 0.72 },
                          ]}
                        >
                          <Text
                            style={[styles.drillNote, { color: theme.textSec }]}
                            numberOfLines={1}
                          >
                            {txn.note || catName}{' '}
                            <Text style={{ color: theme.textMuted }}>
                              · {txn.date.slice(5)}
                            </Text>
                          </Text>
                          <Text
                            style={[styles.drillAmt, { color: theme.text }]}
                          >
                            {formatMoney(txn.amountCents)}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Excluded from Monthly Budget Section */}
      {excludedTxns.length > 0 ? (
        <View
          style={[
            styles.listCard,
            {
              backgroundColor: theme.surface,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <View
            style={[styles.listHeader, { borderBottomColor: theme.border }]}
          >
            <Text style={[styles.listHeaderTitle, { color: theme.text }]}>
              Excluded from Budget ({excludedTxns.length})
            </Text>
            <Text style={[styles.excludedTotal, { color: theme.warn }]}>
              {formatMoney(stats.excludedCents)}
            </Text>
          </View>
          <View style={styles.excludedList}>
            {excludedTxns.map((txn) => {
              const cat = allCategoriesById[txn.categoryId];
              const catName = cat?.name ?? 'Other';
              return (
                <Pressable
                  key={txn.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    openEditTransaction(txn);
                  }}
                  style={({ pressed }) => [
                    styles.drillRow,
                    { backgroundColor: theme.bg },
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  <Text
                    style={[styles.drillNote, { color: theme.textSec }]}
                    numberOfLines={1}
                  >
                    {txn.note || catName}{' '}
                    <Text style={{ color: theme.textMuted }}>
                      · {catName} · {txn.date.slice(5)}
                    </Text>
                  </Text>
                  <Text style={[styles.drillAmt, { color: theme.textMuted }]}>
                    {formatMoney(txn.amountCents)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <MonthJumpModal
        key={jumpOpen ? `${viewYear}-${viewMonth}` : 'closed'}
        visible={jumpOpen}
        currentYear={viewYear}
        currentMonth={viewMonth}
        onClose={() => setJumpOpen(false)}
        onSelect={(y, m) => {
          setExpandedCategoryId(null);
          setViewYearMonth(y, m);
        }}
        onJumpToday={() => {
          setExpandedCategoryId(null);
          jumpToToday();
        }}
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
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontWeight: '400',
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
  heroCard: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    padding: 18,
    gap: 16,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  heroLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  heroValue: {
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  pacePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  paceText: {
    fontSize: 12,
    fontWeight: '700',
  },
  barSection: {
    gap: 6,
  },
  stackedBar: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  barSegment: {
    height: '100%',
  },
  barCaptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  barCaption: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  metricsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 14,
    gap: 8,
  },
  metricCol: {
    flex: 1,
    gap: 3,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  listCard: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  listHeaderTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  listHeaderHint: {
    fontSize: 12,
  },
  emptyBox: {
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 12,
  },
  emptyTitle: {
    fontSize: 13,
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  emptyBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  catLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  catIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catCopy: {
    flex: 1,
    gap: 2,
  },
  catName: {
    fontSize: 13,
    fontWeight: '600',
  },
  catCount: {
    fontSize: 12,
  },
  catRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sharePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  sharePillText: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  catTotal: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  drillWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderTopWidth: 1,
    gap: 6,
  },
  drillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADII.md,
  },
  drillNote: {
    fontSize: 12,
    flex: 1,
  },
  drillAmt: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  excludedTotal: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  excludedList: {
    padding: 12,
    gap: 6,
  },
});
