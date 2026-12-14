import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../context/I18nContext';
import { formatRupeesFromPaise, getSecondsRemaining } from '../lib/format';
import { BookingOfferDto, BookingType, PaymentMethod } from '../types/shared';

interface OfferCardProps {
  offer: BookingOfferDto;
  isBusy: boolean;
  onAccept: (offer: BookingOfferDto) => void;
  onReject: (offer: BookingOfferDto) => void;
  onExpired?: (offerId: string) => void;
}

export function OfferCard({
  offer,
  isBusy,
  onAccept,
  onReject,
  onExpired,
}: OfferCardProps) {
  const { t } = useI18n();
  const [secondsLeft, setSecondsLeft] = useState(() => getSecondsRemaining(offer.expiresAt));

  useEffect(() => {
    const initial = getSecondsRemaining(offer.expiresAt);
    setSecondsLeft(initial);
    if (initial <= 0) {
      onExpired?.(offer.id);
      return;
    }

    const timer = setInterval(() => {
      const next = getSecondsRemaining(offer.expiresAt);
      setSecondsLeft(next);
      if (next <= 0) {
        clearInterval(timer);
        onExpired?.(offer.id);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [offer.id, offer.expiresAt, onExpired]);

  const booking = offer?.booking;
  if (!offer || !booking) {
    return null;
  }

  const amountPaise =
    booking.quotedAmountPaise ?? booking.service?.basePricePaise ?? booking.service?.inspectionFeePaise ?? 0;

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.badgeRow}>
          <View style={styles.instantBadge}>
            <Ionicons name="flash" size={12} color="#FFFFFF" />
            <Text style={styles.instantText}>
              {booking.bookingType === BookingType.INSTANT
                ? t('instantJobBadge')
                : t('scheduledJobBadge')}
            </Text>
          </View>
          <View
            style={[
              styles.paymentBadge,
              booking.paymentMethod === PaymentMethod.CASH
                ? styles.cashBadge
                : styles.onlineBadge,
            ]}
          >
            <Text style={styles.paymentText}>
              {booking.paymentMethod === PaymentMethod.CASH
                ? t('cashPaymentBadge')
                : t('onlinePaymentBadge')}
            </Text>
          </View>
        </View>

        <View style={[styles.timerPill, secondsLeft <= 10 && styles.timerUrgent]}>
          <Ionicons
            name="timer-outline"
            size={14}
            color={secondsLeft <= 10 ? '#B91C1C' : '#92400E'}
          />
          <Text style={[styles.timerText, secondsLeft <= 10 && styles.timerTextUrgent]}>
            {t('offerExpiresIn', { seconds: secondsLeft })}
          </Text>
        </View>
      </View>

      <View style={styles.mainInfo}>
        <View style={{ flex: 1 }}>
          <Text style={styles.serviceName}>
            {booking.service?.name ??
              (booking as unknown as { serviceName?: string }).serviceName ??
              booking.category?.name ??
              (booking as unknown as { categoryName?: string }).categoryName ??
              'Service Request'}
          </Text>
          {offer.distanceKm !== undefined ? (
            <Text style={styles.distance}>
              {t('distanceAway', { km: offer.distanceKm.toFixed(1) })}
            </Text>
          ) : null}
        </View>
        <Text style={styles.price}>{formatRupeesFromPaise(amountPaise)}</Text>
      </View>

      <View style={styles.addressRow}>
        <Ionicons name="location-outline" size={16} color="#475569" />
        <Text style={styles.address} numberOfLines={2}>
          {booking.customerAddress}
        </Text>
      </View>

      {booking.description ? (
        <Text style={styles.description} numberOfLines={2}>
          {booking.description}
        </Text>
      ) : null}

      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[styles.rejectBtn, isBusy && styles.disabledBtn]}
          onPress={() => onReject(offer)}
          disabled={isBusy}
          activeOpacity={0.8}
        >
          <Text style={styles.rejectText}>{t('rejectJob')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.acceptBtn, isBusy && styles.disabledBtn]}
          onPress={() => onAccept(offer)}
          disabled={isBusy || secondsLeft <= 0}
          activeOpacity={0.85}
        >
          {isBusy ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <>
              <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
              <Text style={styles.acceptText}>{t('acceptJob')}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#F59E0B',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  instantBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EA580C',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  instantText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  paymentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  cashBadge: {
    backgroundColor: '#FEF3C7',
  },
  onlineBadge: {
    backgroundColor: '#DCFCE7',
  },
  paymentText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1F2937',
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  timerUrgent: {
    backgroundColor: '#FEE2E2',
  },
  timerText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
  },
  timerTextUrgent: {
    color: '#B91C1C',
  },
  mainInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  serviceName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  distance: {
    fontSize: 13,
    color: '#2563EB',
    fontWeight: '600',
    marginTop: 2,
  },
  price: {
    fontSize: 20,
    fontWeight: '900',
    color: '#15803D',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 10,
  },
  address: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
    lineHeight: 18,
  },
  description: {
    fontSize: 13,
    color: '#475569',
    fontStyle: 'italic',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  rejectBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  acceptBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.6,
  },
});
