import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '@/constants/theme';
import { BookingStatus, BookingType } from '@/types/shared';

interface TimelineStep {
  key: BookingStatus;
  title: string;
  subtitle: string;
}

const INSTANT_STEPS: TimelineStep[] = [
  { key: BookingStatus.MATCHING, title: 'Matching Pro', subtitle: 'Locating nearby verified technicians' },
  { key: BookingStatus.ACCEPTED, title: 'Pro Assigned', subtitle: 'Technician accepted your request' },
  { key: BookingStatus.PROVIDER_EN_ROUTE, title: 'On the Way', subtitle: 'Heading to your service location' },
  { key: BookingStatus.ARRIVED, title: 'Arrived', subtitle: 'Share 4-digit Start OTP to begin' },
  { key: BookingStatus.IN_PROGRESS, title: 'In Progress', subtitle: 'Service work is underway' },
  { key: BookingStatus.COMPLETED, title: 'Completed', subtitle: 'Confirm completion & settle payment' },
];

const SCHEDULED_STEPS: TimelineStep[] = [
  { key: BookingStatus.SCHEDULED, title: 'Scheduled', subtitle: 'Slot booked in Bilaspur cluster' },
  { key: BookingStatus.ACCEPTED, title: 'Pro Assigned', subtitle: 'Verified technician confirmed' },
  { key: BookingStatus.PROVIDER_EN_ROUTE, title: 'On the Way', subtitle: 'Heading to your address' },
  { key: BookingStatus.ARRIVED, title: 'Arrived', subtitle: 'Share 4-digit Start OTP to begin' },
  { key: BookingStatus.IN_PROGRESS, title: 'In Progress', subtitle: 'Service work is underway' },
  { key: BookingStatus.COMPLETED, title: 'Completed', subtitle: 'Confirm completion & settle payment' },
];

function getStepIndex(status: BookingStatus, steps: TimelineStep[]): number {
  if (
    status === BookingStatus.REQUESTED ||
    status === BookingStatus.QUOTATION_OPEN ||
    status === BookingStatus.QUOTES_RECEIVED ||
    status === BookingStatus.QUOTE_ACCEPTED
  ) {
    return 0;
  }
  if (status === BookingStatus.REVISION_PENDING) {
    return steps.findIndex((s) => s.key === BookingStatus.IN_PROGRESS);
  }
  if (status === BookingStatus.PAYMENT_CONFIRMED || status === BookingStatus.CLOSED) {
    return steps.length - 1;
  }
  const idx = steps.findIndex((s) => s.key === status);
  return idx >= 0 ? idx : 0;
}

const TERMINAL_NEGATIVE = new Set<BookingStatus>([
  BookingStatus.CANCELLED,
  BookingStatus.EXPIRED,
  BookingStatus.NO_PROVIDER_FOUND,
  BookingStatus.REJECTED,
  BookingStatus.DISPUTED,
]);

export function BookingTimeline({
  status,
  bookingType,
}: {
  status: BookingStatus;
  bookingType: BookingType;
}) {
  const steps = bookingType === BookingType.SCHEDULED ? SCHEDULED_STEPS : INSTANT_STEPS;
  const activeIdx = getStepIndex(status, steps);
  const isNegative = TERMINAL_NEGATIVE.has(status);

  return (
    <View style={styles.container}>
      {steps.map((step, index) => {
        const isCompleted = !isNegative && (index < activeIdx || status === BookingStatus.PAYMENT_CONFIRMED || status === BookingStatus.CLOSED);
        const isCurrent = !isNegative && index === activeIdx && status !== BookingStatus.PAYMENT_CONFIRMED && status !== BookingStatus.CLOSED;
        const isLast = index === steps.length - 1;

        return (
          <View key={step.key} style={styles.row}>
            <View style={styles.indicatorCol}>
              <View
                style={[
                  styles.circle,
                  isCompleted && styles.circleCompleted,
                  isCurrent && styles.circleCurrent,
                ]}
              >
                {isCompleted ? (
                  <Ionicons name="checkmark" size={13} color={COLORS.white} />
                ) : (
                  <View
                    style={[
                      styles.innerDot,
                      isCurrent && styles.innerDotCurrent,
                    ]}
                  />
                )}
              </View>
              {!isLast && (
                <View
                  style={[
                    styles.line,
                    isCompleted && styles.lineCompleted,
                  ]}
                />
              )}
            </View>
            <View style={[styles.textCol, isLast && styles.textColLast]}>
              <Text
                style={[
                  styles.title,
                  (isCompleted || isCurrent) && styles.titleActive,
                  isCurrent && styles.titleCurrent,
                ]}
              >
                {step.title}
                {isCurrent && status === BookingStatus.REVISION_PENDING
                  ? ' (Estimate Pending)'
                  : ''}
              </Text>
              <Text style={styles.subtitle}>{step.subtitle}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  indicatorCol: {
    width: 28,
    alignItems: 'center',
  },
  circle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleCompleted: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  circleCurrent: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  innerDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.textMuted,
  },
  innerDotCurrent: {
    backgroundColor: COLORS.primary,
  },
  line: {
    width: 2,
    flex: 1,
    minHeight: 20,
    backgroundColor: COLORS.border,
    marginVertical: 2,
  },
  lineCompleted: {
    backgroundColor: COLORS.success,
  },
  textCol: {
    flex: 1,
    paddingLeft: 10,
    paddingBottom: 14,
  },
  textColLast: {
    paddingBottom: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  titleActive: {
    color: COLORS.text,
  },
  titleCurrent: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
});
