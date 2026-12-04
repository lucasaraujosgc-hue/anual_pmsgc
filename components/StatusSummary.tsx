import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Post } from '../types';

type Status = 'green' | 'yellow' | 'red';

interface StatusSummaryProps {
  posts: Post[];
  activeStatuses?: string[];
  onToggleStatus?: (status: Status) => void;
}

const CONFIG: Record<Status, { label: string; dot: string; text: string; border: string; bg: string; ring: string }> = {
  red: { label: 'Vermelho', dot: 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.7)]', text: 'text-red-400', border: 'border-red-500/30', bg: 'bg-red-500/5', ring: 'ring-red-500/60' },
  yellow: { label: 'Amarelo', dot: 'bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.7)]', text: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500/5', ring: 'ring-amber-500/60' },
  green: { label: 'Verde', dot: 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.7)]', text: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5', ring: 'ring-emerald-500/60' },
};

// Resumo de totais de Vermelho, Amarelo e Verde (status atual), com comparação ao status inicial
export const StatusSummary: React.FC<StatusSummaryProps> = ({ posts, activeStatuses = ['all'], onToggleStatus }) => {
  const total = posts.length;
  const countAtual = (s: Status) => posts.filter(p => (p.semaforoGeral || 'green') === s).length;
  const countInicial = (s: Status) => posts.filter(p => p.semaforoInicial === s).length;
  const comInicial = posts.filter(p => p.semaforoInicial).length;
  const melhoraram = posts.filter(p => p.semaforoInicial && rank(p.semaforoGeral || 'green') < rank(p.semaforoInicial)).length;
  const pioraram = posts.filter(p => p.semaforoInicial && rank(p.semaforoGeral || 'green') > rank(p.semaforoInicial)).length;

  return (
    <div className="mb-4 space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-slate-900/60 border border-slate-800 rounded-xl px-3 py-2 flex flex-col justify-between">
          <span className="text-[0.625rem] font-black text-slate-500 uppercase tracking-widest">Total de Indicadores</span>
          <div className="flex items-end gap-4 mt-1">
            <div className="flex flex-col">
              <span className="text-[0.5625rem] font-black text-slate-500 uppercase">Atual</span>
              <span className="text-2xl font-black text-white leading-none">{total}</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[0.5625rem] font-black text-slate-500 uppercase">Inicial</span>
              <span className="text-2xl font-black text-slate-400 leading-none">{comInicial}</span>
            </div>
          </div>
          <span className="text-[0.625rem] font-bold text-slate-500 mt-1">
            {comInicial < total ? `${total - comInicial} sem status inicial` : 'Todos com status inicial'}
          </span>
        </div>
        {(['red', 'yellow', 'green'] as Status[]).map(s => {
          const c = CONFIG[s];
          const atual = countAtual(s);
          const inicial = countInicial(s);
          const pct = total > 0 ? Math.round((atual / total) * 100) : 0;
          const isActive = activeStatuses.includes(s);
          return (
            <button
              key={s}
              type="button"
              onClick={() => onToggleStatus?.(s)}
              className={`text-left ${c.bg} border ${c.border} rounded-xl px-3 py-2 transition-all hover:scale-[1.01] ${isActive ? `ring-2 ${c.ring}` : ''} ${onToggleStatus ? 'cursor-pointer' : 'cursor-default'}`}
              title={onToggleStatus ? 'Clique para filtrar' : undefined}
            >
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${c.dot}`} />
                <span className={`text-[0.625rem] font-black uppercase tracking-widest ${c.text}`}>{c.label}</span>
              </div>
              <div className="flex items-end justify-between mt-1">
                <span className="text-2xl font-black text-white">{atual}</span>
                <span className="text-[0.625rem] font-bold text-slate-500">{pct}%</span>
              </div>
              <span className="text-[0.625rem] font-bold text-slate-500 flex items-center gap-1 mt-1">
                Inicial: {inicial} <ArrowRight size={10} /> Atual: {atual}
                {comInicial > 0 && atual !== inicial && (
                  <span className={`ml-1 ${s === 'green' ? (atual > inicial ? 'text-emerald-400' : 'text-red-400') : (atual > inicial ? 'text-red-400' : 'text-emerald-400')}`}>
                    ({atual > inicial ? '+' : ''}{atual - inicial})
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {comInicial > 0 && (
        <div className="flex flex-wrap gap-4 text-[0.625rem] font-bold uppercase tracking-widest text-slate-500 px-1">
          <span>Comparação com status inicial ({comInicial} de {total} com parâmetro):</span>
          <span className="text-emerald-400">▲ {melhoraram} melhoraram</span>
          <span className="text-red-400">▼ {pioraram} pioraram</span>
          <span className="text-slate-400">= {comInicial - melhoraram - pioraram} mantiveram</span>
        </div>
      )}
    </div>
  );
};

const rank = (s: string) => (s === 'green' ? 0 : s === 'yellow' ? 1 : 2);
