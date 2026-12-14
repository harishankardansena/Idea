import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Layers,
  Loader2,
  MapPin,
  Percent,
  Plus,
  Wrench,
} from 'lucide-react';
import { PLATFORM_CONSTANTS, PricingType } from '@chs/shared';
import { api, ApiError } from '@/lib/api';
import { formatInrFromPaise, normalizeList } from '@/lib/format';
import { AdminCategory, AdminService, AdminZone } from '@/types/admin';
import { Badge, PricingTypeBadge } from '@/components/StatusBadge';
import { Modal } from '@/components/Modal';

type CatalogTab = 'zones' | 'categories' | 'services';

const CG_CITY_PRESETS = [
  { name: 'Bilaspur Urban Cluster', city: 'Bilaspur', lat: 22.0797, lng: 82.1409, radius: 12 },
  { name: 'Raipur Metro Cluster', city: 'Raipur', lat: 21.2514, lng: 81.6296, radius: 15 },
  { name: 'Durg-Bhilai Twin City', city: 'Durg-Bhilai', lat: 21.1938, lng: 81.3509, radius: 15 },
  { name: 'Korba Industrial Cluster', city: 'Korba', lat: 22.3595, lng: 82.7501, radius: 12 },
  { name: 'Raigarh City Cluster', city: 'Raigarh', lat: 21.8974, lng: 83.395, radius: 10 },
];

export function ZonesCategoriesPage() {
  const [activeTab, setActiveTab] = useState<CatalogTab>('zones');
  const [zones, setZones] = useState<AdminZone[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [services, setServices] = useState<AdminService[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Zone modal state
  const [zoneModalOpen, setZoneModalOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<AdminZone | null>(null);
  const [zoneForm, setZoneForm] = useState({
    name: '',
    city: '',
    state: 'Chhattisgarh',
    centerLat: '21.2514',
    centerLng: '81.6296',
    defaultRadiusKm: '12',
    isActive: false,
  });

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<AdminCategory | null>(null);
  const [catForm, setCatForm] = useState({
    name: '',
    slug: '',
    icon: '',
    commissionPercent: String(PLATFORM_CONSTANTS.DEFAULT_COMMISSION_PERCENT),
    sortOrder: '0',
    isActive: true,
  });

  // Service modal state
  const [svcModalOpen, setSvcModalOpen] = useState(false);
  const [editingSvc, setEditingSvc] = useState<AdminService | null>(null);
  const [svcForm, setSvcForm] = useState({
    categoryId: '',
    name: '',
    description: '',
    pricingType: PricingType.FIXED,
    basePriceInr: '299',
    inspectionFeeInr: '99',
    estimatedMinutes: '60',
    isActive: true,
  });

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [zRes, cRes, sRes] = await Promise.all([
        api.get<AdminZone[] | { items: AdminZone[] }>('/admin/zones'),
        api
          .get<AdminCategory[] | { items: AdminCategory[] }>('/admin/categories')
          .catch(() => api.get<AdminCategory[]>('/services/categories')),
        api
          .get<AdminService[] | { items: AdminService[] }>('/admin/services')
          .catch(() => api.get<AdminService[]>('/services')),
      ]);

      setZones(normalizeList(zRes));
      setCategories(normalizeList(cRes));
      setServices(normalizeList(sRes));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load zones and catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // --- Zone Actions ---
  function openNewZoneModal() {
    setEditingZone(null);
    setModalError(null);
    setZoneForm({
      name: '',
      city: '',
      state: 'Chhattisgarh',
      centerLat: '21.2514',
      centerLng: '81.6296',
      defaultRadiusKm: '12',
      isActive: false,
    });
    setZoneModalOpen(true);
  }

  function openEditZoneModal(zone: AdminZone) {
    setEditingZone(zone);
    setModalError(null);
    setZoneForm({
      name: zone.name,
      city: zone.city,
      state: zone.state,
      centerLat: String(zone.centerLat),
      centerLng: String(zone.centerLng),
      defaultRadiusKm: String(zone.defaultRadiusKm),
      isActive: zone.isActive,
    });
    setZoneModalOpen(true);
  }

  async function handleSaveZone(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setSaving(true);
    try {
      const payload = {
        name: zoneForm.name.trim(),
        city: zoneForm.city.trim(),
        state: zoneForm.state.trim() || 'Chhattisgarh',
        centerLat: Number(zoneForm.centerLat),
        centerLng: Number(zoneForm.centerLng),
        defaultRadiusKm: Number(zoneForm.defaultRadiusKm),
        isActive: zoneForm.isActive,
      };
      if (editingZone) {
        await api.patch(`/admin/zones/${editingZone.id}`, payload);
      } else {
        await api.post('/admin/zones', payload);
      }
      setZoneModalOpen(false);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Failed to save service zone.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleZoneActive(zone: AdminZone) {
    try {
      await api.patch(`/admin/zones/${zone.id}`, { isActive: !zone.isActive });
      setZones((prev) =>
        prev.map((z) => (z.id === zone.id ? { ...z, isActive: !z.isActive } : z))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to toggle zone status.');
    }
  }

  // --- Category Actions ---
  function openNewCategoryModal() {
    setEditingCat(null);
    setModalError(null);
    setCatForm({
      name: '',
      slug: '',
      icon: '',
      commissionPercent: String(PLATFORM_CONSTANTS.DEFAULT_COMMISSION_PERCENT),
      sortOrder: String(categories.length),
      isActive: true,
    });
    setCatModalOpen(true);
  }

  function openEditCategoryModal(cat: AdminCategory) {
    setEditingCat(cat);
    setModalError(null);
    setCatForm({
      name: cat.name,
      slug: cat.slug,
      icon: cat.icon || '',
      commissionPercent: String(cat.commissionPercent),
      sortOrder: String(cat.sortOrder ?? 0),
      isActive: cat.isActive,
    });
    setCatModalOpen(true);
  }

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setSaving(true);
    try {
      const slug =
        catForm.slug.trim() ||
        catForm.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');

      const payload = {
        name: catForm.name.trim(),
        slug,
        icon: catForm.icon.trim() || null,
        commissionPercent: Number(catForm.commissionPercent),
        sortOrder: Number(catForm.sortOrder) || 0,
        isActive: catForm.isActive,
      };
      if (editingCat) {
        await api.patch(`/admin/categories/${editingCat.id}`, payload);
      } else {
        await api.post('/admin/categories', payload);
      }
      setCatModalOpen(false);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Failed to save category.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategoryActive(cat: AdminCategory) {
    try {
      await api.patch(`/admin/categories/${cat.id}`, { isActive: !cat.isActive });
      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? { ...c, isActive: !c.isActive } : c))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to toggle category.');
    }
  }

  // --- Service Actions ---
  function openNewServiceModal() {
    setEditingSvc(null);
    setModalError(null);
    setSvcForm({
      categoryId: categories[0]?.id || '',
      name: '',
      description: '',
      pricingType: PricingType.FIXED,
      basePriceInr: '299',
      inspectionFeeInr: '99',
      estimatedMinutes: '60',
      isActive: true,
    });
    setSvcModalOpen(true);
  }

  function openEditServiceModal(svc: AdminService) {
    setEditingSvc(svc);
    setModalError(null);
    setSvcForm({
      categoryId: svc.categoryId,
      name: svc.name,
      description: svc.description || '',
      pricingType: svc.pricingType,
      basePriceInr: String((svc.basePricePaise || 0) / 100),
      inspectionFeeInr: String((svc.inspectionFeePaise || 0) / 100),
      estimatedMinutes: String(svc.estimatedMinutes || 60),
      isActive: svc.isActive,
    });
    setSvcModalOpen(true);
  }

  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setSaving(true);
    try {
      const payload = {
        categoryId: svcForm.categoryId,
        name: svcForm.name.trim(),
        description: svcForm.description.trim() || null,
        pricingType: svcForm.pricingType,
        basePricePaise: Math.round(Number(svcForm.basePriceInr || 0) * 100),
        inspectionFeePaise: Math.round(Number(svcForm.inspectionFeeInr || 0) * 100),
        estimatedMinutes: Math.max(15, Number(svcForm.estimatedMinutes) || 60),
        isActive: svcForm.isActive,
      };
      if (editingSvc) {
        await api.patch(`/admin/services/${editingSvc.id}`, payload);
      } else {
        await api.post('/admin/services', payload);
      }
      setSvcModalOpen(false);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Failed to save service.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleServiceActive(svc: AdminService) {
    try {
      await api.patch(`/admin/services/${svc.id}`, { isActive: !svc.isActive });
      setServices((prev) =>
        prev.map((s) => (s.id === svc.id ? { ...s, isActive: !s.isActive } : s))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to toggle service.');
    }
  }

  const visibleServices = services.filter(
    (s) => categoryFilter === 'ALL' || s.categoryId === categoryFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Service Zones, Categories & Pricing
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Control city rollouts (Bilaspur pilot + Chhattisgarh expansion), category commissions, and fixed/inspection services.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (activeTab === 'zones') openNewZoneModal();
            else if (activeTab === 'categories') openNewCategoryModal();
            else openNewServiceModal();
          }}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          {activeTab === 'zones'
            ? 'Add City Zone'
            : activeTab === 'categories'
              ? 'Add Category'
              : 'Add Service'}
        </button>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
        <button
          type="button"
          onClick={() => setActiveTab('zones')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'zones'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <MapPin className="h-3.5 w-3.5" />
          Service Zones ({zones.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'categories'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Percent className="h-3.5 w-3.5" />
          Categories & Commissions ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('services')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'services'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Wrench className="h-3.5 w-3.5" />
          Services Catalog ({services.length})
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white py-16 text-center text-slate-500">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-indigo-600" />
          <p className="mt-2 text-xs">Loading configuration…</p>
        </div>
      ) : (
        <>
          {/* ZONES TAB */}
          {activeTab === 'zones' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {zones.map((zone) => {
                const isBilaspur = zone.city.toLowerCase() === 'bilaspur';
                return (
                  <div
                    key={zone.id}
                    className={`rounded-xl border bg-white p-5 shadow-sm ${
                      zone.isActive ? 'border-emerald-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">{zone.city}</h3>
                          {isBilaspur && <Badge variant="indigo">Pilot</Badge>}
                        </div>
                        <p className="text-xs text-slate-500">
                          {zone.name} • {zone.state}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleZoneActive(zone)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          zone.isActive ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                        aria-label={`Toggle ${zone.city}`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                            zone.isActive ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                      <div>
                        <span className="text-slate-400">Coordinates</span>
                        <p className="font-mono font-medium text-slate-700">
                          {zone.centerLat.toFixed(4)}, {zone.centerLng.toFixed(4)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Default Radius</span>
                        <p className="font-semibold text-slate-700">
                          {zone.defaultRadiusKm} km
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <Badge variant={zone.isActive ? 'emerald' : 'slate'}>
                        {zone.isActive ? 'Active for Bookings' : 'Inactive / Planned'}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => openEditZoneModal(zone)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })}

              {zones.length === 0 && (
                <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
                  No service zones found. Add Bilaspur or Raipur to begin.
                </div>
              )}
            </div>
          )}

          {/* CATEGORIES TAB */}
          {activeTab === 'categories' && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Category</th>
                      <th className="px-5 py-3.5">Slug</th>
                      <th className="px-5 py-3.5">Platform Commission</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {categories.map((cat) => (
                      <tr key={cat.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          <div className="flex items-center gap-2">
                            <Layers className="h-4 w-4 text-indigo-500" />
                            {cat.name}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                          {cat.slug}
                        </td>
                        <td className="px-5 py-3.5">
                          <Badge variant="indigo">{cat.commissionPercent}%</Badge>
                        </td>
                        <td className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => toggleCategoryActive(cat)}
                            className="cursor-pointer"
                          >
                            <Badge variant={cat.isActive ? 'emerald' : 'slate'}>
                              {cat.isActive ? 'Active' : 'Disabled'}
                            </Badge>
                          </button>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openEditCategoryModal(cat)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Configure
                          </button>
                        </td>
                      </tr>
                    ))}
                    {categories.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-5 py-10 text-center text-slate-500">
                          No service categories configured yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SERVICES TAB */}
          {activeTab === 'services' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <label htmlFor="svc-cat-filter" className="text-xs font-semibold text-slate-600">
                  Filter by Category:
                </label>
                <select
                  id="svc-cat-filter"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3.5">Service</th>
                        <th className="px-5 py-3.5">Category</th>
                        <th className="px-5 py-3.5">Pricing Mode</th>
                        <th className="px-5 py-3.5">Fixed / Inspection Fee</th>
                        <th className="px-5 py-3.5">Est. Time</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {visibleServices.map((svc) => {
                        const categoryName =
                          svc.category?.name ||
                          categories.find((c) => c.id === svc.categoryId)?.name ||
                          '—';
                        return (
                          <tr key={svc.id} className="hover:bg-slate-50">
                            <td className="px-5 py-3.5">
                              <div className="font-semibold text-slate-900">{svc.name}</div>
                              {svc.description && (
                                <p className="max-w-xs truncate text-xs text-slate-500">
                                  {svc.description}
                                </p>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-xs text-slate-700">
                              {categoryName}
                            </td>
                            <td className="px-5 py-3.5">
                              <PricingTypeBadge type={svc.pricingType} />
                            </td>
                            <td className="px-5 py-3.5 font-semibold text-slate-900">
                              {svc.pricingType === PricingType.FIXED ? (
                                <span>
                                  {formatInrFromPaise(svc.basePricePaise)}{' '}
                                  <span className="text-xs font-normal text-slate-500">
                                    fixed
                                  </span>
                                </span>
                              ) : (
                                <span>
                                  {formatInrFromPaise(svc.inspectionFeePaise)}{' '}
                                  <span className="text-xs font-normal text-slate-500">
                                    inspection fee
                                  </span>
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-xs text-slate-600">
                              {svc.estimatedMinutes} mins
                            </td>
                            <td className="px-5 py-3.5">
                              <button
                                type="button"
                                onClick={() => toggleServiceActive(svc)}
                                className="cursor-pointer"
                              >
                                <Badge variant={svc.isActive ? 'emerald' : 'slate'}>
                                  {svc.isActive ? 'Active' : 'Inactive'}
                                </Badge>
                              </button>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => openEditServiceModal(svc)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {visibleServices.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                            No services found in this category.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ZONE MODAL */}
      <Modal
        isOpen={zoneModalOpen}
        onClose={() => setZoneModalOpen(false)}
        title={editingZone ? `Edit Zone: ${editingZone.city}` : 'Add Expansion Service Zone'}
        subtitle="Configure city geofence center & activation status."
      >
        <form onSubmit={handleSaveZone} className="space-y-4">
          {modalError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {modalError}
            </div>
          )}

          {!editingZone && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-600">
                Chhattisgarh Rollout Quick Presets:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CG_CITY_PRESETS.map((preset) => (
                  <button
                    key={preset.city}
                    type="button"
                    onClick={() =>
                      setZoneForm((f) => ({
                        ...f,
                        name: preset.name,
                        city: preset.city,
                        centerLat: String(preset.lat),
                        centerLng: String(preset.lng),
                        defaultRadiusKm: String(preset.radius),
                      }))
                    }
                    className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                  >
                    + {preset.city}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">City Name</label>
              <input
                required
                value={zoneForm.city}
                onChange={(e) => setZoneForm({ ...zoneForm, city: e.target.value })}
                placeholder="e.g. Raipur"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Cluster Name</label>
              <input
                required
                value={zoneForm.name}
                onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })}
                placeholder="e.g. Raipur Metro Cluster"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Center Latitude</label>
              <input
                required
                type="number"
                step="any"
                value={zoneForm.centerLat}
                onChange={(e) => setZoneForm({ ...zoneForm, centerLat: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Center Longitude</label>
              <input
                required
                type="number"
                step="any"
                value={zoneForm.centerLng}
                onChange={(e) => setZoneForm({ ...zoneForm, centerLng: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Default Radius (km)
              </label>
              <input
                required
                type="number"
                min="1"
                max="100"
                value={zoneForm.defaultRadiusKm}
                onChange={(e) => setZoneForm({ ...zoneForm, defaultRadiusKm: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">State</label>
              <input
                required
                value={zoneForm.state}
                onChange={(e) => setZoneForm({ ...zoneForm, state: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={zoneForm.isActive}
              onChange={(e) => setZoneForm({ ...zoneForm, isActive: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Activate zone immediately for customer bookings
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setZoneModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save Zone
            </button>
          </div>
        </form>
      </Modal>

      {/* CATEGORY MODAL */}
      <Modal
        isOpen={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? `Edit Category: ${editingCat.name}` : 'Add Service Category'}
        subtitle="Configure platform commission % and visibility."
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          {modalError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {modalError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Category Name</label>
              <input
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                placeholder="e.g. Electrician"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Slug</label>
              <input
                value={catForm.slug}
                onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })}
                placeholder="auto-generated if empty"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Commission Percentage (%)
              </label>
              <input
                required
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={catForm.commissionPercent}
                onChange={(e) => setCatForm({ ...catForm, commissionPercent: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Sort Order</label>
              <input
                type="number"
                value={catForm.sortOrder}
                onChange={(e) => setCatForm({ ...catForm, sortOrder: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={catForm.isActive}
              onChange={(e) => setCatForm({ ...catForm, isActive: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Category active in customer discovery
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save Category
            </button>
          </div>
        </form>
      </Modal>

      {/* SERVICE MODAL */}
      <Modal
        isOpen={svcModalOpen}
        onClose={() => setSvcModalOpen(false)}
        title={editingSvc ? `Edit Service: ${editingSvc.name}` : 'Add Service Definition'}
        subtitle="Set Fixed Price vs Quotation Inspection Fee in INR."
      >
        <form onSubmit={handleSaveService} className="space-y-4">
          {modalError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {modalError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Category</label>
              <select
                required
                value={svcForm.categoryId}
                onChange={(e) => setSvcForm({ ...svcForm, categoryId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Pricing Type</label>
              <select
                value={svcForm.pricingType}
                onChange={(e) =>
                  setSvcForm({ ...svcForm, pricingType: e.target.value as PricingType })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={PricingType.FIXED}>FIXED (Standardized Price)</option>
                <option value={PricingType.QUOTATION}>QUOTATION (Inspection + Estimate)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Service Name</label>
              <input
                required
                value={svcForm.name}
                onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
                placeholder="e.g. Split AC Foam Jet Servicing"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Base Fixed Price (₹ INR)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={svcForm.basePriceInr}
                onChange={(e) => setSvcForm({ ...svcForm, basePriceInr: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Inspection / Visit Fee (₹ INR)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={svcForm.inspectionFeeInr}
                onChange={(e) => setSvcForm({ ...svcForm, inspectionFeeInr: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Estimated Duration (Minutes)
              </label>
              <input
                type="number"
                min="15"
                value={svcForm.estimatedMinutes}
                onChange={(e) => setSvcForm({ ...svcForm, estimatedMinutes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Description</label>
              <textarea
                rows={2}
                value={svcForm.description}
                onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })}
                placeholder="Scope of work included..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={svcForm.isActive}
              onChange={(e) => setSvcForm({ ...svcForm, isActive: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Service active for booking
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSvcModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save Service
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
