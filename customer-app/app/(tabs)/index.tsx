import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BILASPUR_DEFAULT,
  COLORS,
  LAUNCH_CATEGORY_FALLBACKS,
} from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { api, ApiError } from '@/lib/api';
import {
  CategoryDto,
  PricingType,
  ProviderSummaryDto,
  ServiceDto,
  ServiceZoneDto,
} from '@/types/shared';
import { formatDuration, formatRupees } from '@/utils/format';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

function resolveCategoryIcon(slug: string, name: string): IoniconName {
  const key = `${slug} ${name}`.toLowerCase();
  if (key.includes('electric')) return 'flash-outline';
  if (key.includes('plumb')) return 'water-outline';
  if (key.includes('ac') || key.includes('cool')) return 'snow-outline';
  if (key.includes('carpent') || key.includes('wood')) return 'hammer-outline';
  if (key.includes('appliance') || key.includes('fridge') || key.includes('tv')) {
    return 'tv-outline';
  }
  if (key.includes('clean')) return 'sparkles-outline';
  return 'construct-outline';
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [zones, setZones] = useState<ServiceZoneDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [nearbyProviders, setNearbyProviders] = useState<ProviderSummaryDto[]>([]);

  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>({
    latitude: BILASPUR_DEFAULT.latitude,
    longitude: BILASPUR_DEFAULT.longitude,
  });
  const [locationLabel, setLocationLabel] = useState<string>('Bilaspur, Chhattisgarh');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeZone = useMemo(() => {
    if (!zones.length) return null;
    return (
      zones.find((z) => z.city.toLowerCase() === 'bilaspur' && z.isActive) ||
      zones.find((z) => z.isActive) ||
      zones[0]
    );
  }, [zones]);

  const detectLocation = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return null;

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const next = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setCoords(next);

      try {
        const places = await Location.reverseGeocodeAsync(next);
        if (places.length > 0) {
          const p = places[0];
          const area = [p.subregion || p.district || p.name, p.city]
            .filter(Boolean)
            .slice(0, 2)
            .join(', ');
          if (area) setLocationLabel(area);
        }
      } catch {
        // Reverse geocoding optional
      }
      return next;
    } catch {
      return null;
    }
  }, []);

  const fetchHomeData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);

      try {
        const currentCoords = (await detectLocation()) || coords;

        const [zonesRes, catsRes, servicesRes] = await Promise.all([
          api.getActiveZones().catch(() => [] as ServiceZoneDto[]),
          api.getCategories(),
          api.getServices(),
        ]);

        setZones(zonesRes);
        setCategories(catsRes.filter((c) => c.isActive));
        setServices(servicesRes.filter((s) => s.isActive));

        const chosenZone =
          zonesRes.find((z) => z.city.toLowerCase() === 'bilaspur' && z.isActive) ||
          zonesRes[0];

        const nearbyRes = await api
          .getNearbyProviders({
            lat: currentCoords.latitude,
            lng: currentCoords.longitude,
            cityId: chosenZone?.id,
          })
          .catch(() => [] as ProviderSummaryDto[]);

        setNearbyProviders(nearbyRes);
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Unable to load services. Pull down to retry.';
        setErrorMsg(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [coords, detectLocation]
  );

  useEffect(() => {
    fetchHomeData(false);
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-fetch nearby count when category filter changes
  useEffect(() => {
    let active = true;
    api
      .getNearbyProviders({
        lat: coords.latitude,
        lng: coords.longitude,
        cityId: activeZone?.id,
        categoryId: selectedCategoryId || undefined,
      })
      .then((list) => {
        if (active) setNearbyProviders(list);
      })
      .catch(() => {
        // Ignore transient filter errors
      });
    return () => {
      active = false;
    };
  }, [activeZone?.id, coords.latitude, coords.longitude, selectedCategoryId]);

  const displayedCategories = useMemo(() => {
    if (categories.length > 0) {
      return categories.slice(0, 6);
    }
    return LAUNCH_CATEGORY_FALLBACKS.map((item) => ({
      id: item.slug,
      name: item.name,
      slug: item.slug,
      icon: item.icon,
      commissionPercent: 15,
      isActive: true,
    }));
  }, [categories]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, CategoryDto>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services.filter((svc) => {
      if (selectedCategoryId && svc.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      const catName = categoryMap.get(svc.categoryId)?.name.toLowerCase() || '';
      return (
        svc.name.toLowerCase().includes(q) ||
        (svc.description || '').toLowerCase().includes(q) ||
        catName.includes(q)
      );
    });
  }, [categoryMap, searchQuery, selectedCategoryId, services]);

  const verifiedNearbyCount = useMemo(() => {
    return nearbyProviders.filter((p) => p.isOnline !== false).length;
  }, [nearbyProviders]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchHomeData(true)}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Top Bar with Active City/Zone Badge */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>
              Namaste{user?.name ? `, ${user.name.split(' ')[0]}` : ''} 👋
            </Text>
            <View style={styles.zoneBadge}>
              <Ionicons name="location" size={14} color={COLORS.primary} />
              <Text style={styles.zoneBadgeText} numberOfLines={1}>
                {activeZone ? `${activeZone.city}, ${activeZone.state}` : locationLabel}
              </Text>
              <View style={styles.liveDot} />
            </View>
          </View>

          <Pressable
            style={styles.bookingsShortcut}
            onPress={() => router.push('/(tabs)/bookings')}
          >
            <Ionicons name="time-outline" size={20} color={COLORS.text} />
          </Pressable>
        </View>

        {/* Search Bar */}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={19} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search electrician, AC repair, plumber..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </Pressable>
          )}
        </View>

        {/* Nearby Verified Providers Banner */}
        <View style={styles.nearbyBanner}>
          <View style={styles.nearbyLeft}>
            <View style={styles.pulseDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.nearbyTitle}>
                {verifiedNearbyCount > 0
                  ? `${verifiedNearbyCount} Verified Pros Active Nearby`
                  : 'Verified Pros Ready in Bilaspur'}
              </Text>
              <Text style={styles.nearbySub}>
                Instant arrival in ~20–30 mins or schedule a slot
              </Text>
            </View>
          </View>
          <Ionicons name="shield-checkmark" size={22} color={COLORS.success} />
        </View>

        {errorMsg && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
            <Pressable onPress={() => fetchHomeData(false)}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        )}

        {/* 6 Launch Categories Grid */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Launch Categories</Text>
          {selectedCategoryId && (
            <Pressable onPress={() => setSelectedCategoryId(null)}>
              <Text style={styles.clearFilter}>Show All</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.categoryGrid}>
          {displayedCategories.map((cat) => {
            const isSelected = selectedCategoryId === cat.id;
            const isRealCategory = categories.some((c) => c.id === cat.id);
            const iconName = resolveCategoryIcon(cat.slug, cat.name);
            return (
              <Pressable
                key={cat.id}
                style={[styles.categoryCard, isSelected && styles.categoryCardActive]}
                onPress={() => {
                  if (!isRealCategory) return;
                  setSelectedCategoryId((prev) => (prev === cat.id ? null : cat.id));
                }}
              >
                <View
                  style={[
                    styles.categoryIconBox,
                    isSelected && styles.categoryIconBoxActive,
                  ]}
                >
                  <Ionicons
                    name={iconName}
                    size={22}
                    color={isSelected ? COLORS.white : COLORS.primary}
                  />
                </View>
                <Text
                  style={[
                    styles.categoryName,
                    isSelected && styles.categoryNameActive,
                  ]}
                  numberOfLines={2}
                >
                  {cat.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Popular Services List */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {selectedCategoryId
              ? `${categoryMap.get(selectedCategoryId)?.name || 'Category'} Services`
              : 'Popular Services'}
          </Text>
          <Text style={styles.countText}>{filteredServices.length} available</Text>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading Bilaspur services...</Text>
          </View>
        ) : filteredServices.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="search-outline" size={32} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>No matching services found</Text>
            <Text style={styles.emptySub}>
              Try clearing your search or selecting another category.
            </Text>
          </View>
        ) : (
          filteredServices.map((service) => {
            const cat = categoryMap.get(service.categoryId);
            const isFixed = service.pricingType === PricingType.FIXED;
            return (
              <Pressable
                key={service.id}
                style={({ pressed }) => [
                  styles.serviceCard,
                  pressed && { opacity: 0.92 },
                ]}
                onPress={() =>
                  router.push({
                    pathname: '/service/[id]',
                    params: {
                      id: service.id,
                      cityId: activeZone?.id || '',
                    },
                  })
                }
              >
                <View style={styles.serviceTopRow}>
                  <View style={{ flex: 1 }}>
                    {cat && (
                      <Text style={styles.serviceCatLabel}>{cat.name.toUpperCase()}</Text>
                    )}
                    <Text style={styles.serviceName}>{service.name}</Text>
                  </View>

                  <View
                    style={[
                      styles.pricingBadge,
                      isFixed ? styles.fixedBadge : styles.quoteBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.pricingBadgeText,
                        isFixed ? styles.fixedBadgeText : styles.quoteBadgeText,
                      ]}
                    >
                      {isFixed ? 'FIXED' : 'INSPECTION'}
                    </Text>
                  </View>
                </View>

                {!!service.description && (
                  <Text style={styles.serviceDesc} numberOfLines={2}>
                    {service.description}
                  </Text>
                )}

                <View style={styles.serviceFooter}>
                  <View>
                    <Text style={styles.priceValue}>
                      {isFixed
                        ? formatRupees(service.basePricePaise)
                        : `${formatRupees(service.inspectionFeePaise)} visit`}
                    </Text>
                    <Text style={styles.priceHint}>
                      {isFixed
                        ? `~${formatDuration(service.estimatedMinutes)}`
                        : '1-tap estimate after inspection'}
                    </Text>
                  </View>

                  <View style={styles.bookChip}>
                    <Text style={styles.bookChipText}>Book</Text>
                    <Ionicons name="arrow-forward" size={14} color={COLORS.white} />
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
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  greeting: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.text,
  },
  zoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    gap: 5,
    marginTop: 6,
  },
  zoneBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
    maxWidth: 220,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.success,
  },
  bookingsShortcut: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: COLORS.text,
  },
  nearbyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.successSoft,
    borderRadius: 14,
    padding: 12,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  nearbyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    paddingRight: 8,
  },
  pulseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.success,
  },
  nearbyTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#14532D',
  },
  nearbySub: {
    fontSize: 12,
    color: '#166534',
    marginTop: 1,
  },
  errorBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.dangerSoft,
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  retryText: {
    color: COLORS.danger,
    fontWeight: '800',
    fontSize: 13,
    marginLeft: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  clearFilter: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 20,
  },
  categoryCard: {
    width: '31%',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  categoryCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  categoryIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  categoryIconBoxActive: {
    backgroundColor: COLORS.primary,
  },
  categoryName: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  categoryNameActive: {
    color: COLORS.primaryDark,
  },
  centerBox: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  loadingText: {
    marginTop: 10,
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 10,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  serviceCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  serviceTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  serviceCatLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.6,
    marginBottom: 3,
  },
  serviceName: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  pricingBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  fixedBadge: {
    backgroundColor: COLORS.successSoft,
  },
  quoteBadge: {
    backgroundColor: COLORS.accentSoft,
  },
  pricingBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  fixedBadgeText: {
    color: COLORS.success,
  },
  quoteBadgeText: {
    color: '#0369A1',
  },
  serviceDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 6,
    lineHeight: 18,
  },
  serviceFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceMuted,
  },
  priceValue: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  priceHint: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  bookChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 5,
  },
  bookChipText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.white,
  },
});
