import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DIETARY_TYPES,
  formatPaiseToINR,
  type AdminDiningTableDto,
  type CloudinarySignatureDto,
  type DietaryType,
  type MenuCategoryDto,
  type MenuItemDto,
} from '@dineflow/shared';
import {
  Archive,
  Check,
  Copy,
  ExternalLink,
  FolderPlus,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { SiteHeader } from '@web/components/layout/SiteHeader.tsx';
import { DishArtwork } from '@web/components/menu/DishArtwork.tsx';
import { useAuth } from '@web/features/auth/context/AuthContext.tsx';
import { StaffWorkspaceNav } from '@web/features/operations/components/StaffWorkspaceNav.tsx';
import { apiRequest } from '@web/lib/api-client.ts';
import { getPublicAppOrigin } from '@web/lib/public-url.ts';

async function compressImageToDataUrl(file: File): Promise<{ filename: string; dataUrl: string }> {
  const readAsDataUrl = () =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });

  const rawDataUrl = await readAsDataUrl();
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return { filename: file.name, dataUrl: rawDataUrl };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const targetWidth = Math.max(1, Math.round(img.width * scale));
      const targetHeight = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ filename: file.name, dataUrl: rawDataUrl });
        return;
      }
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const outputMime = file.type === 'image/png' ? 'image/jpeg' : 'image/jpeg';
      const compressed = canvas.toDataURL(outputMime, 0.84);
      const safeBase = file.name.replace(/\.[^.]+$/, '') || 'dish';
      resolve({ filename: `${safeBase}.jpg`, dataUrl: compressed });
    };
    img.onerror = () => resolve({ filename: file.name, dataUrl: rawDataUrl });
    img.src = rawDataUrl;
  });
}

interface ItemFormState {
  id: string | null;
  categoryId: string;
  name: string;
  description: string;
  priceRupees: string;
  dietaryType: DietaryType;
  prepTimeMinutes: string;
  imageUrl: string;
  isAvailable: boolean;
  isFeatured: boolean;
}

const emptyItemForm = (defaultCategoryId = ''): ItemFormState => ({
  id: null,
  categoryId: defaultCategoryId,
  name: '',
  description: '',
  priceRupees: '',
  dietaryType: 'VEG',
  prepTimeMinutes: '15',
  imageUrl: '',
  isAvailable: true,
  isFeatured: false,
});

export function AdminMenuPage() {
  const qc = useQueryClient();
  const { idToken, activeMembership } = useAuth();
  const restaurantId = activeMembership?.restaurantId;

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [itemForm, setItemForm] = useState<ItemFormState>(() => emptyItemForm());
  const [formOpen, setFormOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const { data: categories = [], isLoading: catsLoading } = useQuery({
    queryKey: ['admin-categories', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    queryFn: () =>
      apiRequest<MenuCategoryDto[]>('/menu/admin/categories', {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: items = [], isLoading: itemsLoading } = useQuery({
    queryKey: ['admin-items', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    queryFn: () =>
      apiRequest<MenuItemDto[]>('/menu/admin/items', {
        token: idToken!,
        restaurantId,
      }),
  });

  const { data: diningTables = [] } = useQuery({
    queryKey: ['admin-tables', restaurantId],
    enabled: Boolean(idToken && restaurantId),
    queryFn: () =>
      apiRequest<AdminDiningTableDto[]>('/tables/admin', {
        token: idToken!,
        restaurantId,
      }),
  });

  const rotateTableTokenMut = useMutation({
    mutationFn: (tableId: string) =>
      apiRequest<AdminDiningTableDto>(`/tables/${tableId}/rotate-token`, {
        method: 'POST',
        token: idToken!,
        restaurantId,
      }),
    onSuccess: (updated) => {
      setFeedback(`QR token rotated for Table ${updated.tableNumber}.`);
      void qc.invalidateQueries({ queryKey: ['admin-tables', restaurantId] });
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Failed to rotate QR token'),
  });

  const invalidateMenu = () => {
    void qc.invalidateQueries({ queryKey: ['admin-categories', restaurantId] });
    void qc.invalidateQueries({ queryKey: ['admin-items', restaurantId] });
    void qc.invalidateQueries({ queryKey: ['public-categories'] });
    void qc.invalidateQueries({ queryKey: ['public-menu'] });
    void qc.invalidateQueries({ queryKey: ['public-items-home'] });
  };

  const createCategoryMut = useMutation({
    mutationFn: () =>
      apiRequest<MenuCategoryDto>('/menu/categories', {
        method: 'POST',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({
          name: newCategoryName,
          description: newCategoryDesc || undefined,
          sortOrder: categories.length + 1,
        }),
      }),
    onSuccess: () => {
      setNewCategoryName('');
      setNewCategoryDesc('');
      setFeedback('Category created.');
      invalidateMenu();
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Failed to add category'),
  });

  const deleteCategoryMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/menu/categories/${id}`, {
        method: 'DELETE',
        token: idToken!,
        restaurantId,
      }),
    onSuccess: () => {
      setFeedback('Category deleted.');
      invalidateMenu();
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Cannot delete category'),
  });

  const saveItemMut = useMutation({
    mutationFn: async (form: ItemFormState) => {
      const pricePaise = Math.round(Number(form.priceRupees) * 100);
      const payload = {
        categoryId: form.categoryId,
        name: form.name,
        description: form.description || undefined,
        pricePaise,
        dietaryType: form.dietaryType,
        prepTimeMinutes: Number(form.prepTimeMinutes) || 15,
        imageUrl: form.imageUrl.trim() ? form.imageUrl.trim() : null,
        isAvailable: form.isAvailable,
        isFeatured: form.isFeatured,
      };

      if (form.id) {
        return apiRequest<MenuItemDto>(`/menu/items/${form.id}`, {
          method: 'PATCH',
          token: idToken!,
          restaurantId,
          body: JSON.stringify(payload),
        });
      }

      return apiRequest<MenuItemDto>('/menu/items', {
        method: 'POST',
        token: idToken!,
        restaurantId,
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      setFormOpen(false);
      setItemForm(emptyItemForm(categories[0]?.id ?? ''));
      setFeedback('Menu item saved.');
      invalidateMenu();
    },
    onError: (err) => setFeedback(err instanceof Error ? err.message : 'Failed to save dish'),
  });

  const toggleAvailabilityMut = useMutation({
    mutationFn: ({ id, isAvailable }: { id: string; isAvailable: boolean }) =>
      apiRequest<MenuItemDto>(`/menu/items/${id}`, {
        method: 'PATCH',
        token: idToken!,
        restaurantId,
        body: JSON.stringify({ isAvailable }),
      }),
    onSuccess: () => {
      invalidateMenu();
    },
  });

  const archiveItemMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest<MenuItemDto>(`/menu/items/${id}`, {
        method: 'DELETE',
        token: idToken!,
        restaurantId,
      }),
    onSuccess: () => {
      setFeedback('Menu item archived.');
      invalidateMenu();
    },
  });

  const handleCloudinaryUpload = async (file: File) => {
    if (!idToken || !restaurantId) return;
    setUploadingImage(true);
    setFeedback(null);
    try {
      try {
        const sig = await apiRequest<CloudinarySignatureDto>('/menu/upload-signature', {
          method: 'POST',
          token: idToken,
          restaurantId,
        });

        const formData = new FormData();
        formData.append('file', file);
        formData.append('api_key', sig.apiKey);
        formData.append('timestamp', String(sig.timestamp));
        formData.append('signature', sig.signature);
        formData.append('folder', sig.folder);

        const uploadRes = await fetch(
          `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
          { method: 'POST', body: formData }
        );
        if (uploadRes.ok) {
          const uploaded = (await uploadRes.json()) as { secure_url: string };
          setItemForm((prev) => ({ ...prev, imageUrl: uploaded.secure_url }));
          setFeedback('Image uploaded to Cloudinary successfully.');
          setUploadingImage(false);
          return;
        }
      } catch {
        // Fallback to local server upload
      }

      const compressed = await compressImageToDataUrl(file);
      const res = await apiRequest<{ url: string }>('/menu/upload-local', {
        method: 'POST',
        token: idToken,
        restaurantId,
        body: JSON.stringify({ filename: compressed.filename, data: compressed.dataUrl }),
      });
      setItemForm((prev) => ({ ...prev, imageUrl: res.url }));
      setFeedback('Dish photo saved to database media storage for all web & mobile links.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImage(false);
    }
  };

  const openCreateForm = () => {
    setItemForm(emptyItemForm(categories[0]?.id ?? ''));
    setFormOpen(true);
  };

  const openEditForm = (item: MenuItemDto) => {
    setItemForm({
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      description: item.description ?? '',
      priceRupees: (item.pricePaise / 100).toFixed(2),
      dietaryType: item.dietaryType,
      prepTimeMinutes: String(item.prepTimeMinutes),
      imageUrl: item.imageUrl ?? '',
      isAvailable: item.isAvailable,
      isFeatured: item.isFeatured,
    });
    setFormOpen(true);
  };

  const activeItems = items.filter((i) => !i.isArchived);

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0F0B08] text-[#FAF4EA]">
      <SiteHeader restaurantName={activeMembership?.restaurantName ?? 'Royal Bistro'} />
      <StaffWorkspaceNav />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F28C28]">
              {activeMembership?.restaurantName} · {activeMembership?.role}
            </p>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-[#FAF4EA] sm:text-4xl">
              Menu &amp; Category Management
            </h1>
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#F28C28] px-5 py-2.5 text-sm font-semibold text-[#140D08] hover:bg-[#F59E0B] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Dish
          </button>
        </div>

        {feedback && (
          <div className="mt-6 flex items-center justify-between rounded-xl border border-[#F28C28]/40 bg-[#261A10] px-4 py-3 text-sm text-[#FAF4EA]">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs text-[#B8A898] hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Categories Panel */}
        <section className="mt-8 rounded-2xl border border-white/10 bg-[#1B1510]/85 p-6">
          <h2 className="font-serif text-2xl font-semibold text-[#FAF4EA]">Categories</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newCategoryName.trim()) createCategoryMut.mutate();
            }}
            className="mt-4 flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="text"
              required
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name (e.g. Tandoor Specials)"
              className="flex-1 rounded-xl border border-white/12 bg-[#120D0A] px-3.5 py-2 text-sm text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
            />
            <input
              type="text"
              value={newCategoryDesc}
              onChange={(e) => setNewCategoryDesc(e.target.value)}
              placeholder="Optional description"
              className="flex-1 rounded-xl border border-white/12 bg-[#120D0A] px-3.5 py-2 text-sm text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
            />
            <button
              type="submit"
              disabled={createCategoryMut.isPending}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2A2018] px-4 py-2 text-xs font-semibold text-[#F28C28] border border-[#F28C28]/40 hover:bg-[#F28C28] hover:text-[#140D08] transition-colors whitespace-nowrap"
            >
              <FolderPlus className="h-4 w-4" />
              Add Category
            </button>
          </form>

          {catsLoading ? (
            <p className="mt-4 text-xs text-[#B8A898]">Loading categories...</p>
          ) : (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#140F0B] px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-[#FAF4EA]">{cat.name}</p>
                    <p className="text-xs text-[#8D7D6D]">/{cat.slug}</p>
                  </div>
                  {activeMembership?.role !== 'MANAGER' && (
                    <button
                      type="button"
                      onClick={() => deleteCategoryMut.mutate(cat.id)}
                      aria-label={`Delete ${cat.name}`}
                      className="rounded-lg p-2 text-[#B8A898] hover:bg-red-500/10 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Dish Create/Edit Modal */}
        {formOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveItemMut.mutate(itemForm);
              }}
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#19130F] p-6 space-y-4"
            >
              <h2 className="font-serif text-3xl font-semibold text-[#FAF4EA]">
                {itemForm.id ? 'Edit Dish' : 'Add New Dish'}
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#D4C3B0]">Dish Name</label>
                  <input
                    type="text"
                    required
                    value={itemForm.name}
                    onChange={(e) => setItemForm((p) => ({ ...p, name: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#D4C3B0]">Category</label>
                  <select
                    required
                    value={itemForm.categoryId}
                    onChange={(e) => setItemForm((p) => ({ ...p, categoryId: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#D4C3B0]">Dietary Type</label>
                  <select
                    value={itemForm.dietaryType}
                    onChange={(e) =>
                      setItemForm((p) => ({ ...p, dietaryType: e.target.value as DietaryType }))
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA]"
                  >
                    {DIETARY_TYPES.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#D4C3B0]">Price (INR ₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={itemForm.priceRupees}
                    onChange={(e) => setItemForm((p) => ({ ...p, priceRupees: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-sm tabular-nums text-[#FAF4EA]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#D4C3B0]">Prep Time (minutes)</label>
                  <input
                    type="number"
                    min="1"
                    max="180"
                    required
                    value={itemForm.prepTimeMinutes}
                    onChange={(e) =>
                      setItemForm((p) => ({ ...p, prepTimeMinutes: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-sm tabular-nums text-[#FAF4EA]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#D4C3B0]">Description</label>
                  <textarea
                    rows={3}
                    value={itemForm.description}
                    onChange={(e) => setItemForm((p) => ({ ...p, description: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#D4C3B0]">
                    Dish Image URL or Photo Upload
                  </label>
                  <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={itemForm.imageUrl}
                      onChange={(e) => setItemForm((p) => ({ ...p, imageUrl: e.target.value }))}
                      placeholder="https://... or /api/v1/menu/media/..."
                      className="min-h-[44px] flex-1 rounded-xl border border-white/12 bg-[#120D0A] px-3 py-2 text-sm text-[#FAF4EA]"
                    />
                    <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#241B15] px-4 py-2 text-xs font-medium text-[#FAF4EA] hover:border-[#F28C28] whitespace-nowrap">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingImage ? 'Uploading...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingImage}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleCloudinaryUpload(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {itemForm.imageUrl.trim() && (
                    <div className="mt-2 flex items-center gap-3 rounded-xl border border-white/10 bg-[#120D0A] p-2">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10">
                        <DishArtwork
                          name={itemForm.name || 'Dish Preview'}
                          categorySlug="starters"
                          dietaryType={itemForm.dietaryType}
                          imageUrl={itemForm.imageUrl}
                          className="h-full w-full"
                        />
                      </div>
                      <p className="min-w-0 flex-1 truncate text-xs text-[#B8A898]">
                        {itemForm.imageUrl}
                      </p>
                    </div>
                  )}
                </div>

                <label className="flex items-center gap-2 text-sm text-[#E7DCCD]">
                  <input
                    type="checkbox"
                    checked={itemForm.isAvailable}
                    onChange={(e) =>
                      setItemForm((p) => ({ ...p, isAvailable: e.target.checked }))
                    }
                  />
                  Available for ordering
                </label>

                <label className="flex items-center gap-2 text-sm text-[#E7DCCD]">
                  <input
                    type="checkbox"
                    checked={itemForm.isFeatured}
                    onChange={(e) =>
                      setItemForm((p) => ({ ...p, isFeatured: e.target.checked }))
                    }
                  />
                  Featured on Home
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-full border border-white/15 px-5 py-2 text-xs font-medium text-[#E7DCCD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveItemMut.isPending}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F28C28] px-5 py-2 text-xs font-semibold text-[#140D08]"
                >
                  <Check className="h-3.5 w-3.5" />
                  {saveItemMut.isPending ? 'Saving...' : 'Save Dish'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Dishes Table/Cards */}
        <section className="mt-8">
          <h2 className="font-serif text-2xl font-semibold text-[#FAF4EA]">
            Dishes ({activeItems.length})
          </h2>

          {itemsLoading ? (
            <p className="mt-4 text-sm text-[#B8A898]">Loading dishes...</p>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {activeItems.map((item) => (
                <div
                  key={item.id}
                  className="flex gap-4 rounded-2xl border border-white/10 bg-[#1B1510]/85 p-4"
                >
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-white/10">
                    <DishArtwork
                      name={item.name}
                      categorySlug={item.categorySlug}
                      dietaryType={item.dietaryType}
                      imageUrl={item.imageUrl}
                      className="h-full w-full"
                    />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs text-[#F28C28]">
                            {item.categoryName} · {item.dietaryType}
                          </p>
                          <h3 className="truncate font-serif text-xl font-semibold text-[#FAF4EA]">
                            {item.name}
                          </h3>
                        </div>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-[#FAF4EA]">
                          {formatPaiseToINR(item.pricePaise)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          toggleAvailabilityMut.mutate({
                            id: item.id,
                            isAvailable: !item.isAvailable,
                          })
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          item.isAvailable
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-red-500/30 bg-red-500/10 text-red-300'
                        }`}
                      >
                        {item.isAvailable ? 'Available' : 'Unavailable'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1 text-xs text-[#E7DCCD] hover:border-[#F28C28]"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>

                      {activeMembership?.role !== 'MANAGER' && (
                        <button
                          type="button"
                          onClick={() => archiveItemMut.mutate(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1 text-xs text-[#B8A898] hover:border-red-400/50 hover:text-red-300"
                        >
                          <Archive className="h-3 w-3" />
                          Archive
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Dining Table QR Ordering Links */}
        {diningTables.length > 0 && (
          <section className="mt-10 rounded-2xl border border-white/10 bg-[#1B1510]/85 p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[#F28C28]" />
              <h2 className="font-serif text-2xl font-semibold text-[#FAF4EA]">
                Dining Table QR Ordering Links
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#B8A898]">
              Open any table link to experience customer QR ordering or rotate a token to invalidate
              lost standees.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {diningTables.map((t) => {
                const path = `/r/${activeMembership?.restaurantSlug ?? 'royal-bistro'}/t/${t.qrToken}`;
                return (
                  <div
                    key={t.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#140F0B] p-4"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#FAF4EA]">
                        Table {t.tableNumber}
                        {t.label ? ` · ${t.label}` : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-[#8D7D6D]">
                        Seats up to {t.capacity} · {t.isActive ? 'Active' : 'Inactive'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={path}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F28C28] px-3 py-1.5 text-xs font-semibold text-[#140D08] hover:bg-[#F59E0B]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open QR Menu
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          const publicUrl = `${getPublicAppOrigin()}${path}`;
                          void navigator.clipboard?.writeText(publicUrl);
                          setFeedback(`Copied public QR link for Table ${t.tableNumber}.`);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-white/12 px-3 py-1.5 text-xs text-[#E7DCCD] hover:border-[#F28C28] whitespace-nowrap"
                      >
                        <Copy className="h-3 w-3" />
                        Copy Public Link
                      </button>
                      <button
                        type="button"
                        disabled={rotateTableTokenMut.isPending}
                        onClick={() => rotateTableTokenMut.mutate(t.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-[#B8A898] hover:border-[#F28C28] hover:text-[#FAF4EA]"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Rotate
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
