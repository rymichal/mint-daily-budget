import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Bell, Check, Pencil, X } from 'lucide-react-native';
import { useBudgetData } from '../db/BudgetDataContext';
import type { Transaction } from '../db/types';
import { useTheme } from '../theme/ThemeContext';
import { RADII } from '../theme/tokens';
import { formatMoney } from '../utils/budget';
import { formatNiceDate, getTodayYMD } from '../utils/dates';
import { CategoryIcon, getCategoryColor } from './CategoryIcons';

interface PendingInboxModalProps {
  visible: boolean;
  onClose: () => void;
}

export function PendingInboxModal({
  visible,
  onClose,
}: PendingInboxModalProps) {
  const { theme } = useTheme();
  const {
    categories,
    allCategoriesById,
    pendingTransactions,
    approvePending,
    dismissPending,
    openEditTransaction,
  } = useBudgetData();
  const [categoryOverrides, setCategoryOverrides] = useState<
    Record<string, string>
  >({});

  const todayYMD = getTodayYMD();

  const handleCycleCategory = (txn: Transaction) => {
    if (categories.length === 0) return;
    void Haptics.selectionAsync();
    const currentId = categoryOverrides[txn.id] ?? txn.categoryId;
    const idx = categories.findIndex((c) => c.id === currentId);
    const next = categories[(idx + 1) % categories.length];
    setCategoryOverrides((prev) => ({ ...prev, [txn.id]: next.id }));
  };

  const handleApproveOne = async (txn: Transaction) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const chosenCatId = categoryOverrides[txn.id] ?? txn.categoryId;
    await approvePending(txn.id, chosenCatId);
  };

  const handleApproveAll = async () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    for (const txn of pendingTransactions) {
      const chosenCatId = categoryOverrides[txn.id] ?? txn.categoryId;
      await approvePending(txn.id, chosenCatId);
    }
    onClose();
  };

  const handleDismissOne = async (txn: Transaction) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await dismissPending(txn.id);
  };

  const handleEditOne = (txn: Transaction) => {
    void Haptics.selectionAsync();
    const chosenCatId = categoryOverrides[txn.id] ?? txn.categoryId;
    onClose();
    openEditTransaction({ ...txn, categoryId: chosenCatId });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.wrap}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}
          onPress={onClose}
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
          {/* Header */}
          <View style={styles.header}>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={[styles.headerAction, { color: theme.textMuted }]}>
                Close
              </Text>
            </Pressable>
            <Text style={[styles.headerTitle, { color: theme.text }]}>
              Pending Review ({pendingTransactions.length})
            </Text>
            {pendingTransactions.length >= 2 ? (
              <Pressable onPress={() => void handleApproveAll()} hitSlop={10}>
                <Text style={[styles.headerAction, { color: theme.good }]}>
                  Approve All
                </Text>
              </Pressable>
            ) : (
              <View style={styles.spacer} />
            )}
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            {pendingTransactions.length === 0 ? (
              <View style={styles.emptyBox}>
                <Bell size={24} color={theme.textMuted} strokeWidth={1.8} />
                <Text style={[styles.emptyTitle, { color: theme.textSec }]}>
                  All caught up!
                </Text>
                <Text style={[styles.emptySub, { color: theme.textMuted }]}>
                  Captured Venmo &amp; Amex notifications will appear here for 1-tap review before entering your budget.
                </Text>
              </View>
            ) : (
              pendingTransactions.map((txn) => {
                const chosenCatId = categoryOverrides[txn.id] ?? txn.categoryId;
                const cat = allCategoriesById[chosenCatId];
                const color = cat
                  ? getCategoryColor(cat, theme.mode)
                  : theme.accent;
                const providerLabel = txn.paymentMethod || 'Auto';

                return (
                  <View
                    key={txn.id}
                    style={[
                      styles.itemCard,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.cardBorder,
                      },
                    ]}
                  >
                    <View style={styles.itemTop}>
                      <View style={styles.itemLeft}>
                        <View
                          style={[
                            styles.providerPill,
                            { backgroundColor: theme.accentSoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.providerText,
                              { color: theme.accent },
                            ]}
                          >
                            {providerLabel}
                          </Text>
                        </View>
                        <Text
                          style={[styles.dateText, { color: theme.textMuted }]}
                        >
                          {formatNiceDate(txn.date, todayYMD)}
                        </Text>
                      </View>
                      <Text style={[styles.amountText, { color: theme.text }]}>
                        {formatMoney(txn.amountCents)}
                      </Text>
                    </View>

                    <Text
                      style={[styles.noteText, { color: theme.text }]}
                      numberOfLines={2}
                    >
                      {txn.note || txn.merchant || 'Captured expense'}
                    </Text>

                    {/* Category chip (tap to cycle) + Actions */}
                    <View style={styles.itemBottom}>
                      <Pressable
                        onPress={() => handleCycleCategory(txn)}
                        style={({ pressed }) => [
                          styles.catChip,
                          {
                            backgroundColor: `${color}22`,
                            borderColor: `${color}55`,
                          },
                          pressed && { opacity: 0.78 },
                        ]}
                      >
                        <CategoryIcon
                          name={cat?.icon ?? 'tag'}
                          size={14}
                          color={color}
                        />
                        <Text
                          style={[styles.catChipText, { color: theme.text }]}
                          numberOfLines={1}
                        >
                          {cat?.name ?? 'Other'}
                        </Text>
                      </Pressable>

                      <View style={styles.actionGroup}>
                        <Pressable
                          onPress={() => void handleDismissOne(txn)}
                          accessibilityLabel="Dismiss"
                          style={({ pressed }) => [
                            styles.iconActionBtn,
                            { backgroundColor: theme.surfaceAlt },
                            pressed && { opacity: 0.7 },
                          ]}
                        >
                          <X size={15} color={theme.textMuted} strokeWidth={2.2} />
                        </Pressable>

                        <Pressable
                          onPress={() => handleEditOne(txn)}
                          accessibilityLabel="Edit before approving"
                          style={({ pressed }) => [
                            styles.iconActionBtn,
                            { backgroundColor: theme.surfaceAlt },
                            pressed && { opacity: 0.7 },
                          ]}
                        >
                          <Pencil
                            size={14}
                            color={theme.textSec}
                            strokeWidth={2}
                          />
                        </Pressable>

                        <Pressable
                          onPress={() => void handleApproveOne(txn)}
                          style={({ pressed }) => [
                            styles.approveBtn,
                            { backgroundColor: theme.good },
                            pressed && { transform: [{ scale: 0.96 }] },
                          ]}
                        >
                          <Check size={14} color="#FCFBF8" strokeWidth={2.6} />
                          <Text style={styles.approveText}>Approve</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })
            )}

            {pendingTransactions.length > 0 ? (
              <Text style={[styles.learnHint, { color: theme.textMuted }]}>
                Tip: Tap a category pill to switch it before approving—Mint Daily Budget remembers your merchant → category choice for next time.
              </Text>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 26,
    maxHeight: '86%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerAction: {
    fontSize: 13,
    fontWeight: '700',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  spacer: {
    width: 48,
  },
  body: {
    gap: 10,
    paddingBottom: 8,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  itemCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  providerPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  providerText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dateText: {
    fontSize: 11,
    fontWeight: '500',
  },
  amountText: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  noteText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  itemBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    maxWidth: '46%',
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: RADII.pill,
  },
  approveText: {
    color: '#FCFBF8',
    fontSize: 12,
    fontWeight: '700',
  },
  learnHint: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
    paddingTop: 4,
  },
});
