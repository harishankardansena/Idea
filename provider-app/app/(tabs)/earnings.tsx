import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CashLedgerBanner } from '../../src/components/CashLedgerBanner';
import { LanguageToggle } from '../../src/components/LanguageToggle';
import { useAuth } from '../../src/context/AuthContext';
import { useI18n } from '../../src/context/I18nContext';
import { api } from '../../src/lib/api';
import { formatDateTimeIST, formatRupeesFromPaise } from '../../src/lib/format';
import {
  LedgerEntryType,
  PayoutDto,
  ProviderEarningsDto,
} from '../../src/types/shared';

export default function EarningsScreen() {
  const { t } = useI18n();
  const { providerProfile } = useAuth();

  const [earnings, setEarnings] = useState<ProviderEarningsDto | null>(null);
  const [payouts, setPayouts] = useState<PayoutDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const hasLoadedRef = React.useRef(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [earningsRes, payoutsRes] = await Promise.all([
        api.getEarnings(),
        api.getPayouts(),
      ]);
      setEarnings(earningsRes);
      setPayouts(Array.isArray(payoutsRes) ? payoutsRes : []);
      hasLoadedRef.current = true;
    } catch {
      // Keep prior state on transient error
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadData(hasLoadedRef.current);
    }, [loadData])
  );

  const ledgerBalancePaise =
    earnings?.ledgerBalancePaise ?? providerProfile?.ledgerBalancePaise ?? 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              void loadData(true);
            }}
          />
        }
      >
        <View style={styles.headerRow}>
          <Text style={styles.title}>{t('earningsTitle')}</Text>
          <LanguageToggle compact />
        </View>

        {isLoading && !earnings ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="large" color="#1E3A8A" />
          </View>
        ) : (
          <>
            <CashLedgerBanner ledgerBalancePaise={ledgerBalancePaise} />

            {/* Top Metrics Grid */}
            <View style={styles.grid}>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>{t('todayEarnings')}</Text>
                <Text style={styles.metricValue}>
                  {formatRupeesFromPaise(earnings?.todayEarningsPaise ?? 0)}
                </Text>
              </View>

              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>{t('totalEarnings')}</Text>
                <Text style={styles.metricValue}>
                  {formatRupeesFromPaise(earnings?.totalEarningsPaise ?? 0)}
                </Text>
              </View>

              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>{t('commissionDeductions')}</Text>
                <Text style={[styles.metricValue, { color: '#B45309' }]}>
                  {formatRupeesFromPaise(earnings?.totalCommissionPaise ?? 0)}
                </Text>
              </View>

              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>{t('completedJobsCount')}</Text>
                <Text style={styles.metricValue}>
                  {earnings?.completedJobs ?? providerProfile?.completedJobs ?? 0}
                </Text>
              </View>
            </View>

            {/* Cash Dues vs Payout Due */}
            <View style={styles.splitCard}>
              <View style={styles.splitCol}>
                <Text style={styles.splitLabel}>{t('cashDuesLabel')}</Text>
                <Text style={[styles.splitValue, { color: '#B91C1C' }]}>
                  {formatRupeesFromPaise(earnings?.cashDuesPaise ?? 0)}
                </Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.splitCol}>
                <Text style={styles.splitLabel}>{t('payoutDueLabel')}</Text>
                <Text style={[styles.splitValue, { color: '#15803D' }]}>
                  {formatRupeesFromPaise(earnings?.payoutDuePaise ?? 0)}
                </Text>
              </View>
            </View>

            {/* Commission Ledger Entries */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('recentTransactions')}</Text>
              {!earnings?.ledgerEntries || earnings.ledgerEntries.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>{t('noLedgerEntries')}</Text>
                </View>
              ) : (
                earnings.ledgerEntries.map((entry) => {
                  const isCredit =
                    entry.amountPaise > 0 ||
                    entry.entryType === LedgerEntryType.ONLINE_EARNING_CREDIT;
                  return (
                    <View key={entry.id} style={styles.rowCard}>
                      <View style={styles.iconCircle}>
                        <Ionicons
                          name={isCredit ? 'arrow-down-outline' : 'arrow-up-outline'}
                          size={16}
                          color={isCredit ? '#15803D' : '#B91C1C'}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{entry.description}</Text>
                        <Text style={styles.rowSub}>
                          {formatDateTimeIST(entry.createdAt)} • {entry.entryType}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.rowAmount,
                          { color: entry.amountPaise >= 0 ? '#15803D' : '#B91C1C' },
                        ]}
                      >
                        {formatRupeesFromPaise(entry.amountPaise, true)}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>

            {/* Payout History */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('payoutHistoryTitle')}</Text>
              {!Array.isArray(payouts) || payouts.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>{t('noPayouts')}</Text>
                </View>
              ) : (
                payouts.map((payout) => (
                  <View key={payout.id} style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>
                        {formatRupeesFromPaise(payout.amountPaise)}
                      </Text>
                      <Text style={styles.rowSub}>
                        {formatDateTimeIST(payout.processedAt ?? payout.createdAt)}
                        {payout.reference ? ` • Ref: ${payout.reference}` : ''}
                      </Text>
                    </View>
                    <View style={styles.statusPill}>
                      <Text style={styles.statusPillText}>{payout.status}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  loaderBox: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  metricValue: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
  },
  splitCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  splitCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  divider: {
    width: 1,
    height: 36,
    backgroundColor: '#E2E8F0',
  },
  splitLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  splitValue: {
    fontSize: 18,
    fontWeight: '900',
  },
  section: {
    gap: 8,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  rowSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  rowAmount: {
    fontSize: 15,
    fontWeight: '800',
  },
  statusPill: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1E3A8A',
  },
});
