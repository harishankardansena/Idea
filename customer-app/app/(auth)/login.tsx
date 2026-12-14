import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { isValidIndianPhone, normalizeIndianPhone } from '@/utils/format';

export default function LoginScreen() {
  const { sendOtp, verifyOtp } = useAuth();

  const [step, setStep] = useState<'PHONE' | 'OTP'>('PHONE');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const timer = setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendTimer]);

  const handleSendOtp = async () => {
    setErrorMessage(null);
    if (!isValidIndianPhone(phoneInput)) {
      setErrorMessage('Enter a valid 10-digit Indian mobile number.');
      return;
    }

    const normalized = normalizeIndianPhone(phoneInput);
    setSubmitting(true);
    try {
      const res = await sendOtp(normalized);
      setDevOtpHint(res?.devOtp ? String(res.devOtp) : null);
      setStep('OTP');
      setResendTimer(30);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not send OTP. Check your connection and try again.';
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMessage(null);
    const cleanedOtp = otpInput.replace(/\D/g, '');
    if (cleanedOtp.length < 4) {
      setErrorMessage('Please enter the verification OTP.');
      return;
    }

    const normalized = normalizeIndianPhone(phoneInput);
    setSubmitting(true);
    try {
      await verifyOtp(normalized, cleanedOtp, nameInput.trim() || undefined);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Invalid or expired OTP. Please try again.';
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Chhattisgarh / Bilaspur Pilot Header */}
          <View style={styles.brandHeader}>
            <View style={styles.cityPill}>
              <Ionicons name="location" size={14} color={COLORS.primaryDark} />
              <Text style={styles.cityPillText}>Now Live in Bilaspur, Chhattisgarh</Text>
            </View>

            <View style={styles.logoRow}>
              <View style={styles.logoBox}>
                <Ionicons name="construct" size={28} color={COLORS.white} />
              </View>
              <View>
                <Text style={styles.appName}>CG Seva</Text>
                <Text style={styles.tagline}>Verified Home Services in Minutes</Text>
              </View>
            </View>
          </View>

          {/* Login Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {step === 'PHONE' ? 'Login or Sign Up' : 'Verify Mobile Number'}
            </Text>
            <Text style={styles.cardSubtitle}>
              {step === 'PHONE'
                ? 'Book trusted electricians, plumbers, AC technicians & more across Bilaspur.'
                : `Enter the OTP sent to ${normalizeIndianPhone(phoneInput)}`}
            </Text>

            {errorMessage && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            {step === 'PHONE' ? (
              <>
                <Text style={styles.inputLabel}>Mobile Number</Text>
                <View style={styles.phoneInputRow}>
                  <View style={styles.countryCode}>
                    <Text style={styles.countryCodeText}>🇮🇳 +91</Text>
                  </View>
                  <TextInput
                    style={styles.phoneInput}
                    placeholder="98765 43210"
                    placeholderTextColor={COLORS.textMuted}
                    keyboardType="phone-pad"
                    maxLength={10}
                    value={phoneInput}
                    onChangeText={(text) => setPhoneInput(text.replace(/[^0-9]/g, ''))}
                    returnKeyType="done"
                    onSubmitEditing={handleSendOtp}
                  />
                </View>

                <Pressable
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    pressed && styles.primaryBtnPressed,
                    submitting && styles.btnDisabled,
                  ]}
                  onPress={handleSendOtp}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <>
                      <Text style={styles.primaryBtnText}>Continue with OTP</Text>
                      <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
                    </>
                  )}
                </Pressable>
              </>
            ) : (
              <>
                {devOtpHint && (
                  <View style={styles.devHintBox}>
                    <Ionicons name="information-circle" size={18} color="#0369A1" />
                    <Text style={styles.devHintText}>
                      Dev Mode OTP: <Text style={{ fontWeight: '800' }}>{devOtpHint}</Text>
                    </Text>
                  </View>
                )}

                <Text style={styles.inputLabel}>4 or 6-Digit OTP</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter OTP"
                  placeholderTextColor={COLORS.textMuted}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otpInput}
                  onChangeText={(text) => setOtpInput(text.replace(/[^0-9]/g, ''))}
                  autoFocus
                />

                <Text style={styles.inputLabel}>Your Name (optional for new users)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Rahul Verma"
                  placeholderTextColor={COLORS.textMuted}
                  value={nameInput}
                  onChangeText={setNameInput}
                />

                <Pressable
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    pressed && styles.primaryBtnPressed,
                    submitting && styles.btnDisabled,
                  ]}
                  onPress={handleVerifyOtp}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <Text style={styles.primaryBtnText}>Verify & Login</Text>
                  )}
                </Pressable>

                <View style={styles.otpFooterRow}>
                  <Pressable
                    onPress={() => {
                      setStep('PHONE');
                      setOtpInput('');
                      setErrorMessage(null);
                    }}
                  >
                    <Text style={styles.linkText}>Change Number</Text>
                  </Pressable>

                  <Pressable
                    disabled={resendTimer > 0 || submitting}
                    onPress={handleSendOtp}
                  >
                    <Text
                      style={[
                        styles.linkText,
                        resendTimer > 0 && { color: COLORS.textMuted },
                      ]}
                    >
                      {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>

          {/* Trust Footer */}
          <View style={styles.trustGrid}>
            <View style={styles.trustItem}>
              <Ionicons name="shield-checkmark" size={20} color={COLORS.success} />
              <Text style={styles.trustText}>KYC Verified Pros</Text>
            </View>
            <View style={styles.trustItem}>
              <Ionicons name="key" size={20} color={COLORS.primary} />
              <Text style={styles.trustText}>4-Digit Start OTP</Text>
            </View>
            <View style={styles.trustItem}>
              <Ionicons name="ribbon" size={20} color={COLORS.accent} />
              <Text style={styles.trustText}>7-Day Warranty</Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
  },
  brandHeader: {
    marginBottom: 24,
  },
  cityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 6,
    marginBottom: 16,
  },
  cityPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  logoBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appName: {
    fontSize: 28,
    fontWeight: '900',
    color: COLORS.text,
  },
  tagline: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
  },
  cardSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 18,
    lineHeight: 19,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.dangerSoft,
    padding: 10,
    borderRadius: 10,
    gap: 8,
    marginBottom: 14,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.danger,
    fontWeight: '600',
  },
  devHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accentSoft,
    padding: 10,
    borderRadius: 10,
    gap: 8,
    marginBottom: 14,
  },
  devHintText: {
    fontSize: 13,
    color: '#0369A1',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
  },
  countryCode: {
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
  },
  countryCodeText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  phoneInput: {
    flex: 1,
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    letterSpacing: 1,
  },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 14,
  },
  primaryBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnPressed: {
    backgroundColor: COLORS.primaryDark,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.white,
  },
  otpFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  trustGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
    paddingHorizontal: 4,
  },
  trustItem: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  trustText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
