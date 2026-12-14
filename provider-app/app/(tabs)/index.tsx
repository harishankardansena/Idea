import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { CashLedgerBanner } from '../../src/components/CashLedgerBanner';
import { LanguageToggle } from '../../src/components/LanguageToggle';
import { OfferCard } from '../../src/components/OfferCard';
import { BookingStatusBadge, VerificationBadge } from '../../src/components/StatusBadge';
import { useAuth } from '../../src/context/AuthContext';
import { useI18n } from '../../src/context/I18nContext';
import { api, ApiError } from '../../src/lib/api';
import { formatDateTimeIST, formatRupeesFromPaise } from '../../src/lib/format';
import { providerSocket } from '../../src/lib/socket';
import {
  BookingDto,
  BookingOfferDto,
  OfferStatus,
  VerificationStatus,
} from '../../src/types/shared';

export default function ProviderDashboardScreen() {
  const { t } = useI18n();
  const { user, providerProfile, setProviderProfile, refreshProviderProfile } = useAuth();
  const router = useRouter();

  const [offers, setOffers] = useState<BookingOfferDto[]>([]);
  const [activeJobs, setActiveJobs] = useState<BookingDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isTogglingOnline, setIsTogglingOnline] = useState(false);
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);

  const loadDashboardData = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoading(true);
      try {
        const [, reqData] = await Promise.all([
          refreshProviderProfile(),
          api.getProviderRequests(),
        ]);

        const nowMs = Date.now();
        const validOffers = (reqData.offers ?? [])
          .map((o) => ({
            ...o,
            id: o.id ?? (o as unknown as { offerId?: string }).offerId ?? '',
          }))
          .filter(
            (o) =>
              Boolean(o.id) &&
              Boolean(o.booking) &&
              o.status === OfferStatus.PENDING &&
              new Date(o.expiresAt).getTime() > nowMs
          );
        setOffers(validOffers);
        setActiveJobs([
          ...(reqData.activeBookings ?? []),
          ...(reqData.scheduledBookings ?? []),
        ]);
      } catch {
        // Keep existing state on transient error
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [refreshProviderProfile]
  );

  useFocusEffect(
    useCallback(() => {
      void loadDashboardData(true);
    }, [loadDashboardData])
  );

  // Real-time Socket.IO subscription for incoming instant offers & booking updates
  useEffect(() => {
    const unsubscribe = providerSocket.subscribe({
      onOfferNew: (rawOffer) => {
        const normalizedId =
          rawOffer?.id ?? (rawOffer as unknown as { offerId?: string })?.offerId;
        if (!normalizedId || !rawOffer?.booking) {
          void loadDashboardData(true);
          return;
        }
        const newOffer: BookingOfferDto = {
          ...rawOffer,
          id: normalizedId,
          status: rawOffer.status ?? OfferStatus.PENDING,
        };

        // Loud haptic + vibration alert for incoming instant job
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        Vibration.vibrate([0, 450, 200, 450]);

        setOffers((prev) => {
          const exists = prev.some((item) => item.id === newOffer.id);
          if (exists) return prev;
          return [newOffer, ...prev];
        });
      },
      onOfferExpired: ({ offerId }) => {
        setOffers((prev) => prev.filter((item) => item.id !== offerId));
      },
      onOfferClaimed: ({ offerId, bookingId }) => {
        setOffers((prev) =>
          prev.filter(
            (item) =>
              item.id !== offerId && item.bookingId !== bookingId
          )
        );
      },
      onBookingAssigned: (booking) => {
        if (!booking?.id || !booking?.customerAddress) {
          void loadDashboardData(true);
          return;
        }
        setActiveJobs((prev) => {
          const withoutDup = prev.filter((b) => b.id !== booking.id);
          return [booking, ...withoutDup];
        });
      },
      onBookingUpdated: (updated) => {
        if (!updated?.id) {
          void loadDashboardData(true);
          return;
        }
        setActiveJobs((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b))
        );
      },
    });

    return unsubscribe;
  }, []);

  const handleToggleOnline = async (nextOnline: boolean) => {
    if (!providerProfile) return;

    if (
      nextOnline &&
      providerProfile.verificationStatus !== VerificationStatus.VERIFIED
    ) {
      Alert.alert(t('statusPending'), t('verifyRequiredToOnline'));
      return;
    }

    setIsTogglingOnline(true);
    try {
      if (nextOnline) {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.granted) {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          await api.updateLocation(pos.coords.latitude, pos.coords.longitude);
        }
      }

      const updated = await api.updateAvailability({ isOnline: nextOnline });
      setProviderProfile(updated);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('offlineNotice');
      Alert.alert(t('errorTitle'), message);
    } finally {
      setIsTogglingOnline(false);
    }
  };

  const handleAcceptOffer = async (offer: BookingOfferDto) => {
    setBusyOfferId(offer.id);
    try {
      const res = await api.acceptOffer(offer.id);
      setOffers((prev) => prev.filter((item) => item.id !== offer.id));
      if (res?.booking) {
        setActiveJobs((prev) => [
          res.booking,
          ...prev.filter((b) => b.id !== res.booking.id),
        ]);
        router.push(`/job/${res.booking.id}`);
      }
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('offlineNotice');
      Alert.alert(t('errorTitle'), message);
      void loadDashboardData(true);
    } finally {
      setBusyOfferId(null);
    }
  };

  const handleRejectOffer = async (offer: BookingOfferDto) => {
    setBusyOfferId(offer.id);
    try {
      await api.rejectOffer(offer.id);
      setOffers((prev) => prev.filter((item) => item.id !== offer.id));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('offlineNotice');
      Alert.alert(t('errorTitle'), message);
    } finally {
      setBusyOfferId(null);
    }
  };

  const handleOfferExpired = useCallback((offerId: string) => {
    setOffers((prev) => prev.filter((item) => item.id !== offerId));
  }, []);

  if (isLoading && !providerProfile) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" color="#1E3A8A" />
      </SafeAreaView>
    );
  }

  const displayName = user?.name || providerProfile?.user?.name || t('partnerFallback');
  const verificationStatus =
    providerProfile?.verificationStatus ?? VerificationStatus.PENDING;
  const isVerified = verificationStatus === VerificationStatus.VERIFIED;
  const isOnline = Boolean(providerProfile?.isOnline);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              void loadDashboardData(true);
            }}
          />
        }
      >
        {/* Top Header + 1-tap Language Toggle */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greetingText}>
              {t('greeting', { name: displayName })}
            </Text>
            <View style={styles.badgeLine}>
              <VerificationBadge status={verificationStatus} />
              {providerProfile?.activeCity?.city ? (
                <Text style={styles.cityLabel}>
                  • {providerProfile.activeCity.city}
                </Text>
              ) : null}
            </View>
          </View>
          <LanguageToggle />
        </View>

        {/* KYC Warning Banner when not verified */}
        {!isVerified ? (
          <View style={styles.kycAlertCard}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.kycAlertText}>{t('verifyRequiredToOnline')}</Text>
              {verificationStatus === VerificationStatus.REJECTED &&
              providerProfile?.rejectionReason ? (
                <Text style={styles.rejectionReason}>
                  {t('rejectionReasonPrefix')}
                  {providerProfile.rejectionReason}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              style={styles.kycBtn}
              onPress={() => router.push('/onboarding')}
            >
              <Text style={styles.kycBtnText}>{t('reuploadKyc')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Online / Offline Duty Toggle Card */}
        <View
          style={[
            styles.dutyCard,
            isOnline ? styles.dutyCardOnline : styles.dutyCardOffline,
          ]}
        >
          <View style={styles.dutyLeft}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isOnline ? '#22C55E' : '#94A3B8' },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.dutyStatusTitle}>
                {isOnline ? t('onlineStatus') : t('offlineStatus')}
              </Text>
              <Text style={styles.dutyStatusSub}>
                {isOnline ? t('goOnline') : t('goOffline')}
              </Text>
            </View>
          </View>

          {isTogglingOnline ? (
            <ActivityIndicator color="#1E3A8A" />
          ) : (
            <Switch
              value={isOnline}
              onValueChange={(val) => void handleToggleOnline(val)}
              trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
              thumbColor={isOnline ? '#16A34A' : '#64748B'}
            />
          )}
        </View>

        {/* Cash Commission Ledger Banner */}
        <CashLedgerBanner
          ledgerBalancePaise={providerProfile?.ledgerBalancePaise ?? 0}
        />

        {/* Incoming Instant Job Offers */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>{t('incomingOffersTitle')}</Text>
            {offers.length > 0 ? (
              <View style={styles.countPill}>
                <Text style={styles.countText}>{offers.length}</Text>
              </View>
            ) : null}
          </View>

          {offers.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="notifications-off-outline" size={24} color="#94A3B8" />
              <Text style={styles.emptyText}>{t('noIncomingOffers')}</Text>
            </View>
          ) : (
            offers.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                isBusy={busyOfferId === offer.id}
                onAccept={(item) => void handleAcceptOffer(item)}
                onReject={(item) => void handleRejectOffer(item)}
                onExpired={handleOfferExpired}
              />
            ))
          )}
        </View>

        {/* Today's Active & Scheduled Jobs */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>{t('todaysJobsTitle')}</Text>

          {activeJobs.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-outline" size={24} color="#94A3B8" />
              <Text style={styles.emptyText}>{t('noActiveJobs')}</Text>
            </View>
          ) : (
            activeJobs.map((job) => {
              const amountPaise =
                job.finalAmountPaise ??
                job.quotedAmountPaise ??
                job.service?.basePricePaise ??
                0;

              return (
                <TouchableOpacity
                  key={job.id}
                  style={styles.jobCard}
                  onPress={() => router.push(`/job/${job.id}`)}
                  activeOpacity={0.85}
                >
                  <View style={styles.jobTopRow}>
                    <BookingStatusBadge status={job.bookingStatus} />
                    <Text style={styles.jobAmount}>
                      {formatRupeesFromPaise(amountPaise)}
                    </Text>
                  </View>

                  <Text style={styles.jobServiceName}>
                    {job.service?.name ?? job.category?.name ?? 'Home Service'}
                  </Text>

                  <View style={styles.jobMetaRow}>
                    <Ionicons name="location-outline" size={15} color="#475569" />
                    <Text style={styles.jobAddress} numberOfLines={2}>
                      {job.customerAddress}
                    </Text>
                  </View>

                  {job.scheduledAt ? (
                    <Text style={styles.scheduledAtText}>
                      {t('scheduledFor', { time: formatDateTimeIST(job.scheduledAt) })}
                    </Text>
                  ) : null}

                  <View style={styles.jobFooter}>
                    <Text style={styles.openJobLink}>{t('viewJob')}</Text>
                    <Ionicons name="chevron-forward" size={16} color="#1E3A8A" />
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  greetingText: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  badgeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  cityLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  kycAlertCard: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  kycAlertText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#92400E',
    lineHeight: 18,
  },
  rejectionReason: {
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '700',
  },
  kycBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#92400E',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  kycBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  dutyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  dutyCardOnline: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  dutyCardOffline: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
  },
  dutyLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingRight: 10,
  },
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  dutyStatusTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
  },
  dutyStatusSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  sectionBlock: {
    gap: 10,
    marginTop: 4,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  countPill: {
    backgroundColor: '#EA580C',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  countText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  jobCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  jobTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  jobAmount: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  jobServiceName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E293B',
  },
  jobMetaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  jobAddress: {
    flex: 1,
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  scheduledAtText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E40AF',
  },
  jobFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  openJobLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E3A8A',
  },
});
