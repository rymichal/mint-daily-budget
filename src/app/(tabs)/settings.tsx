import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  FileSpreadsheet,
  FolderSync,
  Mic,
  Moon,
  Plus,
  Sliders,
  Smartphone,
  Sun,
} from 'lucide-react-native';
import { CategoryEditorModal } from '../../components/CategoryEditorModal';
import { CategoryIcon, getCategoryColor } from '../../components/CategoryIcons';
import {
  DevAlertBanner,
  DevBadge,
  PlannedFeatureRow,
} from '../../components/DevStatus';
import { useBudgetData } from '../../db/BudgetDataContext';
import type { Category } from '../../db/types';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, ThemePreference } from '../../theme/tokens';
import {
  formatWholeOrCents,
  parseDollarsToCents,
} from '../../utils/budget';
import {
  formatMonthTitle,
  formatYM,
} from '../../utils/dates';

const THEME_OPTIONS: {
  key: ThemePreference;
  label: string;
  Icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
}[] = [
  { key: 'system', label: 'System', Icon: Smartphone },
  { key: 'light', label: 'Warm Paper', Icon: Sun },
  { key: 'dark', label: 'Warm Espresso', Icon: Moon },
];

export default function SettingsScreen() {
  const {
    theme,
    preference,
    setPreference,
    showDevBadges,
    setShowDevBadges,
  } = useTheme();
  const {
    ready,
    viewYear,
    viewMonth,
    categories,
    transactionCount,
    getBudgetForMonth,
    saveBudgetForMonth,
    addCategory,
    editCategory,
    moveCategory,
    removeCategory,
  } = useBudgetData();
  const insets = useSafeAreaInsets();

  const activeMonthKey = formatYM(viewYear, viewMonth);
  const activeBudgetCents = getBudgetForMonth(activeMonthKey);

  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);
  const [budgetSavedLabel, setBudgetSavedLabel] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const budgetInput =
    budgetDraft ?? (ready ? (activeBudgetCents / 100).toFixed(2) : '');

  const handleSelectTheme = (pref: ThemePreference) => {
    void Haptics.selectionAsync();
    setPreference(pref);
  };

  const handleSaveBudget = async () => {
    const cents = parseDollarsToCents(budgetInput);
    if (cents === null) {
      Alert.alert(
        'Invalid Budget Cap',
        'Please enter a positive dollar amount (for example, 2500 or 2500.50).'
      );
      return;
    }
    await saveBudgetForMonth(activeMonthKey, cents);
    setBudgetDraft(null);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setBudgetSavedLabel(
      `Saved ${formatWholeOrCents(cents)} for ${formatMonthTitle(viewYear, viewMonth)}`
    );
    setTimeout(() => setBudgetSavedLabel(null), 2600);
  };

  const openNewCategory = () => {
    void Haptics.selectionAsync();
    setEditingCategory(null);
    setEditorOpen(true);
  };

  const openEditCategory = (cat: Category) => {
    void Haptics.selectionAsync();
    setEditingCategory(cat);
    setEditorOpen(true);
  };

  return (
    <>
      <ScrollView
        style={[styles.screen, { backgroundColor: theme.bg }]}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 104,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>Settings</Text>
          <DevBadge stage="live" milestone="MVP Live" />
        </View>

        {/* LIVE: Monthly Budget Cap */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surface,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <View>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                Monthly Budget Cap
              </Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                {formatMonthTitle(viewYear, viewMonth)} · Resets on the 1st
              </Text>
            </View>
            <DevBadge stage="live" milestone="M1" />
          </View>

          <View style={styles.budgetRow}>
            <View
              style={[
                styles.budgetInputWrap,
                {
                  backgroundColor: theme.bg,
                  borderColor: theme.border,
                },
              ]}
            >
              <Text style={[styles.dollarPrefix, { color: theme.textMuted }]}>
                $
              </Text>
              <TextInput
                value={budgetInput}
                onChangeText={setBudgetDraft}
                keyboardType="decimal-pad"
                placeholder="2500.00"
                placeholderTextColor={theme.textMuted}
                returnKeyType="done"
                onSubmitEditing={() => void handleSaveBudget()}
                style={[styles.budgetInput, { color: theme.text }]}
              />
            </View>
            <Pressable
              onPress={() => void handleSaveBudget()}
              style={({ pressed }) => [
                styles.saveBtn,
                { backgroundColor: theme.ctaBg },
                pressed && { transform: [{ scale: 0.97 }] },
              ]}
            >
              <Text style={[styles.saveBtnText, { color: theme.ctaText }]}>
                Save
              </Text>
            </Pressable>
          </View>

          {budgetSavedLabel ? (
            <Text style={[styles.savedHint, { color: theme.good }]}>
              {budgetSavedLabel}
            </Text>
          ) : null}
        </View>

        {/* LIVE IN M1: Categories Manager */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surface,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <View>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                Categories ({categories.length})
              </Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                Customize icons, colors &amp; quick-add order
              </Text>
            </View>
            <Pressable
              onPress={openNewCategory}
              style={({ pressed }) => [
                styles.addCatBtn,
                { backgroundColor: theme.accentSoft },
                pressed && { opacity: 0.78 },
              ]}
            >
              <Plus size={14} color={theme.accent} strokeWidth={2.4} />
              <Text style={[styles.addCatText, { color: theme.accent }]}>
                New
              </Text>
            </Pressable>
          </View>

          <View>
            {categories.map((cat, idx) => {
              const color = getCategoryColor(cat, theme.mode);
              const isFirst = idx === 0;
              const isLast = idx === categories.length - 1;
              return (
                <View
                  key={cat.id}
                  style={[
                    styles.catRow,
                    idx > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.catLeft}>
                    <View
                      style={[
                        styles.catIconWrap,
                        { backgroundColor: `${color}22` },
                      ]}
                    >
                      <CategoryIcon name={cat.icon} size={16} color={color} />
                    </View>
                    <Text
                      style={[styles.catName, { color: theme.text }]}
                      numberOfLines={1}
                    >
                      {cat.name}
                    </Text>
                  </View>

                  <View style={styles.catActions}>
                    <Pressable
                      disabled={isFirst}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        void moveCategory(idx, -1);
                      }}
                      hitSlop={6}
                      style={[
                        styles.orderBtn,
                        isFirst && { opacity: 0.25 },
                      ]}
                    >
                      <ArrowUp size={15} color={theme.textSec} strokeWidth={2} />
                    </Pressable>
                    <Pressable
                      disabled={isLast}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        void moveCategory(idx, 1);
                      }}
                      hitSlop={6}
                      style={[
                        styles.orderBtn,
                        isLast && { opacity: 0.25 },
                      ]}
                    >
                      <ArrowDown
                        size={15}
                        color={theme.textSec}
                        strokeWidth={2}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => openEditCategory(cat)}
                      style={({ pressed }) => [
                        styles.editChip,
                        { backgroundColor: theme.surfaceAlt },
                        pressed && { opacity: 0.75 },
                      ]}
                    >
                      <Text
                        style={[styles.editChipText, { color: theme.text }]}
                      >
                        Edit
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* LIVE (Persisted in SQLite): Appearance */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surface,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <View>
              <Text style={[styles.cardTitle, { color: theme.text }]}>
                Appearance
              </Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                Active: {theme.name} ({theme.mode})
              </Text>
            </View>
            <DevBadge stage="live" milestone="M1 · Saved" />
          </View>

          <View style={styles.themeRow}>
            {THEME_OPTIONS.map(({ key, label, Icon }) => {
              const active = preference === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => handleSelectTheme(key)}
                  style={({ pressed }) => [
                    styles.themePill,
                    {
                      backgroundColor: active ? theme.ctaBg : theme.surfaceAlt,
                      borderColor: active ? theme.ctaBg : theme.border,
                    },
                    pressed && { transform: [{ scale: 0.97 }] },
                  ]}
                >
                  <Icon
                    size={15}
                    color={active ? theme.ctaText : theme.textSec}
                    strokeWidth={2}
                  />
                  <Text
                    style={[
                      styles.themeLabel,
                      { color: active ? theme.ctaText : theme.textSec },
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* LIVE (Persisted in SQLite): Dev Milestone Badges Toggle */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surface,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <View style={styles.switchRow}>
            <View style={styles.switchLeft}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: theme.accentSoft },
                ]}
              >
                <Sliders size={16} color={theme.accent} strokeWidth={2} />
              </View>
              <View style={styles.switchCopy}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  Milestone Status Indicators
                </Text>
                <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                  Highlight live vs. planned features during dev
                </Text>
              </View>
            </View>
            <Switch
              value={showDevBadges}
              onValueChange={(val) => {
                void Haptics.selectionAsync();
                setShowDevBadges(val);
              }}
              trackColor={{ false: theme.track, true: theme.accent }}
              thumbColor={theme.surface}
            />
          </View>
        </View>

        {/* PLANNED DATA & STRETCH MODULES (M4 - M7) */}
        <View
          style={[
            styles.dashedCard,
            {
              backgroundColor: theme.plannedBg,
              borderColor: theme.plannedBorder,
            },
          ]}
        >
          <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
            UPCOMING DATA &amp; STRETCH MODULES
          </Text>
          <PlannedFeatureRow
            title="CSV Import & Export"
            subtitle={`${transactionCount} local txns · 5-year Daily Pocket migration`}
            milestone="M4"
            details="Import your 5-year Daily Pocket CSV with column mapping, category auto-creation, and import_hash deduplication, plus full CSV backup export. Schema is already CSV-ready; UI ships in Milestone 4."
            icon={
              <FileSpreadsheet
                size={16}
                color={theme.plannedText}
                strokeWidth={1.9}
              />
            }
          />
          <PlannedFeatureRow
            showDivider
            title="Voice & Natural Text Entry"
            subtitle='e.g. "spent 50 at target on video game"'
            milestone="M5"
            details="Type or speak expenses naturally and have a lightweight on-device parser pre-fill the Quick Add confirmation sheet. Ships in Milestone 5."
            icon={<Mic size={16} color={theme.plannedText} strokeWidth={1.9} />}
          />
          <PlannedFeatureRow
            showDivider
            title="Venmo & Amex Auto-Capture"
            subtitle="Android notification listener + review inbox"
            milestone="M6"
            details="Watch Venmo and Amex spending notifications locally on Android and queue them in a 1-tap Pending Review inbox. Ships in Milestone 6."
            icon={<Bell size={16} color={theme.plannedText} strokeWidth={1.9} />}
          />
          <PlannedFeatureRow
            showDivider
            title="Google Sheets Long-Term Sync"
            subtitle="Push & archive older years to Google Drive"
            milestone="M7"
            details="Sync transactions to yearly Google Sheets tabs using minimal Google Drive permissions and optionally archive older years. Ships in Milestone 7."
            icon={
              <FolderSync
                size={16}
                color={theme.plannedText}
                strokeWidth={1.9}
              />
            }
          />
        </View>

        <DevAlertBanner
          stage="live"
          milestone="M0–M3"
          title="Core MVP Complete"
          description="Calendar, Quick Add keypad, Monthly Breakdown, Categories, Monthly Cap, and Light/Dark themes are all live on SQLite. Toggle Milestone Status Indicators off above whenever you want a clean daily-driver UI."
        />
      </ScrollView>

      <CategoryEditorModal
        key={editorOpen ? (editingCategory?.id ?? 'new') : 'closed'}
        visible={editorOpen}
        category={editingCategory}
        canDelete={categories.length > 1}
        onClose={() => setEditorOpen(false)}
        onSave={async (input) => {
          if (editingCategory) {
            await editCategory(editingCategory.id, input);
          } else {
            await addCategory(input);
          }
        }}
        onDelete={async (id) => {
          await removeCategory(id);
        }}
      />
    </>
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
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  card: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  dashedCard: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  cardSub: {
    fontSize: 12,
    marginTop: 2,
  },
  budgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  budgetInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
  },
  dollarPrefix: {
    fontSize: 15,
    fontWeight: '600',
    marginRight: 4,
  },
  budgetInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  saveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: RADII.md,
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  savedHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  addCatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  addCatText: {
    fontSize: 12,
    fontWeight: '700',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
  },
  catLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  catIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catName: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  catActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  orderBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    marginLeft: 2,
  },
  editChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  themeLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchCopy: {
    flex: 1,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginBottom: 4,
  },
});
