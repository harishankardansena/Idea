import { Ionicons } from '@expo/vector-icons';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BILASPUR_DEFAULT, COLORS } from '@/constants/theme';
import { api, ApiError } from '@/lib/api';
import {
  AddressDto,
  BookingType,
  PaymentMethod,
  PricingType,
  ServiceDto,
  ServiceZoneDto,
} from '@/types/shared';
import { formatDuration, formatRupees } from '@/utils/format';

interface DateChip {
  isoDate: string;
  label: string;
  sub: string;
}

const TIME_SLOTS = [
  { label: '09:00 AM', hour: 9, minute: 0 },
  { label: '11:00 AM', hour: 11, minute: 0 },
  { label: '01:00 PM', hour: 13, minute: 0 },
  { label: '03:00 PM', hour: 15, minute: 0 },
  { label: '05:00 PM', hour: 17, minute: 0 },
  { label: '07:00 PM', hour: 19, minute: 0 },
];

function buildNext7Days(): DateChip[] {
  const result: DateChip[] = [];
  const now = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const isoDate = `${yyyy}-${mm}-${dd}`;
    const label =
      i === 0
        ? 'Today'
        : i === 1
        ? 'Tomorrow'
        : d.toLocaleDateString('en-IN', { weekday: 'short' });
    const sub = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    result.push({ isoDate, label, sub });
  }
  return result;
}

export default function ServiceBookingScreen() {
  const { id, cityId: cityIdParam } = useLocalSearchParams<{
    id: string;
    cityId?: string;
  }>();
  const router = useRouter();

  const [service, setService] = useState<ServiceDto | null>(null);
  const [zones, setZones] = useState<ServiceZoneDto[]>([]);
  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form states
  const [bookingType, setBookingType] = useState<BookingType>(BookingType.INSTANT);
  const dateChips = useMemo(() => buildNext7Days(), []);
  const [selectedDate, setSelectedDate] = useState<string>(dateChips[0].isoDate);
  const [selectedSlotHour, setSelectedSlotHour] = useState<number>(11);

  const [addressMode, setAddressMode] = useState<'SAVED' | 'CURRENT'>('CURRENT');
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [customAddress, setCustomAddress] = useState<string>('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>({
    latitude: BILASPUR_DEFAULT.latitude,
    longitude: BILASPUR_DEFAULT.longitude,
  });
  const [detectingGps, setDetectingGps] = useState(false);

  const [description, setDescription] = useState('');
  const [attachedPhotos, setAttachedPhotos] = useState<string[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(PaymentMethod.CASH);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [servicesList, zonesList, savedAddrs] = await Promise.all([
        api.getServices(),
        api.getActiveZones().catch(() => [] as ServiceZoneDto[]),
        api.getAddresses().catch(() => [] as AddressDto[]),
      ]);

      const found = servicesList.find((s) => s.id === id) || null;
      setService(found);
      setZones(zonesList);
      setAddresses(savedAddrs);

      if (savedAddrs.length > 0) {
        const def = savedAddrs.find((a) => a.isDefault) || savedAddrs[0];
        setSelectedAddressId(def.id);
        setAddressMode('SAVED');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Unable to load service details.'
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUseCurrentLocation = async () => {
    setDetectingGps(true);
    setAddressMode('CURRENT');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission',
          'Please allow location access or type your Bilaspur address manually.'
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoords({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });

      const places = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      if (places.length > 0) {
        const p = places[0];
        const formatted = [p.name, p.street, p.district || p.subregion, p.city, p.region]
          .filter(Boolean)
          .join(', ');
        if (formatted) {
          setCustomAddress(formatted);
        }
      }
    } catch {
      Alert.alert('GPS Unavailable', 'Please enter your address manually.');
    } finally {
      setDetectingGps(false);
    }
  };

  const handlePickPhoto = async () => {
    if (attachedPhotos.length >= 3) {
      Alert.alert('Limit reached', 'You can attach up to 3 photos.');
      return;
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow photo library access to attach issue photos.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsEditing: false,
    });

    if (result.canceled || !result.assets.length) return;

    try {
      const compressed = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 1024 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
      );
      setAttachedPhotos((prev) => [...prev, compressed.uri]);
    } catch {
      setAttachedPhotos((prev) => [...prev, result.assets[0].uri]);
    }
  };

  const activeCityId = useMemo(() => {
    if (cityIdParam && zones.some((z) => z.id === cityIdParam)) {
      return cityIdParam;
    }
    const bilaspur =
      zones.find((z) => z.city.toLowerCase() === 'bilaspur' && z.isActive) ||
      zones[0];
    return bilaspur?.id || '';
  }, [cityIdParam, zones]);

  const scheduledIsoString = useMemo(() => {
    if (bookingType !== BookingType.SCHEDULED) return null;
    const [year, month, day] = selectedDate.split('-').map(Number);
    // Construct IST time (+05:30) cleanly and convert to UTC ISO
    const utcDate = new Date(
      Date.UTC(year, month - 1, day, selectedSlotHour - 5, -30, 0)
    );
    return utcDate.toISOString();
  }, [bookingType, selectedDate, selectedSlotHour]);

  const handleSubmitBooking = async () => {
    if (!service) return;
    setErrorMsg(null);

    let finalAddressText = customAddress.trim();
    let finalLat = coords.latitude;
    let finalLng = coords.longitude;

    if (addressMode === 'SAVED' && selectedAddressId) {
      const saved = addresses.find((a) => a.id === selectedAddressId);
      if (saved) {
        finalAddressText = saved.landmark
          ? `${saved.fullText} (Landmark: ${saved.landmark})`
          : saved.fullText;
        finalLat = saved.latitude;
        finalLng = saved.longitude;
      }
    }

    if (finalAddressText.length < 5) {
      setErrorMsg('Please select a saved address or enter your full service address.');
      return;
    }

    if (!activeCityId) {
      setErrorMsg('No active service zone found. Please try again shortly.');
      return;
    }

    if (bookingType === BookingType.SCHEDULED && scheduledIsoString) {
      if (new Date(scheduledIsoString).getTime() <= Date.now() + 15 * 60 * 1000) {
        setErrorMsg('Please choose a scheduled time slot at least 15 minutes from now.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const booking = await api.createBooking({
        cityId: activeCityId,
        categoryId: service.categoryId,
        serviceId: service.id,
        bookingType,
        ...(scheduledIsoString ? { scheduledAt: scheduledIsoString } : {}),
        customerAddress: finalAddressText,
        latitude: finalLat,
        longitude: finalLng,
        description: description.trim() || undefined,
        photoKeys: attachedPhotos.length > 0 ? attachedPhotos : undefined,
        paymentMethod,
      });

      router.replace({
        pathname: '/booking/[id]',
        params: { id: booking.id },
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not create booking. Please check your details and try again.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!service) {
    return (
      <View style={styles.centerBox}>
        <Ionicons name="alert-circle-outline" size={40} color={COLORS.danger} />
        <Text style={styles.notFoundTitle}>Service not found</Text>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const isFixed = service.pricingType === PricingType.FIXED;
  const payablePreviewPaise = isFixed
    ? service.basePricePaise
    : service.inspectionFeePaise;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      {/* Service Header & Pricing Model Card */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Text style={styles.serviceName}>{service.name}</Text>
          <View
            style={[
              styles.pricingTag,
              { backgroundColor: isFixed ? COLORS.successSoft : COLORS.accentSoft },
            ]}
          >
            <Text
              style={[
                styles.pricingTagText,
                { color: isFixed ? COLORS.success : '#0369A1' },
              ]}
            >
              {isFixed ? 'FIXED PRICE' : 'PAID INSPECTION'}
            </Text>
          </View>
        </View>

        {!!service.description && (
          <Text style={styles.serviceDesc}>{service.description}</Text>
        )}

        <View style={styles.priceBox}>
          <View>
            <Text style={styles.priceLabel}>
              {isFixed ? 'Standard Service Charge' : 'Inspection / Visit Fee'}
            </Text>
            <Text style={styles.priceAmount}>{formatRupees(payablePreviewPaise)}</Text>
          </View>
          <View style={styles.durationPill}>
            <Ionicons name="time-outline" size={15} color={COLORS.textSecondary} />
            <Text style={styles.durationText}>
              ~{formatDuration(service.estimatedMinutes)}
            </Text>
          </View>
        </View>

        <View style={styles.infoNote}>
          <Ionicons
            name="information-circle-outline"
            size={17}
            color={isFixed ? COLORS.success : '#0369A1'}
          />
          <Text style={styles.infoNoteText}>
            {isFixed
              ? 'Transparent fixed pricing. Any extra parts or scope changes require your 1-tap in-app approval.'
              : 'Technician inspects on-site and shares a 1-tap final work estimate in the app before starting repair.'}
          </Text>
        </View>
      </View>

      {/* Instant vs Scheduled */}
      <Text style={styles.sectionTitle}>When do you need the service?</Text>
      <View style={styles.modeRow}>
        <Pressable
          style={[
            styles.modeCard,
            bookingType === BookingType.INSTANT && styles.modeCardActive,
          ]}
          onPress={() => setBookingType(BookingType.INSTANT)}
        >
          <Ionicons
            name="flash"
            size={20}
            color={
              bookingType === BookingType.INSTANT ? COLORS.primary : COLORS.textMuted
            }
          />
          <Text
            style={[
              styles.modeTitle,
              bookingType === BookingType.INSTANT && styles.modeTitleActive,
            ]}
          >
            Instant Now
          </Text>
          <Text style={styles.modeSub}>Rapid matching (~20-30m)</Text>
        </Pressable>

        <Pressable
          style={[
            styles.modeCard,
            bookingType === BookingType.SCHEDULED && styles.modeCardActive,
          ]}
          onPress={() => setBookingType(BookingType.SCHEDULED)}
        >
          <Ionicons
            name="calendar"
            size={20}
            color={
              bookingType === BookingType.SCHEDULED ? COLORS.primary : COLORS.textMuted
            }
          />
          <Text
            style={[
              styles.modeTitle,
              bookingType === BookingType.SCHEDULED && styles.modeTitleActive,
            ]}
          >
            Schedule Later
          </Text>
          <Text style={styles.modeSub}>Pick date & time slot</Text>
        </Pressable>
      </View>

      {bookingType === BookingType.SCHEDULED && (
        <View style={styles.card}>
          <Text style={styles.subLabel}>Select Date</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dateRow}
          >
            {dateChips.map((d) => {
              const active = selectedDate === d.isoDate;
              return (
                <Pressable
                  key={d.isoDate}
                  style={[styles.dateChip, active && styles.dateChipActive]}
                  onPress={() => setSelectedDate(d.isoDate)}
                >
                  <Text style={[styles.dateLabel, active && styles.dateTextActive]}>
                    {d.label}
                  </Text>
                  <Text style={[styles.dateSub, active && styles.dateTextActive]}>
                    {d.sub}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={[styles.subLabel, { marginTop: 14 }]}>Select Time Slot (IST)</Text>
          <View style={styles.slotsGrid}>
            {TIME_SLOTS.map((slot) => {
              const active = selectedSlotHour === slot.hour;
              return (
                <Pressable
                  key={slot.label}
                  style={[styles.slotChip, active && styles.slotChipActive]}
                  onPress={() => setSelectedSlotHour(slot.hour)}
                >
                  <Text style={[styles.slotText, active && styles.slotTextActive]}>
                    {slot.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* Service Address */}
      <Text style={styles.sectionTitle}>Service Address</Text>
      <View style={styles.card}>
        <View style={styles.addrToggleRow}>
          {addresses.length > 0 && (
            <Pressable
              style={[
                styles.addrModeBtn,
                addressMode === 'SAVED' && styles.addrModeBtnActive,
              ]}
              onPress={() => setAddressMode('SAVED')}
            >
              <Text
                style={[
                  styles.addrModeText,
                  addressMode === 'SAVED' && styles.addrModeTextActive,
                ]}
              >
                Saved Addresses
              </Text>
            </Pressable>
          )}
          <Pressable
            style={[
              styles.addrModeBtn,
              addressMode === 'CURRENT' && styles.addrModeBtnActive,
            ]}
            onPress={() => setAddressMode('CURRENT')}
          >
            <Text
              style={[
                styles.addrModeText,
                addressMode === 'CURRENT' && styles.addrModeTextActive,
              ]}
            >
              Current / Custom
            </Text>
          </Pressable>
        </View>

        {addressMode === 'SAVED' && addresses.length > 0 ? (
          addresses.map((addr) => {
            const active = selectedAddressId === addr.id;
            return (
              <Pressable
                key={addr.id}
                style={[styles.savedAddrRow, active && styles.savedAddrRowActive]}
                onPress={() => setSelectedAddressId(addr.id)}
              >
                <Ionicons
                  name={active ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={active ? COLORS.primary : COLORS.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.savedAddrLabel}>{addr.label}</Text>
                  <Text style={styles.savedAddrText}>{addr.fullText}</Text>
                </View>
              </Pressable>
            );
          })
        ) : (
          <View>
            <Pressable
              style={styles.gpsFillBtn}
              onPress={handleUseCurrentLocation}
              disabled={detectingGps}
            >
              {detectingGps ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <>
                  <Ionicons name="locate" size={16} color={COLORS.primary} />
                  <Text style={styles.gpsFillText}>Detect My Current GPS Location</Text>
                </>
              )}
            </Pressable>

            <TextInput
              style={styles.textArea}
              placeholder="House / Flat No, Colony, Street, Bilaspur..."
              placeholderTextColor={COLORS.textMuted}
              multiline
              value={customAddress}
              onChangeText={setCustomAddress}
            />
          </View>
        )}
      </View>

      {/* Problem Description & Photos */}
      <Text style={styles.sectionTitle}>Issue Details (Optional)</Text>
      <View style={styles.card}>
        <TextInput
          style={styles.textArea}
          placeholder="Describe the issue (e.g. ceiling fan capacitor issue / AC cooling low)..."
          placeholderTextColor={COLORS.textMuted}
          multiline
          value={description}
          onChangeText={setDescription}
        />

        <View style={styles.photoRow}>
          {attachedPhotos.map((uri, idx) => (
            <View key={uri + idx} style={styles.photoThumbWrap}>
              <Image source={{ uri }} style={styles.photoThumb} />
              <Pressable
                style={styles.removePhotoBtn}
                onPress={() =>
                  setAttachedPhotos((prev) => prev.filter((_, i) => i !== idx))
                }
              >
                <Ionicons name="close" size={12} color={COLORS.white} />
              </Pressable>
            </View>
          ))}
          {attachedPhotos.length < 3 && (
            <Pressable style={styles.addPhotoBtn} onPress={handlePickPhoto}>
              <Ionicons name="camera-outline" size={20} color={COLORS.primary} />
              <Text style={styles.addPhotoText}>Add Photo</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Payment Method */}
      <Text style={styles.sectionTitle}>Payment Method</Text>
      <View style={styles.modeRow}>
        <Pressable
          style={[
            styles.modeCard,
            paymentMethod === PaymentMethod.CASH && styles.modeCardActive,
          ]}
          onPress={() => setPaymentMethod(PaymentMethod.CASH)}
        >
          <Ionicons
            name="cash-outline"
            size={22}
            color={
              paymentMethod === PaymentMethod.CASH ? COLORS.success : COLORS.textMuted
            }
          />
          <Text
            style={[
              styles.modeTitle,
              paymentMethod === PaymentMethod.CASH && styles.modeTitleActive,
            ]}
          >
            Cash After Work
          </Text>
          <Text style={styles.modeSub}>Pay directly to technician</Text>
        </Pressable>

        <Pressable
          style={[
            styles.modeCard,
            paymentMethod === PaymentMethod.ONLINE && styles.modeCardActive,
          ]}
          onPress={() => setPaymentMethod(PaymentMethod.ONLINE)}
        >
          <Ionicons
            name="card-outline"
            size={22}
            color={
              paymentMethod === PaymentMethod.ONLINE ? COLORS.primary : COLORS.textMuted
            }
          />
          <Text
            style={[
              styles.modeTitle,
              paymentMethod === PaymentMethod.ONLINE && styles.modeTitleActive,
            ]}
          >
            Online (Razorpay)
          </Text>
          <Text style={styles.modeSub}>UPI, Cards & Netbanking</Text>
        </Pressable>
      </View>

      {/* Policy Disclaimer */}
      <View style={styles.policyNote}>
        <Ionicons name="shield-checkmark-outline" size={16} color={COLORS.textSecondary} />
        <Text style={styles.policyText}>
          Free cancellation before provider accepts. ₹50 fee may apply after acceptance. Covered by 7-day CG Seva warranty.
        </Text>
      </View>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {/* Confirm & Book CTA */}
      <Pressable
        style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
        onPress={handleSubmitBooking}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color={COLORS.white} />
        ) : (
          <>
            <Text style={styles.submitBtnText}>
              {bookingType === BookingType.INSTANT
                ? `Confirm Instant Booking • ${formatRupees(payablePreviewPaise)}`
                : `Schedule Booking • ${formatRupees(payablePreviewPaise)}`}
            </Text>
            <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
          </>
        )}
      </Pressable>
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
    paddingBottom: 36,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: COLORS.background,
  },
  notFoundTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 10,
  },
  backBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backBtnText: {
    color: COLORS.white,
    fontWeight: '800',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  serviceName: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.text,
    flex: 1,
  },
  pricingTag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  pricingTagText: {
    fontSize: 10,
    fontWeight: '800',
  },
  serviceDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 6,
    lineHeight: 19,
  },
  priceBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
  },
  priceLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  priceAmount: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.text,
    marginTop: 2,
  },
  durationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  durationText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 12,
    backgroundColor: COLORS.background,
    padding: 10,
    borderRadius: 10,
  },
  infoNoteText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
    marginBottom: 8,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  modeCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  modeCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  modeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 6,
  },
  modeTitleActive: {
    color: COLORS.primaryDark,
  },
  modeSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  dateRow: {
    gap: 8,
  },
  dateChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    minWidth: 78,
  },
  dateChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dateLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  dateSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  dateTextActive: {
    color: COLORS.white,
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotChip: {
    width: '31%',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    alignItems: 'center',
  },
  slotChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  slotText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  slotTextActive: {
    color: COLORS.white,
  },
  addrToggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  addrModeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  addrModeBtnActive: {
    backgroundColor: COLORS.secondary,
  },
  addrModeText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  addrModeTextActive: {
    color: COLORS.white,
  },
  savedAddrRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  savedAddrRowActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  savedAddrLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.text,
  },
  savedAddrText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  gpsFillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  gpsFillText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  textArea: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: COLORS.background,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  photoThumbWrap: {
    position: 'relative',
  },
  photoThumb: {
    width: 64,
    height: 64,
    borderRadius: 10,
  },
  removePhotoBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhotoBtn: {
    height: 64,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  addPhotoText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  policyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  policyText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.dangerSoft,
    padding: 12,
    borderRadius: 12,
    gap: 8,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  submitBtn: {
    height: 54,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.white,
  },
});
