import React from 'react';
import { Post } from '../types';

// Alterna um valor num filtro de múltipla seleção com opção "all"
export const toggleFilterValue = (prev: string[], value: string): string[] => {
  if (value === 'all') return ['all'];
  let next = prev.filter(s => s !== 'all');
  next = next.includes(value) ? next.filter(s => s !== value) : [...next, value];
  return next.length === 0 ? ['all'] : next;
};

export const matchesAtual = (post: Post, filter: string[]) =>
  filter.includes('all') || filter.includes(post.semaforoGeral || 'green');

export const matchesInicial = (post: Post, filter: string[]) =>
  filter.includes('all') || filter.includes(post.semaforoInicial || 'none');

const ATUAL_OPTS = [
  { id: 'all', label: 'Todos', color: 'bg-slate-700', dot: '' },
  { id: 'green', label: 'Normal', color: 'bg-emerald-600', dot: 'bg-emerald-400' },
  { id: 'yellow', label: 'Atenção', color: 'bg-amber-600', dot: 'bg-amber-400' },
  { id: 'red', label: 'Crítico', color: 'bg-red-600', dot: 'bg-red-400' },
];

const INICIAL_OPTS = [
  { id: 'all', label: 'Todos', color: 'bg-slate-700', dot: '' },
  { id: 'green', label: 'Verde', color: 'bg-emerald-600', dot: 'bg-emerald-400' },
  { id: 'yellow', label: 'Amarelo', color: 'bg-amber-600', dot: 'bg-amber-400' },
  { id: 'red', label: 'Vermelho', color: 'bg-red-600', dot: 'bg-red-400' },
  { id: 'none', label: 'Sem parâmetro', color: 'bg-slate-600', dot: '' },
];

const Group = ({ title, options, value, onChange, counts }: {
  title: string;
  options: typeof ATUAL_OPTS;
  value: string[];
  onChange: (v: string[]) => void;
  counts?: Record<string, number>;
}) => (
  <div className="flex items-center bg-slate-900 rounded-xl p-1 border border-slate-800 overflow-x-auto">
    <span className="text-[0.5625rem] font-black text-slate-500 uppercase tracking-widest px-2 whitespace-nowrap">{title}</span>
    <div className="flex">
      {options.map(opt => {
        const active = value.includes(opt.id);
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(toggleFilterValue(value, opt.id))}
            className={`whitespace-nowrap px-2 py-1 text-[0.6875rem] font-black uppercase rounded-lg transition-all flex items-center gap-1.5 ${active ? `${opt.color} text-white shadow-lg` : 'text-slate-500 hover:text-slate-300'}`}
          >
            {opt.dot && !active && <span className={`w-2 h-2 rounded-full ${opt.dot}`} />}
            {opt.label}
            {counts && counts[opt.id] !== undefined && (
              <span className={`text-[0.5625rem] font-mono px-1 rounded ${active ? 'bg-black/20' : 'bg-slate-800 text-slate-500'}`}>{counts[opt.id]}</span>
            )}
          </button>
        );
      })}
    </div>
  </div>
);

interface StatusFiltersProps {
  posts: Post[]; // base para contagens
  atual: string[];
  inicial: string[];
  onAtualChange: (v: string[]) => void;
  onInicialChange: (v: string[]) => void;
}

// Filtros combináveis: Status Atual x Status Inicial (ex.: começou vermelho e hoje está verde)
export const StatusFilters: React.FC<StatusFiltersProps> = ({ posts, atual, inicial, onAtualChange, onInicialChange }) => {
  // Contagens cruzadas: cada grupo conta considerando o filtro do outro grupo
  const baseForAtual = posts.filter(p => matchesInicial(p, inicial));
  const baseForInicial = posts.filter(p => matchesAtual(p, atual));
  const countsAtual: Record<string, number> = { all: baseForAtual.length };
  ['green', 'yellow', 'red'].forEach(s => { countsAtual[s] = baseForAtual.filter(p => (p.semaforoGeral || 'green') === s).length; });
  const countsInicial: Record<string, number> = { all: baseForInicial.length };
  ['green', 'yellow', 'red', 'none'].forEach(s => { countsInicial[s] = baseForInicial.filter(p => (p.semaforoInicial || 'none') === s).length; });

  const combinedActive = !atual.includes('all') && !inicial.includes('all');
  const label = (opts: typeof ATUAL_OPTS, v: string[]) => v.map(id => opts.find(o => o.id === id)?.label).join(' ou ');

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Group title="Status Inicial" options={INICIAL_OPTS} value={inicial} onChange={onInicialChange} counts={countsInicial} />
        <span className="text-slate-600 font-black hidden sm:block">→</span>
        <Group title="Status Atual" options={ATUAL_OPTS} value={atual} onChange={onAtualChange} counts={countsAtual} />
        {(!atual.includes('all') || !inicial.includes('all')) && (
          <button type="button" onClick={() => { onAtualChange(['all']); onInicialChange(['all']); }} className="text-[0.625rem] font-black uppercase text-slate-500 hover:text-white px-2">
            Limpar filtros
          </button>
        )}
        {combinedActive && (
        <p className="text-[0.6875rem] text-slate-400 px-1">
          Mostrando indicadores que <b className="text-white">iniciaram em {label(INICIAL_OPTS, inicial).toLowerCase()}</b> e hoje estão em <b className="text-white">{label(ATUAL_OPTS, atual).toLowerCase()}</b>.
        </p>
        )}
      </div>
    </div>
  );
};
