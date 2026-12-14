import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BOOKING_STATUS_META } from '@/constants/theme';
import { BookingStatus } from '@/types/shared';

interface StatusPillProps {
  status: BookingStatus;
  compact?: boolean;
}

export function StatusPill({ status, compact = false }: StatusPillProps) {
  const meta = BOOKING_STATUS_META[status] ?? {
    label: status,
    bg: '#F1F5F9',
    text: '#475569',
    description: '',
  };

  return (
    <View style={[styles.pill, compact && styles.pillCompact, { backgroundColor: meta.bg }]}>
      <View style={[styles.dot, { backgroundColor: meta.text }]} />
      <Text style={[styles.label, compact && styles.labelCompact, { color: meta.text }]}>
        {meta.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    gap: 6,
  },
  pillCompact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  labelCompact: {
    fontSize: 11,
  },
});
