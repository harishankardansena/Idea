import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BILASPUR_DEFAULT, COLORS } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError } from '@/lib/api';
import { AddressDto, SupportTicketDto } from '@/types/shared';
import { formatDateTimeIST } from '@/utils/format';

export default function ProfileScreen() {
  const { user, logout } = useAuth();

  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [loading, setLoading] = useState(true);

  // Add Address Form
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrText, setAddrText] = useState('');
  const [addrLandmark, setAddrLandmark] = useState('');
  const [addrCoords, setAddrCoords] = useState<{ latitude: number; longitude: number }>({
    latitude: BILASPUR_DEFAULT.latitude,
    longitude: BILASPUR_DEFAULT.longitude,
  });
  const [detectingGps, setDetectingGps] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);

  // Support Ticket Form
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const loadProfileData = useCallback(async () => {
    setLoading(true);
    try {
      const [addrList, ticketList] = await Promise.all([
        api.getAddresses().catch(() => [] as AddressDto[]),
        api.getSupportTickets().catch(() => [] as SupportTicketDto[]),
      ]);
      setAddresses(addrList);
      setTickets(ticketList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfileData();
  }, [loadProfileData]);

  const handleDetectGps = async () => {
    setDetectingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Enable location access to auto-fill address.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setAddrCoords({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });

      const geocoded = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      if (geocoded.length > 0) {
        const g = geocoded[0];
        const formatted = [g.name, g.street, g.district || g.subregion, g.city, g.region]
          .filter(Boolean)
          .join(', ');
        if (formatted && !addrText.trim()) {
          setAddrText(formatted);
        }
      }
    } catch {
      Alert.alert('GPS Error', 'Could not read current location. Enter address manually.');
    } finally {
      setDetectingGps(false);
    }
  };

  const handleSaveAddress = async () => {
    if (addrText.trim().length < 6) {
      Alert.alert('Address required', 'Please enter your complete house/street address.');
      return;
    }

    setSavingAddress(true);
    try {
      const created = await api.createAddress({
        label: addrLabel.trim() || 'Home',
        fullText: addrText.trim(),
        landmark: addrLandmark.trim() || undefined,
        latitude: addrCoords.latitude,
        longitude: addrCoords.longitude,
        isDefault: addresses.length === 0,
      });
      setAddresses((prev) => [created, ...prev]);
      setAddrText('');
      setAddrLandmark('');
      setShowAddressForm(false);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof ApiError ? err.message : 'Failed to save address.'
      );
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSubmitTicket = async () => {
    setFeedbackBanner(null);
    if (!ticketSubject.trim() || !ticketMessage.trim()) {
      Alert.alert('Missing info', 'Please enter both a subject and message.');
      return;
    }

    setSubmittingTicket(true);
    try {
      const created = await api.createSupportTicket({
        subject: ticketSubject.trim(),
        message: ticketMessage.trim(),
      });
      setTickets((prev) => [created, ...prev]);
      setTicketSubject('');
      setTicketMessage('');
      setFeedbackBanner('Support ticket submitted! Our Bilaspur team will respond shortly.');
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof ApiError ? err.message : 'Could not submit support ticket.'
      );
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to sign out of CG Seva?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(user?.name || 'C').slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{user?.name || 'CG Seva Customer'}</Text>
            <Text style={styles.userPhone}>{user?.phone}</Text>
            <View style={styles.cityTag}>
              <Ionicons name="location" size={12} color={COLORS.primaryDark} />
              <Text style={styles.cityTagText}>Bilaspur Pilot Cluster</Text>
            </View>
          </View>
        </View>

        {/* Saved Addresses */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Saved Addresses</Text>
          <Pressable onPress={() => setShowAddressForm((v) => !v)}>
            <Text style={styles.actionLink}>
              {showAddressForm ? 'Cancel' : '+ Add Address'}
            </Text>
          </Pressable>
        </View>

        {showAddressForm && (
          <View style={styles.card}>
            <View style={styles.labelChipsRow}>
              {['Home', 'Work', 'Other'].map((lbl) => (
                <Pressable
                  key={lbl}
                  style={[
                    styles.labelChip,
                    addrLabel === lbl && styles.labelChipActive,
                  ]}
                  onPress={() => setAddrLabel(lbl)}
                >
                  <Text
                    style={[
                      styles.labelChipText,
                      addrLabel === lbl && styles.labelChipTextActive,
                    ]}
                  >
                    {lbl}
                  </Text>
                </Pressable>
              ))}

              <Pressable
                style={styles.gpsBtn}
                onPress={handleDetectGps}
                disabled={detectingGps}
              >
                {detectingGps ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : (
                  <>
                    <Ionicons name="locate" size={14} color={COLORS.primary} />
                    <Text style={styles.gpsBtnText}>Use GPS</Text>
                  </>
                )}
              </Pressable>
            </View>

            <TextInput
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
              placeholder="House/Flat No, Colony, Street (e.g. Link Road, Bilaspur)"
              placeholderTextColor={COLORS.textMuted}
              multiline
              value={addrText}
              onChangeText={setAddrText}
            />

            <TextInput
              style={styles.input}
              placeholder="Landmark (optional, e.g. Near Magneto Mall)"
              placeholderTextColor={COLORS.textMuted}
              value={addrLandmark}
              onChangeText={setAddrLandmark}
            />

            <Pressable
              style={[styles.primaryBtn, savingAddress && { opacity: 0.7 }]}
              onPress={handleSaveAddress}
              disabled={savingAddress}
            >
              {savingAddress ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.primaryBtnText}>Save Address</Text>
              )}
            </Pressable>
          </View>
        )}

        {loading && addresses.length === 0 ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />
        ) : addresses.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No saved addresses yet.</Text>
          </View>
        ) : (
          addresses.map((addr) => (
            <View key={addr.id} style={styles.addressCard}>
              <View style={styles.addressIconBox}>
                <Ionicons
                  name={addr.label.toLowerCase() === 'work' ? 'briefcase-outline' : 'home-outline'}
                  size={18}
                  color={COLORS.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.addrLabelRow}>
                  <Text style={styles.addrLabel}>{addr.label}</Text>
                  {addr.isDefault && (
                    <Text style={styles.defaultBadge}>Default</Text>
                  )}
                </View>
                <Text style={styles.addrFullText}>{addr.fullText}</Text>
                {!!addr.landmark && (
                  <Text style={styles.addrLandmark}>Landmark: {addr.landmark}</Text>
                )}
              </View>
            </View>
          ))
        )}

        {/* Support Ticket Form */}
        <Text style={[styles.sectionTitle, { marginTop: 22, marginBottom: 10 }]}>
          Help & Support
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardHeading}>Raise a Support Ticket</Text>
          <Text style={styles.cardSub}>
            Need help with a booking, payment, or 7-day warranty claim? Write to us.
          </Text>

          {feedbackBanner && (
            <View style={styles.successBox}>
              <Ionicons name="checkmark-circle" size={18} color={COLORS.success} />
              <Text style={styles.successText}>{feedbackBanner}</Text>
            </View>
          )}

          <TextInput
            style={styles.input}
            placeholder="Subject (e.g. Payment issue / Reschedule help)"
            placeholderTextColor={COLORS.textMuted}
            value={ticketSubject}
            onChangeText={setTicketSubject}
          />
          <TextInput
            style={[styles.input, { minHeight: 88, textAlignVertical: 'top' }]}
            placeholder="Describe your issue..."
            placeholderTextColor={COLORS.textMuted}
            multiline
            value={ticketMessage}
            onChangeText={setTicketMessage}
          />

          <Pressable
            style={[styles.primaryBtn, submittingTicket && { opacity: 0.7 }]}
            onPress={handleSubmitTicket}
            disabled={submittingTicket}
          >
            {submittingTicket ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.primaryBtnText}>Submit Ticket</Text>
            )}
          </Pressable>
        </View>

        {tickets.length > 0 && (
          <View style={{ marginTop: 6 }}>
            <Text style={styles.subHeading}>Recent Tickets</Text>
            {tickets.slice(0, 3).map((t) => (
              <View key={t.id} style={styles.ticketItem}>
                <View style={styles.ticketTop}>
                  <Text style={styles.ticketSubject}>{t.subject}</Text>
                  <Text style={styles.ticketStatus}>{t.status}</Text>
                </View>
                <Text style={styles.ticketMeta}>{formatDateTimeIST(t.createdAt)}</Text>
                {!!t.resolution && (
                  <Text style={styles.ticketResolution}>Resolution: {t.resolution}</Text>
                )}
              </View>
            ))}
          </View>
        )}

        {/* Logout */}
        <Pressable style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={COLORS.danger} />
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 14,
    marginBottom: 22,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.white,
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.text,
  },
  userPhone: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  cityTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 4,
    marginTop: 6,
  },
  cityTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  actionLink: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  cardHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  cardSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 3,
    marginBottom: 12,
  },
  labelChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  labelChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceMuted,
  },
  labelChipActive: {
    backgroundColor: COLORS.primary,
  },
  labelChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  labelChipTextActive: {
    color: COLORS.white,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.primarySoft,
  },
  gpsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: COLORS.background,
    marginBottom: 10,
  },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.white,
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  addressIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addrLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addrLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  defaultBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.success,
    backgroundColor: COLORS.successSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  addrFullText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  addrLandmark: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.successSoft,
    padding: 10,
    borderRadius: 10,
    gap: 8,
    marginBottom: 10,
  },
  successText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.success,
  },
  subHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  ticketItem: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  ticketTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketSubject: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
    paddingRight: 8,
  },
  ticketStatus: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primaryDark,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ticketMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  ticketResolution: {
    fontSize: 12,
    color: COLORS.success,
    marginTop: 4,
    fontWeight: '600',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 20,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.danger,
  },
});
