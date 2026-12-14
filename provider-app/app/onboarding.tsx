import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LanguageToggle } from '../src/components/LanguageToggle';
import { useAuth } from '../src/context/AuthContext';
import { useI18n } from '../src/context/I18nContext';
import { api, ApiError } from '../src/lib/api';
import {
  CompressedImageAsset,
  pickAndCompressImage,
  uploadFileToPresignedUrl,
} from '../src/lib/media';
import { CategoryDto, ServiceZoneDto } from '../src/types/shared';

const DOC_TYPES = ['AADHAAR', 'PAN', 'DRIVING_LICENCE'] as const;
type DocType = (typeof DOC_TYPES)[number];

export default function OnboardingScreen() {
  const { t } = useI18n();
  const { user, providerProfile, hasProviderProfile, refreshProviderProfile, signOut } =
    useAuth();
  const router = useRouter();

  const [zones, setZones] = useState<ServiceZoneDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [isLoadingMeta, setIsLoadingMeta] = useState(true);

  const [fullName, setFullName] = useState(user?.name ?? '');
  const [selectedCityId, setSelectedCityId] = useState<string>(
    providerProfile?.activeCityId ?? ''
  );
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(
    providerProfile?.categories?.map((c) => c.categoryId) ?? []
  );
  const [experienceYears, setExperienceYears] = useState(
    String(providerProfile?.experienceYears ?? 2)
  );
  const [skillsInput, setSkillsInput] = useState(
    providerProfile?.skills?.join(', ') ?? ''
  );
  const [radiusKm, setRadiusKm] = useState(String(providerProfile?.maxRadiusKm ?? 10));
  const [payoutRef, setPayoutRef] = useState(
    providerProfile?.payoutAccountReference ?? ''
  );

  const [docType, setDocType] = useState<DocType>('AADHAAR');
  const [kycAsset, setKycAsset] = useState<CompressedImageAsset | null>(null);
  const [uploadedKey, setUploadedKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setIsLoadingMeta(true);
      try {
        const [activeZones, activeCats] = await Promise.all([
          api.getActiveZones(),
          api.getCategories(),
        ]);
        if (!active) return;

        setZones(activeZones);
        setCategories(activeCats.filter((c) => c.isActive));

        if (!selectedCityId && activeZones.length > 0) {
          const bilaspur =
            activeZones.find((z) => z.city.toLowerCase().includes('bilaspur')) ??
            activeZones[0];
          setSelectedCityId(bilaspur.id);
        }
      } catch (err) {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : t('offlineNotice');
        Alert.alert(t('errorTitle'), message);
      } finally {
        if (active) setIsLoadingMeta(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [selectedCityId, t]);

  const toggleCategory = (categoryId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId]
    );
  };

  const handlePickDocument = () => {
    Alert.alert(t('kycSectionTitle'), t('pickDocument'), [
      {
        text: 'Camera',
        onPress: () => void runImagePick('camera'),
      },
      {
        text: 'Gallery',
        onPress: () => void runImagePick('library'),
      },
      {
        text: t('cancel'),
        style: 'cancel',
      },
    ]);
  };

  const runImagePick = async (source: 'camera' | 'library') => {
    try {
      const asset = await pickAndCompressImage(source);
      if (asset) {
        setKycAsset(asset);
        setUploadedKey(null);
      }
    } catch (err) {
      Alert.alert(
        t('errorTitle'),
        err instanceof Error ? err.message : 'Unable to select document photo.'
      );
    }
  };

  const handleSubmit = async () => {
    if (!hasProviderProfile) {
      if (!fullName.trim()) {
        Alert.alert(t('errorTitle'), t('missingName'));
        return;
      }
      if (!selectedCityId) {
        Alert.alert(t('errorTitle'), t('selectCity'));
        return;
      }
      if (selectedCategoryIds.length === 0) {
        Alert.alert(t('errorTitle'), t('missingCategories'));
        return;
      }
    }

    if (!kycAsset && !uploadedKey) {
      Alert.alert(t('errorTitle'), t('missingKyc'));
      return;
    }

    setIsSubmitting(true);
    try {
      if (!hasProviderProfile) {
        const skills = skillsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        try {
          await api.registerProvider({
            name: fullName.trim(),
            activeCityId: selectedCityId,
            categoryIds: selectedCategoryIds,
            skills,
            experienceYears: Math.max(0, parseInt(experienceYears, 10) || 0),
            maxRadiusKm: Math.max(2, Math.min(50, parseFloat(radiusKm) || 10)),
            payoutAccountReference: payoutRef.trim() || undefined,
          });
        } catch (regErr) {
          if (!(regErr instanceof ApiError && regErr.status === 409)) {
            throw regErr;
          }
        }
        await refreshProviderProfile();
      }

      if (kycAsset && !uploadedKey) {
        const presign = await api.requestDocumentUploadUrl({
          docType,
          contentType: kycAsset.mimeType,
          fileName: kycAsset.fileName,
        });
        await uploadFileToPresignedUrl(
          presign.uploadUrl,
          kycAsset.uri,
          kycAsset.mimeType
        );
        const objectKey = presign.r2ObjectKey ?? presign.document?.r2ObjectKey ?? null;
        setUploadedKey(objectKey);
      }

      await refreshProviderProfile();
      router.replace('/(tabs)');
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t('offlineNotice');
      Alert.alert(t('errorTitle'), message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingMeta) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" color="#1E3A8A" />
        <Text style={styles.loadingText}>{t('loading')}</Text>
      </SafeAreaView>
    );
  }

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
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t('onboardingTitle')}</Text>
              <Text style={styles.subtitle}>{t('onboardingSubtitle')}</Text>
            </View>
            <LanguageToggle compact />
          </View>

          {!hasProviderProfile ? (
            <View style={styles.section}>
              <Text style={styles.label}>{t('fullNameLabel')}</Text>
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
                placeholder={t('fullNamePlaceholder')}
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.label}>{t('selectCity')}</Text>
              <View style={styles.chipWrap}>
                {zones.map((zone) => {
                  const active = zone.id === selectedCityId;
                  return (
                    <TouchableOpacity
                      key={zone.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setSelectedCityId(zone.id)}
                    >
                      <Ionicons
                        name="location"
                        size={14}
                        color={active ? '#FFFFFF' : '#475569'}
                      />
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {zone.city}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>{t('selectCategories')}</Text>
              <View style={styles.chipWrap}>
                {categories.map((cat) => {
                  const active = selectedCategoryIds.includes(cat.id);
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => toggleCategory(cat.id)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{t('experienceLabel')}</Text>
                  <TextInput
                    style={styles.input}
                    value={experienceYears}
                    onChangeText={setExperienceYears}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{t('radiusLabel')}</Text>
                  <TextInput
                    style={styles.input}
                    value={radiusKm}
                    onChangeText={setRadiusKm}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                </View>
              </View>

              <Text style={styles.label}>{t('skillsLabel')}</Text>
              <TextInput
                style={styles.input}
                value={skillsInput}
                onChangeText={setSkillsInput}
                placeholder={t('skillsPlaceholder')}
                placeholderTextColor="#94A3B8"
              />

              <Text style={styles.label}>{t('payoutRefLabel')}</Text>
              <TextInput
                style={styles.input}
                value={payoutRef}
                onChangeText={setPayoutRef}
                placeholder={t('payoutRefPlaceholder')}
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
              />
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionHeader}>{t('kycSectionTitle')}</Text>
            <Text style={styles.label}>{t('kycDocTypeLabel')}</Text>
            <View style={styles.chipWrap}>
              {DOC_TYPES.map((type) => {
                const active = docType === type;
                const labelKey =
                  type === 'AADHAAR'
                    ? 'docAadhaar'
                    : type === 'PAN'
                      ? 'docPan'
                      : 'docDl';
                return (
                  <TouchableOpacity
                    key={type}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setDocType(type)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {t(labelKey)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.uploadBox}
              onPress={handlePickDocument}
              activeOpacity={0.85}
            >
              {kycAsset ? (
                <View style={styles.previewWrap}>
                  <Image source={{ uri: kycAsset.uri }} style={styles.previewImage} />
                  <Text style={styles.changePhotoText}>{t('changeDocument')}</Text>
                </View>
              ) : (
                <View style={styles.uploadPlaceholder}>
                  <Ionicons name="cloud-upload-outline" size={32} color="#1E3A8A" />
                  <Text style={styles.uploadBtnText}>{t('pickDocument')}</Text>
                </View>
              )}
            </TouchableOpacity>

            {uploadedKey ? (
              <View style={styles.uploadedRow}>
                <Ionicons name="checkmark-circle" size={16} color="#15803D" />
                <Text style={styles.uploadedText}>{t('documentUploaded')}</Text>
              </View>
            ) : null}
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, isSubmitting && styles.btnDisabled]}
            onPress={() => void handleSubmit()}
            disabled={isSubmitting}
            activeOpacity={0.85}
          >
            {isSubmitting ? (
              <View style={styles.submittingRow}>
                <ActivityIndicator color="#FFFFFF" size="small" />
                <Text style={styles.submitBtnText}>{t('uploadingDocument')}</Text>
              </View>
            ) : (
              <Text style={styles.submitBtnText}>{t('completeRegistration')}</Text>
            )}
          </TouchableOpacity>

          {hasProviderProfile ? (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => router.replace('/(tabs)')}
            >
              <Text style={styles.backBtnText}>{t('backToDashboard')}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.backBtn} onPress={() => void signOut()}>
              <Text style={styles.logoutLink}>{t('logoutBtn')}</Text>
            </TouchableOpacity>
          )}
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
    gap: 10,
    backgroundColor: '#F8FAFC',
  },
  loadingText: {
    fontSize: 14,
    color: '#64748B',
  },
  scrollContent: {
    padding: 18,
    gap: 16,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    marginTop: 4,
    lineHeight: 18,
  },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginTop: 4,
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
  twoCol: {
    flexDirection: 'row',
    gap: 12,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipActive: {
    backgroundColor: '#1E3A8A',
    borderColor: '#1E3A8A',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  uploadBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  uploadPlaceholder: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  uploadBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  previewWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
  },
  previewImage: {
    width: '100%',
    height: 170,
    borderRadius: 10,
    resizeMode: 'cover',
  },
  changePhotoText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  uploadedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  uploadedText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#15803D',
  },
  submitBtn: {
    backgroundColor: '#16A34A',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  submittingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  backBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563EB',
  },
  logoutLink: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
});
