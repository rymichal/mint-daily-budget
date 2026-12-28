import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Download,
  FolderSync,
  Mic,
  Moon,
  Plus,
  Sliders,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react-native';
import { CategoryEditorModal } from '../../components/CategoryEditorModal';
import { CategoryIcon, getCategoryColor } from '../../components/CategoryIcons';
import { CsvImportModal } from '../../components/CsvImportModal';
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
import { parseBudgetCsv, type ParsedCsvResult } from '../../utils/csv';
import {
  formatMonthTitle,
  formatYM,
  getTodayYMD,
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
    defaultBudgetCents,
    transactionCount,
    getBudgetForMonth,
    hasCustomBudgetForMonth,
    saveDefaultBudget,
    saveBudgetForMonth,
    clearBudgetOverrideForMonth,
    addCategory,
    editCategory,
    moveCategory,
    removeCategory,
    getImportHashes,
    importCsvBatch,
    exportAllCsvText,
  } = useBudgetData();
  const insets = useSafeAreaInsets();

  const activeMonthKey = formatYM(viewYear, viewMonth);
  const hasMonthOverride = hasCustomBudgetForMonth(activeMonthKey);
  const [budgetScope, setBudgetScope] = useState<'default' | 'month'>('default');

  const displayedCapCents =
    budgetScope === 'default'
      ? defaultBudgetCents
      : getBudgetForMonth(activeMonthKey);

  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);
  const [budgetSavedLabel, setBudgetSavedLabel] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  // CSV state
  const [csvBusy, setCsvBusy] = useState<'import' | 'export' | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvParsed, setCsvParsed] = useState<ParsedCsvResult | null>(null);

  const budgetInput =
    budgetDraft ?? (ready ? (displayedCapCents / 100).toFixed(2) : '');

  const handleSelectTheme = (pref: ThemePreference) => {
    void Haptics.selectionAsync();
    setPreference(pref);
  };

  const handleSaveBudget = async () => {
    const cents = parseDollarsToCents(budgetInput);
    if (cents === null) {
      Alert.alert(
        'Invalid Budget Cap',
        'Please enter a positive dollar amount (for example, 1400 or 2500.50).'
      );
      return;
    }
    if (budgetScope === 'default') {
      await saveDefaultBudget(cents);
      setBudgetSavedLabel(
        `Default cap set to ${formatWholeOrCents(cents)} for all months`
      );
    } else {
      await saveBudgetForMonth(activeMonthKey, cents);
      setBudgetSavedLabel(
        `Custom cap set to ${formatWholeOrCents(cents)} for ${formatMonthTitle(viewYear, viewMonth)}`
      );
    }
    setBudgetDraft(null);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => setBudgetSavedLabel(null), 2600);
  };

  const handleResetMonthOverride = async () => {
    void Haptics.selectionAsync();
    await clearBudgetOverrideForMonth(activeMonthKey);
    setBudgetDraft(null);
    setBudgetSavedLabel(
      `${formatMonthTitle(viewYear, viewMonth)} now uses default (${formatWholeOrCents(defaultBudgetCents)})`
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

  const handlePickImportCsv = async () => {
    void Haptics.selectionAsync();
    setCsvBusy('import');
    try {
      const picked = await File.pickFileAsync({
        mimeTypes: ['*/*'],
      });
      if (picked.canceled) {
        return;
      }
      const pickedFile = picked.result;
      const rawText = await pickedFile.text();
      const existingHashes = await getImportHashes();
      const parsed = parseBudgetCsv(rawText, existingHashes);

      if (parsed.spendingRows.length === 0) {
        Alert.alert(
          'No Expenses Found',
          'This file did not contain any valid expense rows. Expected Daily Pocket or Mint Daily Budget CSV headers.'
        );
        return;
      }

      setCsvFileName(pickedFile.name || 'import.csv');
      setCsvParsed(parsed);
      setCsvModalOpen(true);
    } catch (err) {
      Alert.alert(
        'Could Not Read CSV',
        err instanceof Error ? err.message : 'Unable to open the selected file.'
      );
    } finally {
      setCsvBusy(null);
    }
  };

  const handleExportCsv = async () => {
    void Haptics.selectionAsync();
    setCsvBusy('export');
    try {
      const { csvText, count } = await exportAllCsvText();
      if (count === 0) {
        Alert.alert(
          'Nothing to Export Yet',
          'Add or import at least one expense before exporting a CSV backup.'
        );
        return;
      }
      const outFile = new File(
        Paths.cache,
        `mint-daily-budget-${getTodayYMD()}.csv`
      );
      outFile.create({ overwrite: true });
      await outFile.write(csvText);

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert(
          'Export Saved',
          `Saved ${count.toLocaleString('en-US')} rows to ${outFile.uri}`
        );
        return;
      }
      await Sharing.shareAsync(outFile.uri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export Mint Daily Budget CSV',
        UTI: 'public.comma-separated-values-text',
      });
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Unable to export CSV.'
      );
    } finally {
      setCsvBusy(null);
    }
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
          <DevBadge stage="live" milestone="M4 Live" />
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
                {budgetScope === 'default'
                  ? 'Applies to all months without a custom cap'
                  : `Custom override for ${formatMonthTitle(viewYear, viewMonth)}`}
              </Text>
            </View>
            <DevBadge stage="live" milestone="M1" />
          </View>

          <View style={styles.scopeRow}>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setBudgetScope('default');
                setBudgetDraft(null);
              }}
              style={[
                styles.scopePill,
                {
                  backgroundColor:
                    budgetScope === 'default' ? theme.ctaBg : theme.surfaceAlt,
                },
              ]}
            >
              <Text
                style={[
                  styles.scopeText,
                  {
                    color:
                      budgetScope === 'default' ? theme.ctaText : theme.textSec,
                  },
                ]}
              >
                All Months (Default)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setBudgetScope('month');
                setBudgetDraft(null);
              }}
              style={[
                styles.scopePill,
                {
                  backgroundColor:
                    budgetScope === 'month' ? theme.ctaBg : theme.surfaceAlt,
                },
              ]}
            >
              <Text
                style={[
                  styles.scopeText,
                  {
                    color:
                      budgetScope === 'month' ? theme.ctaText : theme.textSec,
                  },
                ]}
                numberOfLines={1}
              >
                {formatMonthTitle(viewYear, viewMonth)} Only
              </Text>
            </Pressable>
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
                placeholder="1400.00"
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

          {hasMonthOverride ? (
            <Pressable
              onPress={() => void handleResetMonthOverride()}
              style={styles.resetOverrideBtn}
            >
              <Text style={[styles.resetOverrideText, { color: theme.accent }]}>
                {formatMonthTitle(viewYear, viewMonth)} has a custom cap · Tap to reset to default ({formatWholeOrCents(defaultBudgetCents)})
              </Text>
            </Pressable>
          ) : null}

          {budgetSavedLabel ? (
            <Text style={[styles.savedHint, { color: theme.good }]}>
              {budgetSavedLabel}
            </Text>
          ) : null}
        </View>

        {/* LIVE: CSV Import & Export (M4) */}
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
                CSV Import &amp; Export
              </Text>
              <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                {transactionCount.toLocaleString('en-US')} transaction
                {transactionCount === 1 ? '' : 's'} stored locally
              </Text>
            </View>
            <DevBadge stage="live" milestone="M4" />
          </View>

          <Text style={[styles.csvHint, { color: theme.textSec }]}>
            Supports Daily Pocket (dailypay-export.csv) with automatic deduplication &amp; category mapping, plus full CSV backups.
          </Text>

          <View style={styles.csvBtnRow}>
            <Pressable
              disabled={csvBusy !== null}
              onPress={() => void handlePickImportCsv()}
              style={({ pressed }) => [
                styles.csvBtn,
                { backgroundColor: theme.ctaBg },
                (pressed || csvBusy !== null) && { opacity: 0.8 },
              ]}
            >
              {csvBusy === 'import' ? (
                <ActivityIndicator size="small" color={theme.ctaText} />
              ) : (
                <>
                  <Download size={15} color={theme.ctaText} strokeWidth={2.2} />
                  <Text style={[styles.csvBtnText, { color: theme.ctaText }]}>
                    Import CSV
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable
              disabled={csvBusy !== null}
              onPress={() => void handleExportCsv()}
              style={({ pressed }) => [
                styles.csvBtn,
                {
                  backgroundColor: theme.surfaceAlt,
                  borderWidth: 1,
                  borderColor: theme.border,
                },
                (pressed || csvBusy !== null) && { opacity: 0.8 },
              ]}
            >
              {csvBusy === 'export' ? (
                <ActivityIndicator size="small" color={theme.text} />
              ) : (
                <>
                  <Upload size={15} color={theme.text} strokeWidth={2.2} />
                  <Text style={[styles.csvBtnText, { color: theme.text }]}>
                    Export CSV
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </View>

        {/* LIVE: Categories Manager */}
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

        {/* LIVE: Appearance */}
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
            <DevBadge stage="live" milestone="M1" />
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

        {/* LIVE: Dev Milestone Badges Toggle */}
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

        {/* PLANNED STRETCH MODULES (M5 - M7) */}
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
            UPCOMING STRETCH MODULES
          </Text>
          <PlannedFeatureRow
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
          milestone="M0–M4"
          title="All Core Features + CSV Migration Live"
          description="Pick dailypay-export.csv from Google Drive or Downloads via Import CSV above to migrate your full 6-year history. Tap any month title on Calendar or Budget to jump across years."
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

      <CsvImportModal
        key={csvModalOpen ? csvFileName : 'csv-closed'}
        visible={csvModalOpen}
        fileName={csvFileName}
        parsed={csvParsed}
        existingCategories={categories}
        onClose={() => setCsvModalOpen(false)}
        onConfirmImport={importCsvBatch}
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
  scopeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scopePill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADII.pill,
    alignItems: 'center',
  },
  scopeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  resetOverrideBtn: {
    paddingTop: 2,
  },
  resetOverrideText: {
    fontSize: 12,
    fontWeight: '600',
  },
  csvHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  csvBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  csvBtn: {
    flex: 1,
    height: 44,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  csvBtnText: {
    fontSize: 13,
    fontWeight: '700',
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
