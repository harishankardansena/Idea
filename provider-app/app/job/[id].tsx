import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { BookingStatusBadge } from '../../src/components/StatusBadge';
import { useAuth } from '../../src/context/AuthContext';
import { useI18n } from '../../src/context/I18nContext';
import { api, ApiError } from '../../src/lib/api';
import { formatDateTimeIST, formatRupeesFromPaise } from '../../src/lib/format';
import {
  CompressedImageAsset,
  pickAndCompressImage,
  uploadFileToPresignedUrl,
} from '../../src/lib/media';
import { providerSocket } from '../../src/lib/socket';
import {
  BOOKING_TRANSITIONS,
  BookingDto,
  BookingStatus,
  PaymentMethod,
} from '../../src/types/shared';

export default function ActiveJobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { refreshProviderProfile } = useAuth();
  const router = useRouter();

  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isActing, setIsActing] = useState(false);

  // Start OTP input
  const [startOtp, setStartOtp] = useState('');

  // Extra-work estimate form
  const [extraAmountRupees, setExtraAmountRupees] = useState('');
  const [extraDesc, setExtraDesc] = useState('');
  const [showExtraWorkForm, setShowExtraWorkForm] = useState(false);

  // Completion photo & notes
  const [completionPhoto, setCompletionPhoto] =
    useState<CompressedImageAsset | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');

  const loadBooking = useCallback(
    async (silent = false) => {
      if (!id) return;
      if (!silent) setIsLoading(true);
      try {
        const data = await api.getBooking(id);
        setBooking(data);
      } catch (err) {
        const message = err instanceof ApiError ? err.message : t('offlineNotice');
        Alert.alert(t('errorTitle'), message);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [id, t]
  );

  useEffect(() => {
    void loadBooking();
  }, [loadBooking]);

  // Socket.IO room join & live updates
  useEffect(() => {
    if (!id) return;
    providerSocket.joinBooking(id);

    const unsubscribe = providerSocket.subscribe({
      onBookingUpdated: (updated) => {
        if (updated.id === id) {
          setBooking(updated);
        }
      },
      onExtraWorkResponded: (payload) => {
        if (payload.bookingId === id) {
          if (payload.booking) {
            setBooking(payload.booking);
          } else {
            void loadBooking(true);
          }
        }
      },
    });

    return () => {
      unsubscribe();
      providerSocket.leaveBooking(id);
    };
  }, [id, loadBooking]);

  // Emit live GPS location via Socket.IO while PROVIDER_EN_ROUTE
  useEffect(() => {
    if (!id || booking?.bookingStatus !== BookingStatus.PROVIDER_EN_ROUTE) {
      return;
    }

    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted || cancelled) return;

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 15,
          },
          (pos) => {
            if (cancelled) return;
            providerSocket.emitLocationUpdate({
              bookingId: id,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              heading: pos.coords.heading,
            });
          }
        );
      } catch {
        // Ignore GPS stream error on unsupported devices
      }
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [id, booking?.bookingStatus]);

  const handleOpenMaps = () => {
    if (!booking) return;
    const { latitude, longitude, customerAddress } = booking;
    const label = encodeURIComponent(customerAddress || 'Customer Location');
    const url = Platform.select({
      ios: `maps:0,0?q=${label}@${latitude},${longitude}`,
      android: `geo:${latitude},${longitude}?q=${latitude},${longitude}(${label})`,
      default: `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
    });
    if (url) {
      void Linking.openURL(url).catch(() => {
        void Linking.openURL(
          `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
        );
      });
    }
  };

  const canTransitionTo = (target: BookingStatus): boolean => {
    if (!booking) return false;
    return BOOKING_TRANSITIONS[booking.bookingStatus]?.includes(target) ?? false;
  };

  const handleMarkEnRoute = async () => {
    if (!id) return;
    setIsActing(true);
    try {
      const updated = await api.markEnRoute(id);
      setBooking(updated);
    } catch (err) {
      Alert.alert(
        t('errorTitle'),
        err instanceof ApiError ? err.message : t('offlineNotice')
      );
    } finally {
      setIsActing(false);
    }
  };

  const handleMarkArrived = async () => {
    if (!id) return;
    setIsActing(true);
    try {
      const updated = await api.markArrived(id);
      setBooking(updated);
    } catch (err) {
      Alert.alert(
        t('errorTitle'),
        err instanceof ApiError ? err.message : t('offlineNotice')
      );
    } finally {
      setIsActing(false);
    }
  };

  const handleVerifyStartOtp = async () => {
    if (!id) return;
    const cleanOtp = startOtp.trim();
    if (!/^\d{4}$/.test(cleanOtp)) {
      Alert.alert(t('errorTitle'), t('invalidStartOtp'));
      return;
    }

    setIsActing(true);
    try {
      const updated = await api.startBooking(id, cleanOtp);
      setBooking(updated);
      setStartOtp('');
    } catch (err) {
      Alert.alert(
        t('errorTitle'),
        err instanceof ApiError ? err.message : t('offlineNotice')
      );
    } finally {
      setIsActing(false);
    }
  };

  const handleSubmitExtraWork = async () => {
    if (!id) return;
    const amountNum = parseFloat(extraAmountRupees);
    if (!Number.isFinite(amountNum) || amountNum <= 0 || !extraDesc.trim()) {
      Alert.alert(t('errorTitle'), t('invalidExtraWork'));
      return;
    }

    setIsActing(true);
    try {
      const updated = await api.submitExtraWork(id, {
        extraWorkAmountPaise: Math.round(amountNum * 100),
        extraWorkDescription: extraDesc.trim(),
      });
      setBooking(updated);
      setExtraAmountRupees('');
      setExtraDesc('');
      setShowExtraWorkForm(false);
      Alert.alert(t('successTitle'), t('extraWorkSent'));
    } catch (err) {
      Alert.alert(
        t('errorTitle'),
        err instanceof ApiError ? err.message : t('offlineNotice')
      );
    } finally {
      setIsActing(false);
    }
  };

  const handlePickCompletionPhoto = () => {
    Alert.alert(t('completeSectionTitle'), t('takeCompletionPhoto'), [
      { text: 'Camera', onPress: () => void runPhotoPick('camera') },
      { text: 'Gallery', onPress: () => void runPhotoPick('library') },
      { text: t('cancel'), style: 'cancel' },
    ]);
  };

  const runPhotoPick = async (source: 'camera' | 'library') => {
    try {
      const asset = await pickAndCompressImage(source);
      if (asset) setCompletionPhoto(asset);
    } catch (err) {
      Alert.alert(
        t('errorTitle'),
        err instanceof Error ? err.message : 'Unable to select photo.'
      );
    }
  };

  const handleCompleteService = async () => {
    if (!id) return;
    setIsActing(true);
    try {
      let completionPhotoKey: string | undefined;
      if (completionPhoto) {
        const presign = await api.requestCompletionPhotoUploadUrl(
          id,
          completionPhoto.fileName
        );
        await uploadFileToPresignedUrl(
          presign.uploadUrl,
          completionPhoto.uri,
          completionPhoto.mimeType
        );
        completionPhotoKey = presign.r2ObjectKey ?? presign.document?.r2ObjectKey;
      }

      const updated = await api.completeBooking(id, {
        completionPhotoKey,
        notes: completionNotes.trim() || undefined,
      });
      setBooking(updated);
      await refreshProviderProfile();
    } catch (err) {
      Alert.alert(
        t('errorTitle'),
        err instanceof ApiError ? err.message : t('offlineNotice')
      );
    } finally {
      setIsActing(false);
    }
  };

  if (isLoading && !booking) {
    return (
      <SafeAreaView style={styles.centered}>
        <Stack.Screen options={{ title: t('jobScreenTitle') }} />
        <ActivityIndicator size="large" color="#1E3A8A" />
      </SafeAreaView>
    );
  }

  if (!booking) {
    return (
      <SafeAreaView style={styles.centered}>
        <Stack.Screen options={{ title: t('jobScreenTitle') }} />
        <Text style={styles.errorText}>{t('errorTitle')}</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => router.back()}>
          <Text style={styles.primaryBtnText}>{t('back')}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const status = booking.bookingStatus;
  const isCompletedState =
    status === BookingStatus.COMPLETED ||
    status === BookingStatus.PAYMENT_CONFIRMED ||
    status === BookingStatus.CLOSED;

  const estimatedTotalPaise =
    booking.finalAmountPaise ??
    (booking.quotedAmountPaise ?? booking.service?.basePricePaise ?? 0) +
      (booking.extraWorkAmountPaise ?? 0);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <Stack.Screen options={{ title: t('jobScreenTitle') }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                void loadBooking(true);
              }}
            />
          }
        >
          {/* Header Status & Price */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <BookingStatusBadge status={status} />
              <Text style={styles.priceText}>
                {formatRupeesFromPaise(estimatedTotalPaise)}
              </Text>
            </View>

            <Text style={styles.serviceTitle}>
              {booking.service?.name ?? booking.category?.name ?? 'Home Service'}
            </Text>

            <View style={styles.metaRow}>
              <Text style={styles.metaChip}>
                {booking.paymentMethod === PaymentMethod.CASH
                  ? t('cashPaymentBadge')
                  : t('onlinePaymentBadge')}
              </Text>
              {booking.scheduledAt ? (
                <Text style={styles.metaDate}>
                  {t('scheduledFor', { time: formatDateTimeIST(booking.scheduledAt) })}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Live GPS Tracking Banner when En Route */}
          {status === BookingStatus.PROVIDER_EN_ROUTE ? (
            <View style={styles.liveGpsBanner}>
              <Ionicons name="navigate" size={18} color="#1E40AF" />
              <Text style={styles.liveGpsText}>{t('liveTrackingActive')}</Text>
            </View>
          ) : null}

          {/* Customer Address + Map Coordinates Link */}
          <View style={styles.card}>
            <Text style={styles.sectionLabel}>{t('customerAddressLabel')}</Text>
            <Text style={styles.addressText}>{booking.customerAddress}</Text>
            <Text style={styles.coordsText}>
              GPS: {booking.latitude.toFixed(5)}, {booking.longitude.toFixed(5)}
            </Text>

            <TouchableOpacity
              style={styles.mapBtn}
              onPress={handleOpenMaps}
              activeOpacity={0.85}
            >
              <Ionicons name="map-outline" size={18} color="#1E3A8A" />
              <Text style={styles.mapBtnText}>{t('openInMaps')}</Text>
            </TouchableOpacity>

            <Text style={[styles.sectionLabel, { marginTop: 8 }]}>
              {t('customerNotesLabel')}
            </Text>
            <Text style={styles.notesText}>
              {booking.description || t('noCustomerNotes')}
            </Text>
          </View>

          {/* Status Transition Actions */}
          {canTransitionTo(BookingStatus.PROVIDER_EN_ROUTE) ? (
            <TouchableOpacity
              style={[styles.primaryBtn, isActing && styles.btnDisabled]}
              onPress={() => void handleMarkEnRoute()}
              disabled={isActing}
            >
              {isActing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="navigate-circle-outline" size={20} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>{t('markEnRoute')}</Text>
                </>
              )}
            </TouchableOpacity>
          ) : null}

          {canTransitionTo(BookingStatus.ARRIVED) ? (
            <TouchableOpacity
              style={[styles.indigoBtn, isActing && styles.btnDisabled]}
              onPress={() => void handleMarkArrived()}
              disabled={isActing}
            >
              {isActing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="flag-outline" size={20} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>{t('markArrived')}</Text>
                </>
              )}
            </TouchableOpacity>
          ) : null}

          {/* Enter 4-Digit Start OTP */}
          {status === BookingStatus.ARRIVED ? (
            <View style={styles.card}>
              <Text style={styles.sectionLabel}>{t('startOtpTitle')}</Text>
              <Text style={styles.hintText}>{t('startOtpHint')}</Text>

              <TextInput
                style={styles.otpInput}
                value={startOtp}
                onChangeText={setStartOtp}
                placeholder={t('startOtpPlaceholder')}
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                maxLength={4}
              />

              <TouchableOpacity
                style={[styles.greenBtn, isActing && styles.btnDisabled]}
                onPress={() => void handleVerifyStartOtp()}
                disabled={isActing}
              >
                {isActing ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>{t('verifyAndStart')}</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Pending Extra Work Approval Banner */}
          {status === BookingStatus.REVISION_PENDING ? (
            <View style={styles.pendingBanner}>
              <Ionicons name="time-outline" size={20} color="#9A3412" />
              <Text style={styles.pendingText}>
                {t('extraWorkPendingBanner', {
                  amount: ((booking.extraWorkAmountPaise ?? 0) / 100).toFixed(0),
                })}
              </Text>
            </View>
          ) : null}

          {/* In-Progress Controls: Extra-Work Estimate + Completion Photo & Complete */}
          {status === BookingStatus.IN_PROGRESS ? (
            <>
              {/* Extra Work Form */}
              <View style={styles.card}>
                <TouchableOpacity
                  style={styles.rowBetween}
                  onPress={() => setShowExtraWorkForm((v) => !v)}
                >
                  <Text style={styles.sectionLabel}>{t('extraWorkTitle')}</Text>
                  <Ionicons
                    name={showExtraWorkForm ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color="#475569"
                  />
                </TouchableOpacity>

                {showExtraWorkForm ? (
                  <View style={{ gap: 10, marginTop: 6 }}>
                    <Text style={styles.inputLabel}>{t('extraAmountLabel')}</Text>
                    <TextInput
                      style={styles.input}
                      value={extraAmountRupees}
                      onChangeText={setExtraAmountRupees}
                      placeholder={t('extraAmountPlaceholder')}
                      placeholderTextColor="#94A3B8"
                      keyboardType="decimal-pad"
                    />

                    <Text style={styles.inputLabel}>{t('extraDescLabel')}</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                      value={extraDesc}
                      onChangeText={setExtraDesc}
                      placeholder={t('extraDescPlaceholder')}
                      placeholderTextColor="#94A3B8"
                      multiline
                    />

                    <TouchableOpacity
                      style={[styles.amberBtn, isActing && styles.btnDisabled]}
                      onPress={() => void handleSubmitExtraWork()}
                      disabled={isActing}
                    >
                      {isActing ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>
                          {t('submitExtraWork')}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>

              {/* Complete Service Card */}
              <View style={styles.card}>
                <Text style={styles.sectionLabel}>{t('completeSectionTitle')}</Text>
                <Text style={styles.hintText}>{t('completionPhotoHint')}</Text>

                <TouchableOpacity
                  style={styles.photoBox}
                  onPress={handlePickCompletionPhoto}
                  activeOpacity={0.85}
                >
                  {completionPhoto ? (
                    <View style={{ width: '100%', alignItems: 'center', gap: 8 }}>
                      <Image
                        source={{ uri: completionPhoto.uri }}
                        style={styles.previewImage}
                      />
                      <Text style={styles.retakeText}>{t('retakePhoto')}</Text>
                    </View>
                  ) : (
                    <View style={styles.photoPlaceholder}>
                      <Ionicons name="camera-outline" size={28} color="#1E3A8A" />
                      <Text style={styles.photoBtnText}>
                        {t('takeCompletionPhoto')}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>

                <Text style={styles.inputLabel}>{t('completionNotesLabel')}</Text>
                <TextInput
                  style={styles.input}
                  value={completionNotes}
                  onChangeText={setCompletionNotes}
                  placeholder={t('completionNotesPlaceholder')}
                  placeholderTextColor="#94A3B8"
                />

                <TouchableOpacity
                  style={[styles.greenBtn, isActing && styles.btnDisabled]}
                  onPress={() => void handleCompleteService()}
                  disabled={isActing}
                >
                  {isActing ? (
                    <View style={styles.busyRow}>
                      <ActivityIndicator color="#FFFFFF" size="small" />
                      <Text style={styles.primaryBtnText}>
                        {t('completingService')}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {t('completeServiceBtn')}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          ) : null}

          {/* Completed Bill Summary */}
          {isCompletedState ? (
            <View style={styles.completedCard}>
              <View style={styles.completedHeader}>
                <Ionicons name="checkmark-circle" size={28} color="#16A34A" />
                <Text style={styles.completedTitle}>{t('jobCompletedTitle')}</Text>
              </View>

              <View style={styles.billRow}>
                <Text style={styles.billLabel}>{t('finalBillLabel')}</Text>
                <Text style={styles.billValue}>
                  {formatRupeesFromPaise(estimatedTotalPaise)}
                </Text>
              </View>

              {booking.platformCommissionPaise !== null ? (
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>
                    {t('commissionDeductedLabel')}
                  </Text>
                  <Text style={styles.billValue}>
                    {formatRupeesFromPaise(booking.platformCommissionPaise)}
                  </Text>
                </View>
              ) : null}

              <View style={styles.paymentInstruction}>
                <Text style={styles.paymentInstructionText}>
                  {booking.paymentMethod === PaymentMethod.CASH
                    ? t('collectCashBanner', {
                        amount: (estimatedTotalPaise / 100).toFixed(0),
                      })
                    : t('onlinePaidBanner')}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => router.replace('/(tabs)')}
              >
                <Text style={styles.primaryBtnText}>{t('backToDashboard')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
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
    gap: 12,
    padding: 20,
    backgroundColor: '#F8FAFC',
  },
  errorText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#991B1B',
  },
  scrollContent: {
    padding: 16,
    gap: 14,
    paddingBottom: 36,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceText: {
    fontSize: 22,
    fontWeight: '900',
    color: '#15803D',
  },
  serviceTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  metaChip: {
    fontSize: 11,
    fontWeight: '800',
    backgroundColor: '#F1F5F9',
    color: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  metaDate: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E40AF',
  },
  liveGpsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DBEAFE',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 12,
    padding: 12,
  },
  liveGpsText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  addressText: {
    fontSize: 15,
    color: '#1E293B',
    lineHeight: 21,
  },
  coordsText: {
    fontSize: 12,
    color: '#64748B',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 4,
  },
  mapBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  notesText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
  },
  hintText: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
  },
  otpInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: 12,
    paddingVertical: 14,
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: 10,
    textAlign: 'center',
    marginVertical: 4,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: '#0F172A',
  },
  primaryBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#1E3A8A',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indigoBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#4338CA',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greenBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  amberBtn: {
    backgroundColor: '#D97706',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  busyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFEDD5',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 12,
    padding: 14,
  },
  pendingText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#9A3412',
    lineHeight: 18,
  },
  photoBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    padding: 14,
    alignItems: 'center',
  },
  photoPlaceholder: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  photoBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  previewImage: {
    width: '100%',
    height: 170,
    borderRadius: 10,
    resizeMode: 'cover',
  },
  retakeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  completedCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    gap: 12,
  },
  completedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  completedTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#166534',
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  billLabel: {
    fontSize: 14,
    color: '#334155',
    fontWeight: '600',
  },
  billValue: {
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '800',
  },
  paymentInstruction: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  paymentInstructionText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#15803D',
    textAlign: 'center',
  },
});
