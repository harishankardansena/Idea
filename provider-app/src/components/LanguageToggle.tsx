import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../context/I18nContext';

interface LanguageToggleProps {
  compact?: boolean;
}

export function LanguageToggle({ compact = false }: LanguageToggleProps) {
  const { lang, toggleLanguage, t } = useI18n();

  return (
    <TouchableOpacity
      style={[styles.button, compact && styles.compactButton]}
      onPress={() => void toggleLanguage()}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel="Toggle language"
    >
      <Ionicons name="language" size={16} color="#1E3A8A" />
      <Text style={styles.label}>
        {lang === 'en' ? t('langSwitchLabel') : t('langSwitchLabel')}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  compactButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E3A8A',
  },
});
