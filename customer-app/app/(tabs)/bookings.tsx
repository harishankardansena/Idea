import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusPill } from '@/components/StatusPill';
import { ACTIVE_BOOKING_STATUSES, COLORS } from '@/constants/theme';
import { api, ApiError } from '@/lib/api';
import { BookingDto, BookingType } from '@/types/shared';
import { formatDateTimeIST, formatRupees } from '@/utils/format';

export default function BookingsScreen() {
  const router = useRouter();
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [tab, setTab] = useState<'UPCOMING' | 'PAST'>('UPCOMING');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBookings = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);
    try {
      const list = await api.getBookings();
      setBookings(list);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Could not load bookings.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadBookings(false);
    }, [loadBookings])
  );

  const filteredBookings = useMemo(() => {
    const safeList = Array.isArray(bookings) ? bookings : [];
    return safeList.filter((b) => {
      const isUpcoming = ACTIVE_BOOKING_STATUSES.has(b.bookingStatus);
      return tab === 'UPCOMING' ? isUpcoming : !isUpcoming;
    });
  }, [bookings, tab]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>My Bookings</Text>
        <Text style={styles.subtitle}>Track active & past services in Bilaspur</Text>
      </View>

      {/* Segmented Switch */}
      <View style={styles.segmentWrap}>
        <Pressable
          style={[styles.segmentBtn, tab === 'UPCOMING' && styles.segmentBtnActive]}
          onPress={() => setTab('UPCOMING')}
        >
          <Text
            style={[
              styles.segmentText,
              tab === 'UPCOMING' && styles.segmentTextActive,
            ]}
          >
            Upcoming / Active
          </Text>
        </Pressable>
        <Pressable
          style={[styles.segmentBtn, tab === 'PAST' && styles.segmentBtnActive]}
          onPress={() => setTab('PAST')}
        >
          <Text
            style={[styles.segmentText, tab === 'PAST' && styles.segmentTextActive]}
          >
            Past
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadBookings(true)}
            tintColor={COLORS.primary}
          />
        }
      >
        {errorMsg && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {loading && bookings.length === 0 ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : filteredBookings.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="calendar-outline" size={38} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>
              {tab === 'UPCOMING' ? 'No active bookings' : 'No past bookings yet'}
            </Text>
            <Text style={styles.emptySub}>
              {tab === 'UPCOMING'
                ? 'Book a verified electrician, plumber, or AC technician in seconds.'
                : 'Your completed and cancelled bookings will appear here.'}
            </Text>
            {tab === 'UPCOMING' && (
              <Pressable
                style={styles.exploreBtn}
                onPress={() => router.push('/(tabs)')}
              >
                <Text style={styles.exploreBtnText}>Explore Services</Text>
              </Pressable>
            )}
          </View>
        ) : (
          filteredBookings.map((booking) => {
            const displayAmount =
              booking.finalAmountPaise ??
              booking.quotedAmountPaise ??
              booking.service?.basePricePaise ??
              booking.service?.inspectionFeePaise;

            return (
              <Pressable
                key={booking.id}
                style={({ pressed }) => [
                  styles.card,
                  pressed && { opacity: 0.92 },
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/booking/[id]',
                    params: { id: booking.id },
                  })
                }
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.serviceName}>
                      {booking.service?.name || 'Home Service'}
                    </Text>
                    <Text style={styles.metaText}>
                      {booking.bookingType === BookingType.SCHEDULED &&
                      booking.scheduledAt
                        ? `Scheduled: ${formatDateTimeIST(booking.scheduledAt)}`
                        : `Requested: ${formatDateTimeIST(booking.createdAt)}`}
                    </Text>
                  </View>
                  <StatusPill status={booking.bookingStatus} compact />
                </View>

                <View style={styles.addressRow}>
                  <Ionicons
                    name="location-outline"
                    size={15}
                    color={COLORS.textSecondary}
                  />
                  <Text style={styles.addressText} numberOfLines={1}>
                    {booking.customerAddress}
                  </Text>
                </View>

                <View style={styles.cardBottom}>
                  <View style={styles.providerRow}>
                    <Ionicons
                      name={booking.provider ? 'person-circle' : 'time-outline'}
                      size={18}
                      color={booking.provider ? COLORS.success : COLORS.textMuted}
                    />
                    <Text style={styles.providerName}>
                      {booking.provider?.name ||
                        booking.provider?.user?.name ||
                        'Assigning verified pro...'}
                    </Text>
                  </View>

                  <View style={styles.amountRow}>
                    <Text style={styles.amountText}>
                      {displayAmount ? formatRupees(displayAmount) : 'Estimate'}
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={COLORS.textMuted}
                    />
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  segmentWrap: {
    flexDirection: 'row',
    marginHorizontal: 16,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.text,
  },
  scrollContent: {
    padding: 16,
    paddingTop: 4,
    paddingBottom: 28,
  },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  exploreBtn: {
    marginTop: 16,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  exploreBtnText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 14,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  serviceName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  addressText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
  },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  providerName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  amountText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
});
