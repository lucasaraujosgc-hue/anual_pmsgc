import React, { useMemo, useState } from 'react';
import { Search, Filter, Save, RotateCcw, Copy, Layers, Eraser } from 'lucide-react';
import { Post } from '../types';
import { TOPICS } from '../constants';

type Status = 'green' | 'yellow' | 'red';
type Draft = { semaforoInicial?: Status | null; semaforoGeral?: Status };

export type BulkUpdate = { id: string; semaforoInicial?: Status | null; semaforoGeral?: Status };

interface BatchStatusPanelProps {
  posts: Post[];
  currentUser: string;
  onBulkStatus: (updates: BulkUpdate[], editor: string) => Promise<boolean | void>;
}

const COLORS: { id: Status; label: string; dot: string; active: string }[] = [
  { id: 'green', label: 'Verde', dot: 'bg-emerald-500', active: 'border-emerald-500 bg-emerald-500/20 text-emerald-300' },
  { id: 'yellow', label: 'Amarelo', dot: 'bg-amber-500', active: 'border-amber-500 bg-amber-500/20 text-amber-300' },
  { id: 'red', label: 'Vermelho', dot: 'bg-red-500', active: 'border-red-500 bg-red-500/20 text-red-300' },
];

// Seletor compacto de cor (3 bolinhas)
const ColorPicker = ({ value, onChange, allowClear, changed }: { value?: Status | null; onChange: (s: Status | null) => void; allowClear?: boolean; changed?: boolean }) => (
  <div className={`inline-flex items-center gap-1 p-1 rounded-xl border ${changed ? 'border-blue-500/60 bg-blue-500/5' : 'border-slate-800 bg-slate-950'}`}>
    {COLORS.map(c => (
      <button
        key={c.id}
        type="button"
        title={c.label}
        onClick={() => onChange(c.id)}
        className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center transition-all ${value === c.id ? c.active : 'border-transparent hover:border-slate-700'}`}
      >
        <span className={`w-3.5 h-3.5 rounded-full ${c.dot} ${value === c.id ? '' : 'opacity-30'}`} />
      </button>
    ))}
    {allowClear && (
      <button type="button" title="Sem parâmetro" onClick={() => onChange(null)} className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center text-slate-500 hover:text-white transition-all ${value === null ? 'border-slate-600 bg-slate-800' : 'border-transparent hover:border-slate-700'}`}>
        <Eraser size={12} />
      </button>
    )}
  </div>
);

export const BatchStatusPanel: React.FC<BatchStatusPanelProps> = ({ posts, currentUser, onBulkStatus }) => {
  const [filterTopic, setFilterTopic] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);

  const visible = useMemo(() => posts
    .filter(p => filterTopic === 'all' || p.topicId === filterTopic)
    .filter(p => !search || (p.indicatorName || p.chartConfig.title || '').toLowerCase().includes(search.toLowerCase())),
  [posts, filterTopic, search]);

  const getInicial = (p: Post): Status | null | undefined => (drafts[p.id] && 'semaforoInicial' in drafts[p.id]) ? drafts[p.id].semaforoInicial : p.semaforoInicial;
  const getAtual = (p: Post): Status => drafts[p.id]?.semaforoGeral || p.semaforoGeral || 'green';

  const setDraft = (id: string, patch: Draft) => setDrafts(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  // Remove do rascunho o que voltou a ser igual ao salvo
  const pendingUpdates: BulkUpdate[] = useMemo(() => Object.entries(drafts).map(([id, d]) => {
    const post = posts.find(p => p.id === id);
    if (!post) return null;
    const u: BulkUpdate = { id };
    if ('semaforoInicial' in d && (d.semaforoInicial ?? undefined) !== (post.semaforoInicial ?? undefined)) u.semaforoInicial = d.semaforoInicial ?? null;
    if (d.semaforoGeral && d.semaforoGeral !== (post.semaforoGeral || 'green')) u.semaforoGeral = d.semaforoGeral;
    return ('semaforoInicial' in u || u.semaforoGeral) ? u : null;
  }).filter(Boolean) as BulkUpdate[], [drafts, posts]);

  const targets = selected.length > 0 ? selected : [];
  const applyToSelected = (patch: (p: Post) => Draft) => {
    targets.forEach(id => { const p = posts.find(x => x.id === id); if (p) setDraft(id, patch(p)); });
  };

  const allVisibleSelected = visible.length > 0 && visible.every(p => selected.includes(p.id));

  const save = async () => {
    if (pendingUpdates.length === 0) return;
    setSaving(true);
    const ok = await onBulkStatus(pendingUpdates, currentUser);
    setSaving(false);
    if (ok === false) { alert('Erro ao salvar o lote. Tente novamente.'); return; }
    alert(`${pendingUpdates.length} indicador(es) atualizado(s) com sucesso.`);
    setDrafts({});
    setSelected([]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-4 px-4">
        <div>
          <h3 className="text-2xl font-black text-white flex items-center gap-2"><Layers className="text-emerald-500" /> Lançamento em Lote</h3>
          <p className="text-xs text-slate-500 font-bold uppercase tracking-widest mt-1">Defina a cor com que cada indicador iniciou (parâmetro) e o status atual</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar indicador..." className="w-56 bg-slate-900 text-white text-xs font-bold pl-10 pr-4 py-2.5 rounded-xl border border-slate-700 focus:border-emerald-500 outline-none" />
          </div>
          <div className="relative">
            <select value={filterTopic} onChange={e => setFilterTopic(e.target.value)} className="appearance-none bg-slate-900 text-white text-xs font-bold uppercase pl-10 pr-8 py-2.5 rounded-xl border border-slate-700 focus:border-emerald-500 outline-none cursor-pointer">
              <option value="all">Todas as Áreas</option>
              {TOPICS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
          </div>
        </div>
      </div>

      {/* Barra de ações em lote */}
      <div className="mx-4 p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-col xl:flex-row xl:items-center gap-4 sticky top-0 z-10 backdrop-blur">
        <span className="text-xs font-black uppercase text-slate-300 shrink-0">{selected.length} selecionado(s)</span>
        <div className={`flex flex-wrap items-center gap-4 ${selected.length === 0 ? 'opacity-40 pointer-events-none' : ''}`}>
          <div className="flex items-center gap-2">
            <span className="text-[0.625rem] font-black uppercase text-slate-500">Status inicial:</span>
            <ColorPicker allowClear value={undefined} onChange={s => applyToSelected(() => ({ semaforoInicial: s }))} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[0.625rem] font-black uppercase text-slate-500">Status atual:</span>
            <ColorPicker value={undefined} onChange={s => s && applyToSelected(() => ({ semaforoGeral: s }))} />
          </div>
          <button type="button" onClick={() => applyToSelected(p => ({ semaforoInicial: getAtual(p) }))} className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-700 text-[0.625rem] font-black uppercase text-slate-300 hover:text-white hover:border-emerald-500 transition-all">
            <Copy size={12} /> Copiar atual → inicial
          </button>
        </div>
        <div className="xl:ml-auto flex items-center gap-2">
          <button type="button" disabled={Object.keys(drafts).length === 0} onClick={() => setDrafts({})} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-black uppercase hover:bg-slate-700 disabled:opacity-40">
            <RotateCcw size={14} /> Descartar
          </button>
          <button type="button" disabled={pendingUpdates.length === 0 || saving} onClick={save} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black uppercase hover:bg-emerald-500 disabled:opacity-40 shadow-lg shadow-emerald-900/40">
            <Save size={14} /> {saving ? 'Salvando...' : `Salvar (${pendingUpdates.length})`}
          </button>
        </div>
      </div>

      <div className="mx-4 bg-slate-900/30 border border-slate-800 rounded-2xl overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900/80 text-slate-500 uppercase font-black tracking-widest border-b border-slate-800">
            <tr>
              <th className="p-4 w-10">
                <input type="checkbox" checked={allVisibleSelected} onChange={e => setSelected(prev => e.target.checked ? Array.from(new Set([...prev, ...visible.map(p => p.id)])) : prev.filter(id => !visible.some(p => p.id === id)))} className="w-4 h-4 accent-emerald-500 cursor-pointer" />
              </th>
              <th className="p-4">Indicador</th>
              <th className="p-4 hidden md:table-cell">Área</th>
              <th className="p-4 text-center">Status Inicial (parâmetro)</th>
              <th className="p-4 text-center">Status Atual</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/40">
            {visible.map(p => {
              const inicial = getInicial(p);
              const atual = getAtual(p);
              const changedIni = (inicial ?? undefined) !== (p.semaforoInicial ?? undefined);
              const changedAtual = atual !== (p.semaforoGeral || 'green');
              return (
                <tr key={p.id} className={`hover:bg-slate-800/20 ${selected.includes(p.id) ? 'bg-emerald-500/5' : ''}`}>
                  <td className="p-4">
                    <input type="checkbox" checked={selected.includes(p.id)} onChange={e => setSelected(prev => e.target.checked ? [...prev, p.id] : prev.filter(id => id !== p.id))} className="w-4 h-4 accent-emerald-500 cursor-pointer" />
                  </td>
                  <td className="p-4 font-bold text-slate-100">{p.indicatorName || p.chartConfig.title}</td>
                  <td className="p-4 text-slate-500 font-bold uppercase text-[0.625rem] hidden md:table-cell">{TOPICS.find(t => t.id === p.topicId)?.label || p.topicId}</td>
                  <td className="p-4 text-center"><ColorPicker allowClear value={inicial ?? null} changed={changedIni} onChange={s => setDraft(p.id, { semaforoInicial: s })} /></td>
                  <td className="p-4 text-center"><ColorPicker value={atual} changed={changedAtual} onChange={s => s && setDraft(p.id, { semaforoGeral: s })} /></td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr><td colSpan={5} className="p-10 text-center text-slate-500 font-bold uppercase">Nenhum indicador encontrado.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="px-4 text-[0.625rem] text-slate-500 font-bold uppercase tracking-widest">Alterações ficam destacadas em azul até você clicar em Salvar.</p>
    </div>
  );
};
