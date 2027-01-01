import { Edit3, Plus, Trash2 } from 'lucide-react';
import type { SkpiCategory } from '../../../types/skpi';

interface KategoriAktivitasSectionProps {
  categories: SkpiCategory[];
  onOpenCategoryModal: (cat?: SkpiCategory) => void;
  onDeleteCategory: (cat: SkpiCategory) => void;
}

export function KategoriAktivitasSection({
  categories,
  onOpenCategoryModal,
  onDeleteCategory,
}: KategoriAktivitasSectionProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Kategori Aktivitas SKPI</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Kelola kategori kegiatan yang tersedia pada formulir pengajuan mahasiswa.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenCategoryModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Tambah Kategori
        </button>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 px-4">Urutan</th>
                <th className="py-3 px-4">Kode</th>
                <th className="py-3 px-4">Nama Kategori</th>
                <th className="py-3 px-4">Deskripsi</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">{cat.sort_order}</td>
                  <td className="py-3 px-4 font-mono font-semibold text-blue-800 dark:text-blue-400">{cat.code}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">{cat.name}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-md">{cat.description}</td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    <span className={cat.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                      {cat.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenCategoryModal(cat)}
                        title="Ubah Kategori"
                        className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCategory(cat)}
                        title="Hapus Kategori"
                        className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
