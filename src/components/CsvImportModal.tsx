import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { ArrowRight, CheckCircle2, FileSpreadsheet } from 'lucide-react-native';
import type { Category } from '../db/types';
import type { BulkImportCategoryInput, BulkImportRowInput } from '../db/repository';
import { useTheme } from '../theme/ThemeContext';
import { RADII } from '../theme/tokens';
import { formatMoney, generateId } from '../utils/budget';
import {
  matchExistingCategoryId,
  type ParsedCsvResult,
} from '../utils/csv';
import { CategoryIcon, PAIRED_SWATCHES } from './CategoryIcons';

interface CsvImportModalProps {
  visible: boolean;
  fileName: string;
  parsed: ParsedCsvResult | null;
  existingCategories: Category[];
  onClose: () => void;
  onConfirmImport: (input: {
    newCategories: BulkImportCategoryInput[];
    rows: BulkImportRowInput[];
  }) => Promise<{ insertedCount: number; skippedCount: number }>;
}

const CREATE_NEW_SENTINEL = '__CREATE_NEW__';

export function CsvImportModal({
  visible,
  fileName,
  parsed,
  existingCategories,
  onClose,
  onConfirmImport,
}: CsvImportModalProps) {
  const { theme } = useTheme();
  const [useSmartMatch, setUseSmartMatch] = useState(true);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);

  const resolvedMapping = useMemo(() => {
    const map: Record<string, string> = {};
    if (!parsed) return map;
    for (const cat of parsed.categories) {
      const key = cat.rawName.toLowerCase();
      if (overrides[key]) {
        map[key] = overrides[key];
      } else {
        const matched = matchExistingCategoryId(
          cat.rawName,
          existingCategories,
          useSmartMatch
        );
        map[key] = matched ?? CREATE_NEW_SENTINEL;
      }
    }
    return map;
  }, [parsed, existingCategories, useSmartMatch, overrides]);

  const handleToggleMode = (smart: boolean) => {
    void Haptics.selectionAsync();
    setUseSmartMatch(smart);
    setOverrides({});
  };

  const handleCycleCategoryTarget = (rawName: string) => {
    void Haptics.selectionAsync();
    const key = rawName.toLowerCase();
    const current = resolvedMapping[key] ?? CREATE_NEW_SENTINEL;
    const options = [
      CREATE_NEW_SENTINEL,
      ...existingCategories.map((c) => c.id),
    ];
    const idx = options.indexOf(current);
    const next = options[(idx + 1) % options.length];
    setOverrides((prev) => ({ ...prev, [key]: next }));
  };

  const handleCommit = async () => {
    if (!parsed || parsed.newRows.length === 0) return;
    setImporting(true);
    try {
      const newCategories: BulkImportCategoryInput[] = [];
      const createdIdByRawKey: Record<string, string> = {};

      let swatchCursor = existingCategories.length;
      for (const cat of parsed.categories) {
        const key = cat.rawName.toLowerCase();
        const target = resolvedMapping[key] ?? CREATE_NEW_SENTINEL;
        if (target === CREATE_NEW_SENTINEL) {
          const id = generateId('cat');
          const swatch =
            PAIRED_SWATCHES[swatchCursor % PAIRED_SWATCHES.length];
          swatchCursor += 1;
          createdIdByRawKey[key] = id;
          newCategories.push({
            id,
            name: cat.rawName,
            icon: cat.suggestedIcon,
            colorLight: swatch.light,
            colorDark: swatch.dark,
          });
        }
      }

      const rows: BulkImportRowInput[] = parsed.newRows.map((row) => {
        const key = row.rawCategory.toLowerCase();
        const target = resolvedMapping[key] ?? CREATE_NEW_SENTINEL;
        const categoryId =
          target === CREATE_NEW_SENTINEL
            ? (createdIdByRawKey[key] ?? existingCategories[0]?.id ?? 'cat_groceries')
            : target;
        return {
          amountCents: row.amountCents,
          categoryId,
          date: row.date,
          note: row.note,
          paymentMethod: row.paymentMethod,
          excludeFromBudget: row.excludeFromBudget,
          importHash: row.importHash,
        };
      });

      const res = await onConfirmImport({ newCategories, rows });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
      Alert.alert(
        'CSV Import Complete',
        `Imported ${res.insertedCount.toLocaleString('en-US')} expenses${
          newCategories.length > 0
            ? ` and created ${newCategories.length} new categor${
                newCategories.length === 1 ? 'y' : 'ies'
              }`
            : ''
        }.${
          res.skippedCount + parsed.duplicateCount > 0
            ? ` Skipped ${(res.skippedCount + parsed.duplicateCount).toLocaleString('en-US')} duplicate rows.`
            : ''
        }`
      );
    } catch (err) {
      Alert.alert(
        'Import Failed',
        err instanceof Error ? err.message : 'Could not import CSV rows.'
      );
    } finally {
      setImporting(false);
    }
  };

  if (!parsed) return null;

  const formatLabel =
    parsed.format === 'daily_pocket'
      ? 'Daily Pocket CSV'
      : parsed.format === 'mint_budget'
        ? 'Mint Daily Budget CSV'
        : 'Standard CSV';

  const newCatCount = parsed.categories.filter(
    (c) =>
      (resolvedMapping[c.rawName.toLowerCase()] ?? CREATE_NEW_SENTINEL) ===
      CREATE_NEW_SENTINEL
  ).length;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalWrap}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.overlay }]}
          onPress={importing ? undefined : onClose}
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
            <Pressable
              disabled={importing}
              onPress={onClose}
              hitSlop={10}
            >
              <Text style={[styles.headerAction, { color: theme.textMuted }]}>
                Close
              </Text>
            </Pressable>
            <Text style={[styles.headerTitle, { color: theme.text }]}>
              Import Preview
            </Text>
            <View style={styles.headerSpacer} />
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            {/* File Summary */}
            <View
              style={[
                styles.fileBanner,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.cardBorder,
                },
              ]}
            >
              <View
                style={[
                  styles.fileIcon,
                  { backgroundColor: theme.accentSoft },
                ]}
              >
                <FileSpreadsheet
                  size={18}
                  color={theme.accent}
                  strokeWidth={2}
                />
              </View>
              <View style={styles.fileCopy}>
                <Text
                  style={[styles.fileName, { color: theme.text }]}
                  numberOfLines={1}
                >
                  {fileName}
                </Text>
                <Text style={[styles.fileSub, { color: theme.textMuted }]}>
                  {formatLabel}
                  {parsed.minDate && parsed.maxDate
                    ? ` · ${parsed.minDate.slice(0, 7)} → ${parsed.maxDate.slice(0, 7)}`
                    : ''}
                </Text>
              </View>
            </View>

            {/* 3 KPI Counters */}
            <View style={styles.kpiRow}>
              <View
                style={[
                  styles.kpiTile,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                  },
                ]}
              >
                <Text style={[styles.kpiValue, { color: theme.good }]}>
                  {parsed.newRows.length.toLocaleString('en-US')}
                </Text>
                <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                  New to import
                </Text>
              </View>
              <View
                style={[
                  styles.kpiTile,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                  },
                ]}
              >
                <Text style={[styles.kpiValue, { color: theme.warn }]}>
                  {parsed.duplicateCount.toLocaleString('en-US')}
                </Text>
                <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                  Duplicates
                </Text>
              </View>
              <View
                style={[
                  styles.kpiTile,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                  },
                ]}
              >
                <Text style={[styles.kpiValue, { color: theme.textSec }]}>
                  {parsed.incomeSkippedCount.toLocaleString('en-US')}
                </Text>
                <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                  Income skipped
                </Text>
              </View>
            </View>

            {/* Category Mapping Section */}
            {parsed.categories.length > 0 ? (
              <View
                style={[
                  styles.sectionCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                  },
                ]}
              >
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: theme.text }]}>
                    Category Mapping ({parsed.categories.length})
                  </Text>
                  <Text style={[styles.sectionHint, { color: theme.textMuted }]}>
                    Tap row to change
                  </Text>
                </View>

                <View style={styles.modeToggleRow}>
                  <Pressable
                    onPress={() => handleToggleMode(true)}
                    style={[
                      styles.modeBtn,
                      {
                        backgroundColor: useSmartMatch
                          ? theme.ctaBg
                          : theme.surfaceAlt,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        {
                          color: useSmartMatch ? theme.ctaText : theme.textSec,
                        },
                      ]}
                    >
                      Smart Match Existing
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleToggleMode(false)}
                    style={[
                      styles.modeBtn,
                      {
                        backgroundColor: !useSmartMatch
                          ? theme.ctaBg
                          : theme.surfaceAlt,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        {
                          color: !useSmartMatch ? theme.ctaText : theme.textSec,
                        },
                      ]}
                    >
                      Keep Original Names
                    </Text>
                  </Pressable>
                </View>

                <View>
                  {parsed.categories.map((cat, idx) => {
                    const key = cat.rawName.toLowerCase();
                    const targetId =
                      resolvedMapping[key] ?? CREATE_NEW_SENTINEL;
                    const existingTarget = existingCategories.find(
                      (c) => c.id === targetId
                    );
                    const isNew = !existingTarget;

                    return (
                      <Pressable
                        key={cat.rawName}
                        onPress={() => handleCycleCategoryTarget(cat.rawName)}
                        style={({ pressed }) => [
                          styles.mapRow,
                          idx > 0 && {
                            borderTopWidth: 1,
                            borderTopColor: theme.border,
                          },
                          pressed && { opacity: 0.72 },
                        ]}
                      >
                        <View style={styles.mapLeft}>
                          <CategoryIcon
                            name={
                              existingTarget?.icon ?? cat.suggestedIcon
                            }
                            size={15}
                            color={theme.accent}
                          />
                          <View style={styles.mapCopy}>
                            <Text
                              style={[styles.mapRaw, { color: theme.text }]}
                              numberOfLines={1}
                            >
                              {cat.rawName}
                            </Text>
                            <Text
                              style={[
                                styles.mapCount,
                                { color: theme.textMuted },
                              ]}
                            >
                              {cat.count.toLocaleString('en-US')} rows ·{' '}
                              {formatMoney(cat.totalCents, true)}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.mapRight}>
                          <ArrowRight
                            size={13}
                            color={theme.textMuted}
                            strokeWidth={2}
                          />
                          <View
                            style={[
                              styles.targetPill,
                              {
                                backgroundColor: isNew
                                  ? theme.accentSoft
                                  : theme.goodSoft,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.targetText,
                                {
                                  color: isNew ? theme.accent : theme.good,
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {isNew
                                ? `+ New "${cat.rawName}"`
                                : existingTarget.name}
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Sample Parsed Rows */}
            {parsed.newRows.length > 0 ? (
              <View
                style={[
                  styles.sectionCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.cardBorder,
                  },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  Sample Rows ({Math.min(4, parsed.newRows.length)} of{' '}
                  {parsed.newRows.length.toLocaleString('en-US')})
                </Text>
                <View style={styles.sampleList}>
                  {parsed.newRows.slice(0, 4).map((r) => (
                    <View
                      key={r.importHash}
                      style={[
                        styles.sampleRow,
                        { backgroundColor: theme.bg },
                      ]}
                    >
                      <View style={styles.sampleCopy}>
                        <Text
                          style={[styles.sampleTitle, { color: theme.text }]}
                          numberOfLines={1}
                        >
                          {r.note || r.rawCategory}
                        </Text>
                        <Text
                          style={[
                            styles.sampleSub,
                            { color: theme.textMuted },
                          ]}
                        >
                          {r.date} · {r.rawCategory}
                        </Text>
                      </View>
                      <Text
                        style={[styles.sampleAmt, { color: theme.text }]}
                      >
                        {formatMoney(r.amountCents)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.allDupBox,
                  {
                    backgroundColor: theme.goodSoft,
                    borderColor: theme.good,
                  },
                ]}
              >
                <CheckCircle2 size={18} color={theme.good} strokeWidth={2} />
                <Text style={[styles.allDupText, { color: theme.text }]}>
                  All valid spending rows in this file are already imported—nothing to duplicate.
                </Text>
              </View>
            )}

            {/* Primary CTA */}
            <Pressable
              disabled={importing || parsed.newRows.length === 0}
              onPress={() => void handleCommit()}
              style={({ pressed }) => [
                styles.importBtn,
                {
                  backgroundColor: theme.ctaBg,
                  opacity:
                    importing || parsed.newRows.length === 0
                      ? 0.45
                      : pressed
                        ? 0.9
                        : 1,
                },
              ]}
            >
              {importing ? (
                <ActivityIndicator color={theme.ctaText} />
              ) : (
                <Text style={[styles.importBtnText, { color: theme.ctaText }]}>
                  {parsed.newRows.length === 0
                    ? 'Nothing New to Import'
                    : `Import ${parsed.newRows.length.toLocaleString('en-US')} Expenses${
                        newCatCount > 0 ? ` (+${newCatCount} Cats)` : ''
                      }`}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </View>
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
    paddingTop: 16,
    paddingBottom: 26,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerAction: {
    fontSize: 13,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  headerSpacer: {
    width: 40,
  },
  body: {
    gap: 12,
    paddingBottom: 8,
  },
  fileBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  fileIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileCopy: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    fontSize: 13,
    fontWeight: '700',
  },
  fileSub: {
    fontSize: 12,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiTile: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  kpiValue: {
    fontSize: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  kpiLabel: {
    fontSize: 11,
    textAlign: 'center',
  },
  sectionCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  sectionHint: {
    fontSize: 11,
  },
  modeToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADII.pill,
    alignItems: 'center',
  },
  modeBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  mapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 10,
  },
  mapLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  mapCopy: {
    flex: 1,
    gap: 1,
  },
  mapRaw: {
    fontSize: 12,
    fontWeight: '600',
  },
  mapCount: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  mapRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '48%',
  },
  targetPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  targetText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sampleList: {
    gap: 6,
  },
  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.md,
  },
  sampleCopy: {
    flex: 1,
    gap: 1,
  },
  sampleTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  sampleSub: {
    fontSize: 11,
  },
  sampleAmt: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  allDupBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  allDupText: {
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  importBtn: {
    height: 50,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  importBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
