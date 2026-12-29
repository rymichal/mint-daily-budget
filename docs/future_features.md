# Mint Daily Budget — Future Features & Polish Backlog

This is the active backlog for **Mint Daily Budget** (Android, Expo SDK 58 + React Native + TypeScript + `expo-sqlite`, Warm Paper Light / Warm Espresso Dark themes).

Any agent picking up items from this list should verify changes with `npx tsc --noEmit`, `npx eslint .`, and `npm test` before marking an item complete.

---

## 1. Across the App
- [ ] **1A. Remove phase/milestone label pills (`Live · MVP`, `M1`, `M4`, `M6`, `AI · M5`):**
  - Remove `DevBadge` pills from Calendar (`src/app/(tabs)/index.tsx`), Budget (`src/app/(tabs)/budget.tsx`), Settings (`src/app/(tabs)/settings.tsx`), and the `AI · M5` stub pill in `src/components/QuickAddModal.tsx`.
  - Remove the `Milestone Status Indicators` switch, `showDevBadges` setting, and dev status banners from Settings so the app feels like a finished product.

---

## 2. Budget Page (`src/app/(tabs)/budget.tsx`)
- [ ] **2A. Interactive Stacked Budget Bar (Tap Color Segment):**
  - Make every colored category segment on the monthly stacked bar tappable (with a subtle active highlight/ring on the selected segment).
  - Tapping a color reveals a compact callout chip/card directly beneath the bar showing: **Category Name**, **`%` of monthly spend**, and **Total `$` spent** in that category (tapping again clears selection, or syncs with the category filter below).
- [ ] **2B. Full Transaction List with Category Filter & Sorting:**
  - Replace the grouped-by-category list with a **flat list of all transactions for the month**.
  - Add a clean **Category Filter chip strip** (`All`, plus each category present in the month — syncing smoothly with tapped bar segments).
  - Add a compact **Sort control** switching between:
    - **Date** (newest first)
    - **High → Low** (largest amount first)
    - **Low → High** (smallest amount first)
  - Keep tap-to-edit on any transaction and preserve clear `"Not in budget"` badges.

---

## 3. Calendar Page (`src/app/(tabs)/index.tsx`)
- [ ] **3A. Show Total Spent This Month on the Budget Strip:**
  - Display **Spent this month** (e.g., `$1,211.00 spent of $1,400`) cleanly alongside remaining budget and daily safe spend on the top budget strip card.

---

## 4. Quick Add / Edit Modal (`src/components/QuickAddModal.tsx`)
- [ ] **4A. Fix Android Bottom Nav Bar Overlap & Make Sheet Taller:**
  - Respect `useSafeAreaInsets().bottom` inside the modal sheet (`paddingBottom: Math.max(insets.bottom, 16) + 16`) so Android's Back / Home / Overview buttons never overlap the **Save Expense** button.
  - Increase modal height allowance for a roomier, more comfortable layout.
- [ ] **4B. Swipe-Down to Dismiss:**
  - Add a smooth native-thread **swipe-down pan gesture** on the sheet handle/header using `react-native-gesture-handler` + `react-native-reanimated` (already compiled into the Development Build — no native APK rebuild needed).
- [ ] **4C. Show All Category Pills on Screen:**
  - Replace the single-row horizontal scroll strip with a **compact wrapped multi-row grid** (`flexWrap: 'wrap'`) so all categories are visible at once for instant 1-tap selection.

---

## 5. Performance & Optimization Strategy (Fixing Sluggishness)

- [ ] **5A (P0) — Eliminate over-fetching on month switches & saves (`src/db/BudgetDataContext.tsx`):**
  - Currently runs ~10 SQLite queries + native bridge calls (`setEnabledCapturePackages`, `drainCapturedNotifications`) on every month switch or save.
  - Split one-time startup load (`categories`, `budgets`, `settings`, `merchantRules`) from per-month load (only `listTransactionsForMonth(db, monthKey)`). Drain native notifications only on initial mount and `AppState` resume.
- [ ] **5B (P0) — Split monolithic context & memoize heavy lists (`src/db/BudgetDataContext.tsx`, Calendar & Budget tabs):**
  - Tapping a day (`setSelectedDate`) or opening `QuickAddModal` currently re-renders all 3 tabs, `FloatingDock`, and `RootNavigator`.
  - Split modal/selection state out of the data context and wrap `CalendarGrid`, `DayCell`, and `TransactionRow` in `React.memo`.
- [ ] **5C (P1) — Isolate Quick Add keypad re-renders (`src/components/QuickAddModal.tsx`):**
  - Memoize the wrapped Category Grid and Keypad buttons (`React.memo` + `useCallback`) so only the `$0.00` readout updates per keystroke.
- [ ] **5D (P1) — Virtualize the Budget transaction list (`src/app/(tabs)/budget.tsx`):**
  - Render the full monthly transaction list with `FlatList` (`ListHeaderComponent` for the hero card + filters, `initialNumToRender={15}`, `windowSize={5}`).
- [ ] **5E (P2) — Cut a Release/Preview APK (`--profile preview`):**
  - Once polish items are complete, build a standalone `--profile preview` APK via EAS Build for full Release Hermes AOT performance (2×–4× faster than `--profile development` debug builds).

---

## 6. Future Features
- [ ] **6A. Google Drive / Google Sheets Long-Term Sync & Cold-Archiving:**
  - Google OAuth (`drive.file` minimal scope) inside Expo.
  - Push/upsert confirmed transactions by UUID into a structured Google Sheet (yearly tabs + monthly summaries, using the `sheets_synced_at` column already built into SQLite).
  - Optional cold-archive toggle to prune older raw years locally while keeping monthly rollups on-device.
