import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LanguageToggle } from '../../src/components/LanguageToggle';
import { VerificationBadge } from '../../src/components/StatusBadge';
import { useAuth } from '../../src/context/AuthContext';
import { useI18n } from '../../src/context/I18nContext';
import { TranslationKey } from '../../src/i18n/translations';
import { api, ApiError } from '../../src/lib/api';
import { ProviderAvailabilitySlot, VerificationStatus } from '../../src/types/shared';

function buildDefaultSlots(
  existing?: ProviderAvailabilitySlot[]
): ProviderAvailabilitySlot[] {
  const byDay = new Map<number, ProviderAvailabilitySlot>();
  for (const slot of existing ?? []) {
    byDay.set(slot.dayOfWeek, slot);
  }

  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => {
    const found = byDay.get(dayOfWeek);
    return (
      found ?? {
        dayOfWeek,
        startTime: '09:00',
        endTime: '20:00',
        isActive: dayOfWeek !== 0, // Mon-Sat active by default
      }
    );
  });
}

export default function ProfileScreen() {
  const { t, lang } = useI18n();
  const { user, providerProfile, setProviderProfile, signOut } = useAuth();
  const router = useRouter();

  const [maxRadiusKm, setMaxRadiusKm] = useState<number>(
    providerProfile?.maxRadiusKm ?? 10
  );
  const [slots, setSlots] = useState<ProviderAvailabilitySlot[]>(() =>
    buildDefaultSlots(providerProfile?.availability)
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (providerProfile) {
      setMaxRadiusKm(providerProfile.maxRadiusKm ?? 10);
      setSlots(buildDefaultSlots(providerProfile.availability));
    }
  }, [providerProfile]);

  const updateSlot = (
    dayOfWeek: number,
    patch: Partial<ProviderAvailabilitySlot>
  ) => {
    setSlots((prev) =>
      prev.map((s) => (s.dayOfWeek === dayOfWeek ? { ...s, ...patch } : s))
    );
  };

  const handleSaveSettings = async () => {
    setIsSaving(true);
    try {
      const updated = await api.updateAvailability({
        maxRadiusKm,
        availability: slots,
      });
      setProviderProfile(updated);
      Alert.alert(t('successTitle'), t('savedSuccess'));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('offlineNotice');
      Alert.alert(t('errorTitle'), message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(t('logoutConfirmTitle'), t('logoutConfirmMsg'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('logoutBtn'),
        style: 'destructive',
        onPress: () => void signOut(),
      },
    ]);
  };

  const displayName = user?.name || providerProfile?.user?.name || t('partnerFallback');
  const verificationStatus =
    providerProfile?.verificationStatus ?? VerificationStatus.PENDING;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>{t('profileTitle')}</Text>

        {/* Identity Card */}
        <View style={styles.card}>
          <View style={styles.profileHeader}>
            <View style={styles.avatar}>
              <Ionicons name="person" size={26} color="#1E3A8A" />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.nameText}>{displayName}</Text>
              <Text style={styles.phoneText}>{user?.phone ?? ''}</Text>
              <VerificationBadge status={verificationStatus} />
            </View>
          </View>

          <TouchableOpacity
            style={styles.kycLinkRow}
            onPress={() => router.push('/onboarding')}
          >
            <Ionicons name="document-text-outline" size={18} color="#1E3A8A" />
            <Text style={styles.kycLinkText}>{t('reuploadKyc')}</Text>
            <Ionicons name="chevron-forward" size={16} color="#64748B" />
          </TouchableOpacity>
        </View>

        {/* Language Toggle Card */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.sectionLabel}>{t('languageSetting')}</Text>
              <Text style={styles.subText}>
                {lang === 'en' ? 'English' : 'हिंदी'}
              </Text>
            </View>
            <LanguageToggle />
          </View>
        </View>

        {/* Service Radius */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionLabel}>{t('serviceRadiusSetting')}</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => setMaxRadiusKm((r) => Math.max(2, r - 1))}
              >
                <Ionicons name="remove" size={18} color="#0F172A" />
              </TouchableOpacity>
              <Text style={styles.radiusValue}>{maxRadiusKm} km</Text>
              <TouchableOpacity
                style={styles.stepBtn}
                onPress={() => setMaxRadiusKm((r) => Math.min(40, r + 1))}
              >
                <Ionicons name="add" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Weekly Availability Hours */}
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>{t('availabilityTitle')}</Text>
          <Text style={styles.subText}>{t('availabilityHint')}</Text>

          <View style={styles.slotsList}>
            {slots.map((slot) => {
              const dayKey = `day${slot.dayOfWeek}` as TranslationKey;
              return (
                <View key={slot.dayOfWeek} style={styles.slotRow}>
                  <View style={styles.dayToggle}>
                    <Switch
                      value={slot.isActive}
                      onValueChange={(val) =>
                        updateSlot(slot.dayOfWeek, { isActive: val })
                      }
                      trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                      thumbColor={slot.isActive ? '#1E3A8A' : '#64748B'}
                    />
                    <Text style={styles.dayText}>{t(dayKey)}</Text>
                  </View>

                  <View style={styles.timeInputs}>
                    <TextInput
                      style={[
                        styles.timeInput,
                        !slot.isActive && styles.timeInputDisabled,
                      ]}
                      value={slot.startTime}
                      editable={slot.isActive}
                      onChangeText={(val) =>
                        updateSlot(slot.dayOfWeek, { startTime: val })
                      }
                      placeholder="09:00"
                      maxLength={5}
                    />
                    <Text style={styles.dash}>–</Text>
                    <TextInput
                      style={[
                        styles.timeInput,
                        !slot.isActive && styles.timeInputDisabled,
                      ]}
                      value={slot.endTime}
                      editable={slot.isActive}
                      onChangeText={(val) =>
                        updateSlot(slot.dayOfWeek, { endTime: val })
                      }
                      placeholder="20:00"
                      maxLength={5}
                    />
                  </View>
                </View>
              );
            })}
          </View>

          <TouchableOpacity
            style={[styles.saveBtn, isSaving && styles.btnDisabled]}
            onPress={() => void handleSaveSettings()}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.saveBtnText}>{t('saveAvailability')}</Text>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={18} color="#DC2626" />
          <Text style={styles.logoutText}>{t('logoutBtn')}</Text>
        </TouchableOpacity>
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
    paddingBottom: 36,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  phoneText: {
    fontSize: 13,
    color: '#475569',
  },
  kycLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  kycLinkText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  subText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radiusValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    minWidth: 54,
    textAlign: 'center',
  },
  slotsList: {
    gap: 8,
    marginTop: 4,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  dayToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: 105,
  },
  dayText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  timeInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    width: 66,
    textAlign: 'center',
  },
  timeInputDisabled: {
    opacity: 0.45,
  },
  dash: {
    color: '#64748B',
    fontWeight: '700',
  },
  saveBtn: {
    backgroundColor: '#1E3A8A',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingVertical: 14,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#DC2626',
  },
});
