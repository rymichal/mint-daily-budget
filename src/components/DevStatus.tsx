import React from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CheckCircle2, Clock, Sparkles } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { RADII } from '../theme/tokens';

export type FeatureStage = 'live' | 'preview' | 'planned';

interface DevBadgeProps {
  stage: FeatureStage;
  milestone?: string;
}

export function DevBadge({ stage, milestone }: DevBadgeProps) {
  const { theme, showDevBadges } = useTheme();
  if (!showDevBadges) return null;

  const config =
    stage === 'live'
      ? {
          bg: theme.goodSoft,
          color: theme.good,
          label: milestone ? `Live · ${milestone}` : 'Live',
        }
      : stage === 'preview'
        ? {
            bg: theme.warnSoft,
            color: theme.warn,
            label: milestone ? `Preview · ${milestone}` : 'In Progress',
          }
        : {
            bg: theme.plannedBg,
            color: theme.plannedText,
            label: milestone ? `Planned · ${milestone}` : 'Planned',
          };

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: config.bg,
          borderColor:
            stage === 'planned' ? theme.plannedBorder : 'transparent',
          borderWidth: stage === 'planned' ? 1 : 0,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: config.color }]} />
      <Text style={[styles.badgeText, { color: config.color }]}>
        {config.label}
      </Text>
    </View>
  );
}

interface DevAlertBannerProps {
  stage: FeatureStage;
  title: string;
  description: string;
  milestone?: string;
}

export function DevAlertBanner({
  stage,
  title,
  description,
  milestone,
}: DevAlertBannerProps) {
  const { theme, showDevBadges } = useTheme();
  if (!showDevBadges) return null;

  const palette =
    stage === 'live'
      ? {
          bg: theme.goodSoft,
          border: theme.good,
          tint: theme.good,
          Icon: CheckCircle2,
        }
      : stage === 'preview'
        ? {
            bg: theme.warnSoft,
            border: theme.warn,
            tint: theme.warn,
            Icon: Sparkles,
          }
        : {
            bg: theme.plannedBg,
            border: theme.plannedBorder,
            tint: theme.plannedText,
            Icon: Clock,
          };

  const Icon = palette.Icon;

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderStyle: stage === 'planned' ? 'dashed' : 'solid',
        },
      ]}
    >
      <View style={styles.bannerHeader}>
        <View style={styles.bannerTitleRow}>
          <Icon size={15} color={palette.tint} strokeWidth={2} />
          <Text style={[styles.bannerTitle, { color: theme.text }]}>
            {title}
          </Text>
        </View>
        {milestone ? <DevBadge stage={stage} milestone={milestone} /> : null}
      </View>
      <Text style={[styles.bannerDesc, { color: theme.textSec }]}>
        {description}
      </Text>
    </View>
  );
}

interface PlannedFeatureRowProps {
  title: string;
  subtitle: string;
  milestone: string;
  details: string;
  icon: React.ReactNode;
  showDivider?: boolean;
}

export function PlannedFeatureRow({
  title,
  subtitle,
  milestone,
  details,
  icon,
  showDivider = false,
}: PlannedFeatureRowProps) {
  const { theme } = useTheme();

  const handlePress = () => {
    Alert.alert(`${title} (${milestone})`, details, [{ text: 'Got it' }]);
  };

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.plannedRow,
        showDivider && {
          borderTopWidth: 1,
          borderTopColor: theme.border,
        },
        pressed && { opacity: 0.72 },
      ]}
    >
      <View style={styles.plannedLeft}>
        <View
          style={[
            styles.plannedIconWrap,
            {
              backgroundColor: theme.plannedBg,
              borderColor: theme.plannedBorder,
            },
          ]}
        >
          {icon}
        </View>
        <View style={styles.plannedCopy}>
          <Text style={[styles.plannedTitle, { color: theme.textSec }]}>
            {title}
          </Text>
          <Text style={[styles.plannedSubtitle, { color: theme.textMuted }]}>
            {subtitle}
          </Text>
        </View>
      </View>
      <DevBadge stage="planned" milestone={milestone} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  banner: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexShrink: 1,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  bannerDesc: {
    fontSize: 12,
    lineHeight: 18,
  },
  plannedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
  plannedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  plannedIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plannedCopy: {
    flex: 1,
    gap: 2,
  },
  plannedTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  plannedSubtitle: {
    fontSize: 12,
  },
});
