import { Edit3, Plus, Trash2 } from 'lucide-react';
import { LEVEL_LABELS } from '../../../lib/api';
import type { ActivityLevel, SkpiCategory, SkpiPointRule } from '../../../types/skpi';

interface PengaturanPoinSectionProps {
  categories: SkpiCategory[];
  ruleCategoryFilter: string;
  onRuleCategoryFilterChange: (val: string) => void;
  ruleLevelFilter: 'all' | ActivityLevel;
  onRuleLevelFilterChange: (val: 'all' | ActivityLevel) => void;
  filteredRules: SkpiPointRule[];
  onOpenRuleModal: (rule?: SkpiPointRule) => void;
  onDeleteRule: (rule: SkpiPointRule) => void;
}

export function PengaturanPoinSection({
  categories,
  ruleCategoryFilter,
  onRuleCategoryFilterChange,
  ruleLevelFilter,
  onRuleLevelFilterChange,
  filteredRules,
  onOpenRuleModal,
  onDeleteRule,
}: PengaturanPoinSectionProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Pengaturan Aturan Poin SKPI</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Atur bobot poin berdasarkan kategori, tingkat kegiatan, jenis prestasi, dan ketentuan penilaian.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenRuleModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Tambah Aturan Poin
        </button>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
          <select
            value={ruleCategoryFilter}
            onChange={(e) => onRuleCategoryFilterChange(e.target.value)}
            className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={ruleLevelFilter}
            onChange={(e) => onRuleLevelFilterChange(e.target.value as 'all' | ActivityLevel)}
            className="px-3 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Semua Tingkat</option>
            <option value="universitas">Universitas</option>
            <option value="regional">Regional</option>
            <option value="nasional">Nasional</option>
            <option value="internasional">Internasional</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4">Tingkat</th>
                <th className="py-3 px-4">Jenis Prestasi / Peran</th>
                <th className="py-3 px-4">Ketentuan Penilaian</th>
                <th className="py-3 px-4 text-right">Poin</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredRules.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">{rule.category_name}</td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{LEVEL_LABELS[rule.level]}</td>
                  <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">{rule.achievement_type}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-sm">{rule.criteria_notes || '-'}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-blue-800 dark:text-blue-400">
                    {rule.base_points}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    <span className={rule.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                      {rule.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenRuleModal(rule)}
                        title="Ubah Aturan"
                        className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-md"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRule(rule)}
                        title="Hapus Aturan"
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
