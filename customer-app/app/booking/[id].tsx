import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BookingTimeline } from '@/components/BookingTimeline';
import { StarRating } from '@/components/StarRating';
import { StatusPill } from '@/components/StatusPill';
import { BOOKING_STATUS_META, COLORS } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError } from '@/lib/api';
import {
  connectSocket,
  getSocket,
  joinBookingRoom,
  leaveBookingRoom,
  subscribeBookingEvents,
} from '@/lib/socket';
import {
  BOOKING_TRANSITIONS,
  BookingDto,
  BookingStatus,
  PaymentMethod,
  PaymentOrderDto,
  PaymentStatus,
  ProviderLocationBroadcastPayload,
  QuotationDto,
} from '@/types/shared';
import {
  calculateDistanceKm,
  estimateEtaMinutes,
  formatDateTimeIST,
  formatRupees,
} from '@/utils/format';

const OTP_VISIBLE_STATUSES = new Set<BookingStatus>([
  BookingStatus.ACCEPTED,
  BookingStatus.PROVIDER_EN_ROUTE,
  BookingStatus.ARRIVED,
]);

const REVIEWABLE_STATUSES = new Set<BookingStatus>([
  BookingStatus.COMPLETED,
  BookingStatus.PAYMENT_CONFIRMED,
  BookingStatus.CLOSED,
]);

export default function LiveBookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accessToken } = useAuth();

  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [quotations, setQuotations] = useState<QuotationDto[]>([]);
  const [liveLocation, setLiveLocation] =
    useState<ProviderLocationBroadcastPayload | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Payment modal state (supports Razorpay test/mock flow cleanly inside Expo Go)
  const [paymentOrder, setPaymentOrder] = useState<PaymentOrderDto | null>(null);
  const [showPayModal, setShowPayModal] = useState(false);

  // Review state
  const [rating, setRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const fetchBooking = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);

      try {
        const data = await api.getBookingById(id);
        setBooking(data);
        if (data.review) {
          setReviewSubmitted(true);
        }

        if (
          data.bookingStatus === BookingStatus.QUOTATION_OPEN ||
          data.bookingStatus === BookingStatus.QUOTES_RECEIVED
        ) {
          const quotes = await api.getBookingQuotations(id).catch(() => []);
          setQuotations(quotes);
        } else if (data.quotations) {
          setQuotations(data.quotations);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof ApiError ? err.message : 'Could not load booking details.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    fetchBooking(false);
  }, [fetchBooking]);

  // Real-time Socket.IO room subscription
  useEffect(() => {
    if (!id || !accessToken) return;

    const socket = getSocket() || connectSocket(accessToken);
    joinBookingRoom(id);

    const mergeBookingUpdate = (
      payload: { booking?: BookingDto } & Partial<BookingDto>
    ) => {
      const updated = payload.booking ?? payload;
      if (updated && (!updated.id || updated.id === id)) {
        setBooking((prev) => (prev ? { ...prev, ...updated } : (updated as BookingDto)));
      }
      // Refresh full details to ensure nested provider/service relations stay in sync
      fetchBooking(true);
    };

    const unsubscribe = subscribeBookingEvents(socket, {
      onConnectStateChange: (connected) => {
        setSocketConnected(connected);
        if (connected) joinBookingRoom(id);
      },
      onBookingUpdated: mergeBookingUpdate,
      onBookingAssigned: mergeBookingUpdate,
      onExtraWorkRequested: mergeBookingUpdate,
      onExtraWorkResponded: mergeBookingUpdate,
      onProviderLocation: (loc) => {
        if (loc.bookingId === id) {
          setLiveLocation(loc);
        }
      },
    });

    return () => {
      unsubscribe();
      leaveBookingRoom(id);
    };
  }, [accessToken, fetchBooking, id]);

  const liveDistanceEta = useMemo(() => {
    if (!booking || !liveLocation) return null;
    const km = calculateDistanceKm(
      liveLocation.latitude,
      liveLocation.longitude,
      booking.latitude,
      booking.longitude
    );
    return {
      distanceKm: km.toFixed(1),
      etaMinutes: estimateEtaMinutes(km),
    };
  }, [booking, liveLocation]);

  const canCancel = useMemo(() => {
    if (!booking) return false;
    return BOOKING_TRANSITIONS[booking.bookingStatus]?.includes(
      BookingStatus.CANCELLED
    );
  }, [booking]);

  const isAfterProviderAcceptance = useMemo(() => {
    if (!booking) return false;
    return (
      booking.providerId !== null &&
      [
        BookingStatus.ACCEPTED,
        BookingStatus.PROVIDER_EN_ROUTE,
        BookingStatus.ARRIVED,
        BookingStatus.REVISION_PENDING,
      ].includes(booking.bookingStatus)
    );
  }, [booking]);

  const payableAmountPaise = useMemo(() => {
    if (!booking) return 0;
    return (
      booking.finalAmountPaise ??
      ((booking.quotedAmountPaise || 0) + (booking.extraWorkAmountPaise || 0) ||
        booking.service?.basePricePaise ||
        booking.service?.inspectionFeePaise ||
        0)
    );
  }, [booking]);

  const handleExtraWorkResponse = async (approve: boolean) => {
    if (!booking) return;
    setActionLoading(approve ? 'APPROVE_EXTRA' : 'REJECT_EXTRA');
    try {
      const updated = await api.respondExtraWork(booking.id, approve);
      setBooking((prev) => (prev ? { ...prev, ...updated } : updated));
      Alert.alert(
        approve ? 'Estimate Approved' : 'Estimate Rejected',
        approve
          ? 'The technician has been notified to proceed with the work.'
          : 'The extra work request was declined.'
      );
    } catch (err) {
      Alert.alert(
        'Action Failed',
        err instanceof ApiError ? err.message : 'Unable to respond to estimate.'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelBooking = () => {
    if (!booking) return;
    const feeMessage = isAfterProviderAcceptance
      ? 'A late cancellation fee of ₹50 may apply since a provider is already assigned.'
      : 'Cancellation is completely free before a provider accepts.';

    Alert.alert('Cancel Booking?', feeMessage, [
      { text: 'Keep Booking', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          setActionLoading('CANCEL');
          try {
            const updated = await api.cancelBooking(
              booking.id,
              'Cancelled by customer in app'
            );
            setBooking((prev) => (prev ? { ...prev, ...updated } : updated));
          } catch (err) {
            Alert.alert(
              'Cancel Failed',
              err instanceof ApiError ? err.message : 'Could not cancel booking.'
            );
          } finally {
            setActionLoading(null);
          }
        },
      },
    ]);
  };

  const handleConfirmCompletion = async () => {
    if (!booking) return;
    setActionLoading('CONFIRM_COMPLETION');
    try {
      const updated = await api.confirmCompletion(booking.id);
      setBooking((prev) => (prev ? { ...prev, ...updated } : updated));
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof ApiError ? err.message : 'Could not confirm completion.'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleInitiateOnlinePayment = async () => {
    if (!booking) return;
    setActionLoading('CREATE_ORDER');
    try {
      const order = await api.createPaymentOrder(booking.id);
      setPaymentOrder(order);
      setShowPayModal(true);
    } catch (err) {
      Alert.alert(
        'Payment Error',
        err instanceof ApiError ? err.message : 'Unable to initiate Razorpay order.'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleCompleteTestPayment = async () => {
    if (!booking || !paymentOrder) return;
    setActionLoading('VERIFY_PAYMENT');
    try {
      const result = await api.verifyPayment({
        bookingId: booking.id,
        razorpayOrderId: paymentOrder.orderId,
        razorpayPaymentId: `pay_test_${Date.now()}`,
        razorpaySignature: `mock_sig_${Date.now()}`,
      });
      setShowPayModal(false);
      if (result.booking) {
        setBooking((prev) => (prev ? { ...prev, ...result.booking } : result.booking!));
      } else {
        await fetchBooking(true);
      }
      Alert.alert('Payment Successful', 'Your online payment is confirmed.');
    } catch (err) {
      Alert.alert(
        'Verification Failed',
        err instanceof ApiError ? err.message : 'Could not verify Razorpay payment.'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleAcceptQuotation = async (quotationId: string) => {
    setActionLoading(`QUOTE_${quotationId}`);
    try {
      const updated = await api.acceptQuotation(quotationId);
      setBooking((prev) => (prev ? { ...prev, ...updated } : updated));
      await fetchBooking(true);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof ApiError ? err.message : 'Could not accept quotation.'
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleSubmitReview = async () => {
    if (!booking) return;
    setActionLoading('REVIEW');
    try {
      const review = await api.submitReview(
        booking.id,
        rating,
        reviewComment.trim() || undefined
      );
      setReviewSubmitted(true);
      setBooking((prev) => (prev ? { ...prev, review } : prev));
      Alert.alert('Thank You!', 'Your rating helps maintain trusted pros in Bilaspur.');
    } catch (err) {
      Alert.alert(
        'Review Failed',
        err instanceof ApiError ? err.message : 'Could not submit review.'
      );
    } finally {
      setActionLoading(null);
    }
  };

  if (loading && !booking) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading live booking status...</Text>
      </View>
    );
  }

  if (!booking) {
    return (
      <View style={styles.centerBox}>
        <Ionicons name="alert-circle-outline" size={40} color={COLORS.danger} />
        <Text style={styles.errorHeading}>{errorMsg || 'Booking not found'}</Text>
        <Pressable style={styles.retryBtn} onPress={() => fetchBooking(false)}>
          <Text style={styles.retryBtnText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const statusMeta = BOOKING_STATUS_META[booking.bookingStatus];
  const showStartOtp =
    Boolean(booking.startOtp) && OTP_VISIBLE_STATUSES.has(booking.bookingStatus);
  const providerDisplayName =
    booking.provider?.name || booking.provider?.user?.name || 'Verified Professional';
  const providerPhone = booking.provider?.phone || booking.provider?.user?.phone;
  const allowCall =
    Boolean(providerPhone) &&
    ![
      BookingStatus.COMPLETED,
      BookingStatus.PAYMENT_CONFIRMED,
      BookingStatus.CLOSED,
      BookingStatus.CANCELLED,
    ].includes(booking.bookingStatus);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchBooking(true)}
          tintColor={COLORS.primary}
        />
      }
    >
      {/* Top Status & Socket Indicator */}
      <View style={styles.card}>
        <View style={styles.topMetaRow}>
          <StatusPill status={booking.bookingStatus} />
          <View style={styles.socketBadge}>
            <View
              style={[
                styles.socketDot,
                {
                  backgroundColor: socketConnected
                    ? COLORS.success
                    : COLORS.warning,
                },
              ]}
            />
            <Text style={styles.socketText}>
              {socketConnected ? 'Live' : 'Syncing'}
            </Text>
          </View>
        </View>

        <Text style={styles.serviceTitle}>
          {booking.service?.name || 'Service Booking'}
        </Text>
        <Text style={styles.statusDesc}>{statusMeta?.description}</Text>

        <View style={styles.bookingIdRow}>
          <Text style={styles.bookingMetaText}>
            ID: #{booking.id.slice(0, 8).toUpperCase()}
          </Text>
          <Text style={styles.bookingMetaText}>
            {booking.scheduledAt
              ? `Slot: ${formatDateTimeIST(booking.scheduledAt)}`
              : `Created: ${formatDateTimeIST(booking.createdAt)}`}
          </Text>
        </View>
      </View>

      {/* 1-Tap Extra Work Estimate Approval Banner (REVISION_PENDING) */}
      {booking.bookingStatus === BookingStatus.REVISION_PENDING && (
        <View style={styles.revisionBanner}>
          <View style={styles.revisionHeader}>
            <Ionicons name="warning" size={22} color="#B45309" />
            <Text style={styles.revisionTitle}>
              Extra Work Estimate Approval Needed
            </Text>
          </View>

          <Text style={styles.revisionDesc}>
            {booking.extraWorkDescription ||
              'The technician requested approval for additional parts/labour discovered during inspection.'}
          </Text>

          <View style={styles.revisionPriceBox}>
            <View style={styles.revisionPriceRow}>
              <Text style={styles.revisionLabel}>Additional Work Cost</Text>
              <Text style={styles.revisionAmount}>
                +{formatRupees(booking.extraWorkAmountPaise || 0)}
              </Text>
            </View>
            <View style={styles.revisionPriceRow}>
              <Text style={styles.revisionTotalLabel}>Updated Total</Text>
              <Text style={styles.revisionTotalAmount}>
                {formatRupees(
                  (booking.quotedAmountPaise ||
                    booking.service?.basePricePaise ||
                    booking.service?.inspectionFeePaise ||
                    0) + (booking.extraWorkAmountPaise || 0)
                )}
              </Text>
            </View>
          </View>

          <View style={styles.revisionBtnRow}>
            <Pressable
              style={[styles.rejectBtn, actionLoading !== null && { opacity: 0.7 }]}
              onPress={() => handleExtraWorkResponse(false)}
              disabled={actionLoading !== null}
            >
              {actionLoading === 'REJECT_EXTRA' ? (
                <ActivityIndicator color={COLORS.danger} />
              ) : (
                <Text style={styles.rejectBtnText}>Reject</Text>
              )}
            </Pressable>

            <Pressable
              style={[styles.approveBtn, actionLoading !== null && { opacity: 0.7 }]}
              onPress={() => handleExtraWorkResponse(true)}
              disabled={actionLoading !== null}
            >
              {actionLoading === 'APPROVE_EXTRA' ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={18} color={COLORS.white} />
                  <Text style={styles.approveBtnText}>1-Tap Approve</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      )}

      {/* Prominent 4-Digit Start OTP Badge */}
      {showStartOtp && booking.startOtp && (
        <View style={styles.otpCard}>
          <View style={styles.otpLeft}>
            <View style={styles.otpTitleRow}>
              <Ionicons name="key" size={18} color={COLORS.primaryDark} />
              <Text style={styles.otpTitle}>4-Digit Start OTP</Text>
            </View>
            <Text style={styles.otpSub}>
              Share this PIN with your technician only after they arrive to start the job.
            </Text>
          </View>

          <View style={styles.otpDigitsRow}>
            {booking.startOtp.split('').map((digit, index) => (
              <View key={index} style={styles.otpDigitBox}>
                <Text style={styles.otpDigitText}>{digit}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Assigned Provider & Live ETA */}
      {booking.provider && (
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Assigned Technician</Text>
          <View style={styles.providerRow}>
            <View style={styles.providerAvatar}>
              <Text style={styles.providerAvatarText}>
                {providerDisplayName.slice(0, 1).toUpperCase()}
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <View style={styles.providerNameRow}>
                <Text style={styles.providerName}>{providerDisplayName}</Text>
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color={COLORS.success}
                />
              </View>
              <Text style={styles.providerStats}>
                ★ {booking.provider.rating.toFixed(1)} •{' '}
                {booking.provider.completedJobs} jobs completed
              </Text>
            </View>

            {allowCall && providerPhone && (
              <Pressable
                style={styles.callBtn}
                onPress={() => Linking.openURL(`tel:${providerPhone}`)}
              >
                <Ionicons name="call" size={18} color={COLORS.white} />
              </Pressable>
            )}
          </View>

          {booking.bookingStatus === BookingStatus.PROVIDER_EN_ROUTE && (
            <View style={styles.etaBox}>
              <Ionicons name="navigate" size={16} color={COLORS.primary} />
              <Text style={styles.etaText}>
                {liveDistanceEta
                  ? `Technician is ${liveDistanceEta.distanceKm} km away (~${liveDistanceEta.etaMinutes} mins ETA)`
                  : 'Technician is en route to your address'}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Quotations Comparison (for Quotation Flow) */}
      {quotations.length > 0 &&
        (booking.bookingStatus === BookingStatus.QUOTATION_OPEN ||
          booking.bookingStatus === BookingStatus.QUOTES_RECEIVED) && (
          <View style={styles.card}>
            <Text style={styles.cardHeading}>Received Quotations</Text>
            {quotations.map((q) => (
              <View key={q.id} style={styles.quoteItem}>
                <View style={styles.quoteTop}>
                  <Text style={styles.quoteTotal}>
                    {formatRupees(q.totalPaise)}
                  </Text>
                  <Text style={styles.quoteBreakdown}>
                    Labour {formatRupees(q.labourPaise)} + Material{' '}
                    {formatRupees(q.materialPaise)}
                  </Text>
                </View>
                {!!q.exclusions && (
                  <Text style={styles.quoteExclusions}>
                    Exclusions: {q.exclusions}
                  </Text>
                )}
                <Pressable
                  style={styles.acceptQuoteBtn}
                  onPress={() => handleAcceptQuotation(q.id)}
                  disabled={actionLoading !== null}
                >
                  {actionLoading === `QUOTE_${q.id}` ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={styles.acceptQuoteText}>Accept Quotation</Text>
                  )}
                </Pressable>
              </View>
            ))}
          </View>
        )}

      {/* Real-Time Status Timeline */}
      <View style={styles.card}>
        <Text style={styles.cardHeading}>Live Status Timeline</Text>
        <BookingTimeline
          status={booking.bookingStatus}
          bookingType={booking.bookingType}
        />
      </View>

      {/* Address & Payment Breakdown */}
      <View style={styles.card}>
        <Text style={styles.cardHeading}>Service & Billing Summary</Text>
        <View style={styles.summaryRow}>
          <Ionicons name="location-outline" size={17} color={COLORS.textSecondary} />
          <Text style={styles.summaryText}>{booking.customerAddress}</Text>
        </View>
        {!!booking.description && (
          <View style={styles.summaryRow}>
            <Ionicons name="document-text-outline" size={17} color={COLORS.textSecondary} />
            <Text style={styles.summaryText}>{booking.description}</Text>
          </View>
        )}

        <View style={styles.divider} />

        <View style={styles.billRow}>
          <Text style={styles.billLabel}>Payment Method</Text>
          <Text style={styles.billValue}>
            {booking.paymentMethod === PaymentMethod.ONLINE
              ? 'Online (Razorpay)'
              : 'Cash on Completion'}
          </Text>
        </View>
        <View style={styles.billRow}>
          <Text style={styles.billLabel}>Payment Status</Text>
          <Text
            style={[
              styles.billValue,
              {
                color:
                  booking.paymentStatus === PaymentStatus.PAID
                    ? COLORS.success
                    : COLORS.warning,
              },
            ]}
          >
            {booking.paymentStatus}
          </Text>
        </View>
        <View style={styles.billRow}>
          <Text style={styles.billTotalLabel}>Total Amount</Text>
          <Text style={styles.billTotalValue}>
            {formatRupees(payableAmountPaise)}
          </Text>
        </View>
      </View>

      {/* Completion & Payment Actions */}
      {booking.bookingStatus === BookingStatus.COMPLETED && (
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Confirm Work & Payment</Text>
          <Text style={styles.confirmSub}>
            Verify the service was completed satisfactorily before closing.
          </Text>

          {booking.paymentMethod === PaymentMethod.ONLINE &&
          booking.paymentStatus !== PaymentStatus.PAID ? (
            <Pressable
              style={[styles.primaryActionBtn, actionLoading !== null && { opacity: 0.7 }]}
              onPress={handleInitiateOnlinePayment}
              disabled={actionLoading !== null}
            >
              {actionLoading === 'CREATE_ORDER' ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="card" size={18} color={COLORS.white} />
                  <Text style={styles.primaryActionText}>
                    Pay {formatRupees(payableAmountPaise)} via Razorpay
                  </Text>
                </>
              )}
            </Pressable>
          ) : (
            <Pressable
              style={[styles.successActionBtn, actionLoading !== null && { opacity: 0.7 }]}
              onPress={handleConfirmCompletion}
              disabled={actionLoading !== null}
            >
              {actionLoading === 'CONFIRM_COMPLETION' ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Ionicons name="checkmark-done" size={19} color={COLORS.white} />
                  <Text style={styles.primaryActionText}>
                    Confirm Completion ({formatRupees(payableAmountPaise)} Cash)
                  </Text>
                </>
              )}
            </Pressable>
          )}
        </View>
      )}

      {/* Star Rating & Review */}
      {REVIEWABLE_STATUSES.has(booking.bookingStatus) && booking.providerId && (
        <View style={styles.card}>
          <Text style={styles.cardHeading}>
            {reviewSubmitted || booking.review
              ? 'Your Review'
              : 'Rate Your Experience'}
          </Text>

          {reviewSubmitted || booking.review ? (
            <View style={{ marginTop: 8 }}>
              <StarRating
                value={booking.review?.rating ?? rating}
                readonly
                size={24}
              />
              {!!(booking.review?.comment || reviewComment) && (
                <Text style={styles.submittedComment}>
                  "{booking.review?.comment || reviewComment}"
                </Text>
              )}
            </View>
          ) : (
            <View style={{ marginTop: 10 }}>
              <StarRating value={rating} onChange={setRating} size={32} />
              <TextInput
                style={styles.reviewInput}
                placeholder="Share feedback on punctuality, quality, and pricing..."
                placeholderTextColor={COLORS.textMuted}
                multiline
                value={reviewComment}
                onChangeText={setReviewComment}
              />
              <Pressable
                style={[styles.primaryActionBtn, actionLoading !== null && { opacity: 0.7 }]}
                onPress={handleSubmitReview}
                disabled={actionLoading !== null}
              >
                {actionLoading === 'REVIEW' ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.primaryActionText}>Submit Rating & Review</Text>
                )}
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* Cancel Booking */}
      {canCancel && (
        <Pressable
          style={[styles.cancelBtn, actionLoading !== null && { opacity: 0.7 }]}
          onPress={handleCancelBooking}
          disabled={actionLoading !== null}
        >
          {actionLoading === 'CANCEL' ? (
            <ActivityIndicator color={COLORS.danger} />
          ) : (
            <>
              <Ionicons name="close-circle-outline" size={19} color={COLORS.danger} />
              <Text style={styles.cancelBtnText}>Cancel Booking</Text>
            </>
          )}
        </Pressable>
      )}

      {/* Razorpay Checkout Sheet Modal */}
      <Modal
        visible={showPayModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPayModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Razorpay Checkout</Text>
              <Pressable onPress={() => setShowPayModal(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </Pressable>
            </View>

            <Text style={styles.modalSub}>
              Order ID: {paymentOrder?.orderId}
            </Text>
            <Text style={styles.modalAmount}>
              {formatRupees(paymentOrder?.amountPaise ?? payableAmountPaise)}
            </Text>
            <Text style={styles.modalNote}>
              {paymentOrder?.mock
                ? 'Mock Dev Mode (RAZORPAY_KEY_SECRET not set). Tap below to simulate instant verification.'
                : 'Supports Test UPI, Debit/Credit Cards, and Netbanking via Razorpay Test Checkout.'}
            </Text>

            {!paymentOrder?.mock && paymentOrder?.checkoutUrl ? (
              <View style={{ gap: 10 }}>
                <Pressable
                  style={styles.primaryActionBtn}
                  onPress={() => {
                    if (paymentOrder.checkoutUrl) {
                      void Linking.openURL(paymentOrder.checkoutUrl);
                    }
                  }}
                >
                  <Text style={styles.primaryActionText}>
                    Open Razorpay Checkout
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.secondaryActionBtn, { marginBottom: 0 }]}
                  onPress={async () => {
                    await fetchBooking(true);
                    setShowPayModal(false);
                  }}
                >
                  <Text style={styles.secondaryActionText}>
                    I Completed Payment — Refresh Status
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                style={styles.primaryActionBtn}
                onPress={handleCompleteTestPayment}
                disabled={actionLoading === 'VERIFY_PAYMENT'}
              >
                {actionLoading === 'VERIFY_PAYMENT' ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.primaryActionText}>
                    Complete & Verify Mock Payment
                  </Text>
                )}
              </Pressable>
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: COLORS.background,
  },
  loadingText: {
    marginTop: 10,
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  errorHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 10,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryBtnText: {
    color: COLORS.white,
    fontWeight: '800',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  topMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  socketBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  socketDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  socketText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  serviceTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
  },
  statusDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    lineHeight: 19,
  },
  bookingIdRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
  },
  bookingMetaText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  revisionBanner: {
    backgroundColor: COLORS.warningSoft,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    marginBottom: 14,
  },
  revisionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  revisionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#92400E',
    flex: 1,
  },
  revisionDesc: {
    fontSize: 13,
    color: '#78350F',
    marginTop: 8,
    lineHeight: 19,
  },
  revisionPriceBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    gap: 6,
  },
  revisionPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  revisionLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  revisionAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.warning,
  },
  revisionTotalLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  revisionTotalAmount: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.text,
  },
  revisionBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  rejectBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.danger,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.danger,
  },
  approveBtn: {
    flex: 1.6,
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  approveBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.white,
  },
  otpCard: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    marginBottom: 14,
  },
  otpLeft: {
    marginBottom: 12,
  },
  otpTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  otpTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  otpSub: {
    fontSize: 12,
    color: '#7C2D12',
    marginTop: 4,
    lineHeight: 17,
  },
  otpDigitsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  otpDigitBox: {
    width: 52,
    height: 54,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpDigitText: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.text,
  },
  cardHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 10,
  },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  providerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerAvatarText: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.white,
  },
  providerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  providerName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  providerStats: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  callBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  etaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    padding: 10,
    borderRadius: 10,
    marginTop: 12,
  },
  etaText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  quoteItem: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  quoteTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quoteTotal: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.text,
  },
  quoteBreakdown: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  quoteExclusions: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 6,
  },
  acceptQuoteBtn: {
    marginTop: 10,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptQuoteText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 13,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  summaryText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.surfaceMuted,
    marginVertical: 10,
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  billLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  billValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  billTotalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 4,
  },
  billTotalValue: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.text,
    marginTop: 4,
  },
  confirmSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  primaryActionBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  successActionBtn: {
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryActionText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.white,
  },
  secondaryActionBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  reviewInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: COLORS.background,
    marginTop: 12,
    marginBottom: 12,
  },
  submittedComment: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    marginTop: 8,
  },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginTop: 4,
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.danger,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 32,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalSub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  modalAmount: {
    fontSize: 28,
    fontWeight: '900',
    color: COLORS.text,
    marginVertical: 8,
  },
  modalNote: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
    marginBottom: 18,
  },
});
