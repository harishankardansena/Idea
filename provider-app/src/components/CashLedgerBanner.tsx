import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../context/I18nContext';
import { formatRupeesFromPaise } from '../lib/format';
import { PLATFORM_CONSTANTS } from '../types/shared';

interface CashLedgerBannerProps {
  ledgerBalancePaise: number;
}

const WARNING_THRESHOLD_PAISE = -35000; // -₹350 warning before -₹500 cap

export function CashLedgerBanner({ ledgerBalancePaise }: CashLedgerBannerProps) {
  const { t } = useI18n();

  const isAtOrBelowCap =
    ledgerBalancePaise <= PLATFORM_CONSTANTS.CASH_COMMISSION_MIN_LEDGER_PAISE;
  const isNearCap = !isAtOrBelowCap && ledgerBalancePaise <= WARNING_THRESHOLD_PAISE;

  const containerStyle = isAtOrBelowCap
    ? styles.cardCritical
    : isNearCap
      ? styles.cardWarning
      : ledgerBalancePaise < 0
        ? styles.cardNeutralNeg
        : styles.cardPositive;

  const accentColor = isAtOrBelowCap
    ? '#B91C1C'
    : isNearCap
      ? '#B45309'
      : ledgerBalancePaise < 0
        ? '#1F2937'
        : '#15803D';

  const iconName = isAtOrBelowCap
    ? 'alert-circle'
    : isNearCap
      ? 'warning'
      : 'wallet-outline';

  return (
    <View style={[styles.card, containerStyle]}>
      <View style={styles.rowBetween}>
        <View style={styles.titleRow}>
          <Ionicons name={iconName} size={20} color={accentColor} />
          <Text style={[styles.title, { color: accentColor }]}>{t('ledgerTitle')}</Text>
        </View>
        <Text style={[styles.amount, { color: accentColor }]}>
          {formatRupeesFromPaise(ledgerBalancePaise, true)}
        </Text>
      </View>

      <Text style={styles.hint}>
        {isAtOrBelowCap
          ? t('ledgerPausedAlert')
          : isNearCap
            ? t('ledgerWarningNearCap')
            : ledgerBalancePaise < 0
              ? t('ledgerNegativeHint')
              : t('ledgerPositiveHint')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    gap: 6,
  },
  cardPositive: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  cardNeutralNeg: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  cardWarning: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  cardCritical: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  amount: {
    fontSize: 18,
    fontWeight: '800',
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
    color: '#475569',
  },
});
