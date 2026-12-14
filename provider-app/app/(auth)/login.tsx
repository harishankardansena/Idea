import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LanguageToggle } from '../../src/components/LanguageToggle';
import { useAuth } from '../../src/context/AuthContext';
import { useI18n } from '../../src/context/I18nContext';
import { api, ApiError } from '../../src/lib/api';
import { normalizeIndianPhone } from '../../src/lib/format';

export default function LoginScreen() {
  const { t } = useI18n();
  const { signInWithOtp } = useAuth();

  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [step, setStep] = useState<'PHONE' | 'OTP'>('PHONE');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSendOtp = async () => {
    const normalized = normalizeIndianPhone(phoneInput);
    if (!normalized) {
      Alert.alert(t('errorTitle'), t('invalidPhone'));
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.sendOtp(normalized);
      setNormalizedPhone(normalized);
      setDevOtpHint(res?.devOtp ?? null);
      setStep('OTP');
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('offlineNotice');
      Alert.alert(t('errorTitle'), message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    const trimmedOtp = otpInput.trim();
    if (trimmedOtp.length < 4) {
      Alert.alert(t('errorTitle'), t('invalidOtp'));
      return;
    }

    setIsSubmitting(true);
    try {
      await signInWithOtp(normalizedPhone, trimmedOtp);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('offlineNotice');
      Alert.alert(t('errorTitle'), message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topBar}>
            <View style={styles.brandBadge}>
              <Ionicons name="construct" size={18} color="#FFFFFF" />
              <Text style={styles.brandText}>{t('tagline')}</Text>
            </View>
            <LanguageToggle />
          </View>

          <View style={styles.hero}>
            <Text style={styles.appTitle}>{t('appName')}</Text>
            <Text style={styles.loginTitle}>{t('loginTitle')}</Text>
            <Text style={styles.subtitle}>{t('loginSubtitle')}</Text>
          </View>

          <View style={styles.card}>
            {step === 'PHONE' ? (
              <>
                <Text style={styles.label}>{t('phoneLabel')}</Text>
                <View style={styles.phoneRow}>
                  <View style={styles.prefixBox}>
                    <Text style={styles.prefixText}>+91</Text>
                  </View>
                  <TextInput
                    style={styles.phoneInput}
                    value={phoneInput}
                    onChangeText={setPhoneInput}
                    placeholder={t('phonePlaceholder')}
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    maxLength={10}
                    autoFocus
                  />
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, isSubmitting && styles.btnDisabled]}
                  onPress={() => void handleSendOtp()}
                  disabled={isSubmitting}
                  activeOpacity={0.85}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{t('sendOtp')}</Text>
                  )}
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.sentBanner}>
                  <Ionicons name="chatbubble-ellipses-outline" size={16} color="#1E40AF" />
                  <Text style={styles.sentBannerText}>
                    {t('otpSentHint', { phone: normalizedPhone.replace('+91', '') })}
                  </Text>
                </View>

                <Text style={styles.label}>{t('otpLabel')}</Text>
                <TextInput
                  style={styles.otpInput}
                  value={otpInput}
                  onChangeText={setOtpInput}
                  placeholder={t('otpPlaceholder')}
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  maxLength={6}
                  autoFocus
                />

                {devOtpHint ? (
                  <Text style={styles.devHint}>Dev OTP: {devOtpHint}</Text>
                ) : (
                  <Text style={styles.devHint}>{t('devOtpHint')}</Text>
                )}

                <TouchableOpacity
                  style={[styles.primaryBtn, isSubmitting && styles.btnDisabled]}
                  onPress={() => void handleVerifyOtp()}
                  disabled={isSubmitting}
                  activeOpacity={0.85}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{t('verifyOtp')}</Text>
                  )}
                </TouchableOpacity>

                <View style={styles.secondaryActions}>
                  <TouchableOpacity
                    onPress={() => {
                      setStep('PHONE');
                      setOtpInput('');
                    }}
                  >
                    <Text style={styles.linkText}>{t('changePhone')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity onPress={() => void handleSendOtp()} disabled={isSubmitting}>
                    <Text style={styles.linkText}>{t('resendOtp')}</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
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
  scrollContent: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 32,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1E3A8A',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  brandText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  hero: {
    marginBottom: 24,
    gap: 6,
  },
  appTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#EA580C',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  loginTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: '#475569',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  prefixBox: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  prefixText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  phoneInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: 1,
  },
  otpInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 6,
    textAlign: 'center',
  },
  sentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    padding: 10,
    borderRadius: 10,
  },
  sentBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E40AF',
  },
  devHint: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  primaryBtn: {
    backgroundColor: '#1E3A8A',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  secondaryActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
});
