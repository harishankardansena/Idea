import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../context/I18nContext';
import { TranslationKey } from '../i18n/translations';
import { getBookingStatusStyle, getVerificationBadgeStyle } from '../lib/format';
import { BookingStatus, VerificationStatus } from '../types/shared';

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const { t } = useI18n();
  const palette = getVerificationBadgeStyle(status);

  const labelKey: TranslationKey =
    status === VerificationStatus.VERIFIED
      ? 'statusVerified'
      : status === VerificationStatus.REJECTED
        ? 'statusRejected'
        : 'statusPending';

  const iconName =
    status === VerificationStatus.VERIFIED
      ? 'checkmark-circle'
      : status === VerificationStatus.REJECTED
        ? 'close-circle'
        : 'time';

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: 1,
        },
      ]}
    >
      <Ionicons name={iconName} size={14} color={palette.text} />
      <Text style={[styles.text, { color: palette.text }]}>{t(labelKey)}</Text>
    </View>
  );
}

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const { t } = useI18n();
  const palette = getBookingStatusStyle(status);
  const key = `booking_${status}` as TranslationKey;

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.text }]}>{t(key)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
});
