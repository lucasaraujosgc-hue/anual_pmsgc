
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { HashRouter as Router, Routes, Route, useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, Maximize2, X, User, Database, Info, History, TrendingUp, TrendingDown, Minus, Clock, FileText, AlertTriangle, CheckCircle2, Link as LinkIcon, Briefcase, Phone, Mail, ChevronRight, ChevronDown, ListChecks, Target, AlertCircle, Calendar, GraduationCap, ShieldAlert, ExternalLink, ArrowRight, LayoutDashboard, Search, Filter, ArrowUpDown, ChevronLeft, LayoutGrid, GalleryHorizontal } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { TOPICS } from './constants';
import { Post, TopicId, ChartConfig, ProgressUpdate } from './types';
import { TopicCard } from './components/TopicCard';
import { ChartRenderer } from './components/ChartRenderer';
import { AdminPanel } from './components/AdminPanel';
import { SummaryPanel } from './components/SummaryPanel';
import { ReportModal, SemaforoWithTooltip, TrendBadge } from './components/ReportModal';
import { AIAssistant } from './components/AIAssistant';
import { StatusSummary } from './components/StatusSummary';
import { StatusFilters, matchesAtual, matchesInicial } from './components/StatusFilters';

function App() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [usingServer, setUsingServer] = useState(true);

  const fetchPosts = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/posts');
      if (!response.ok) throw new Error('Erro servidor');
      const json = await response.json();
      const parsedPosts = json.data.map((p: any) => {
         const extra = p.extraData ? JSON.parse(p.extraData) : {};
         return {
           ...p,
           ...extra,
           chartConfig: typeof p.chartConfig === 'string' ? JSON.parse(p.chartConfig) : p.chartConfig
         };
      });

      // Ordenação: Primeiro pelo campo 'order' (crescente), depois por data de criação (decrescente) como fallback
      const sortedPosts = parsedPosts.sort((a: Post, b: Post) => {
          const orderA = a.order !== undefined ? a.order : 99999;
          const orderB = b.order !== undefined ? b.order : 99999;
          
          if (orderA !== orderB) {
              return orderA - orderB;
          }
          return b.createdAt - a.createdAt;
      });

      setPosts(sortedPosts || []);
      setUsingServer(true);
    } catch (err) {
      setUsingServer(false);
      const localData = localStorage.getItem('posts');
      if (localData) {
          const parsedLocal = JSON.parse(localData);
          // Aplica a mesma ordenação para dados locais
          const sortedLocal = parsedLocal.sort((a: Post, b: Post) => {
            const orderA = a.order !== undefined ? a.order : 99999;
            const orderB = b.order !== undefined ? b.order : 99999;
            return orderA - orderB || b.createdAt - a.createdAt;
          });
          setPosts(sortedLocal);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchPosts(); }, []);

  const handleAddPost = async (topicId: TopicId, description: string, chartConfig: ChartConfig, extraData: any) => {
    // Novos posts vão para o final da lista por padrão (ordem alta)
    const maxOrder = posts.length > 0 ? Math.max(...posts.map(p => p.order || 0)) : 0;
    
    const newPost: Post = {
      id: Date.now().toString(),
      topicId,
      description,
      chartConfig,
      createdAt: Date.now(),
      order: maxOrder + 1,
      ...extraData
    };

    if (usingServer) {
      try {
        const response = await fetch('/api/posts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newPost),
        });
        if (!response.ok) throw new Error('Erro salvar');
        setPosts(prev => [...prev, newPost].sort((a,b) => (a.order||0)-(b.order||0)));
        return true;
      } catch (err) { return false; }
    } else {
      const updated = [...posts, newPost].sort((a,b) => (a.order||0)-(b.order||0));
      setPosts(updated);
      localStorage.setItem('posts', JSON.stringify(updated));
      return true;
    }
  };

  const handleEditPost = async (postId: string, topicId: TopicId, description: string, chartConfig: ChartConfig, extraData: any) => {
    const updatedFields = { topicId, description, chartConfig, ...extraData };
    if (usingServer) {
      try {
        const response = await fetch(`/api/posts/${postId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedFields),
        });
        if (!response.ok) throw new Error('Erro update');
        // Atualiza e reordena
        setPosts(prev => prev.map(p => p.id === postId ? { ...p, ...updatedFields } : p).sort((a,b) => (a.order||9999)-(b.order||9999)));
        return true;
      } catch (err) { return false; }
    } else {
      const updated = posts.map(p => p.id === postId ? { ...p, ...updatedFields } : p).sort((a,b) => (a.order||9999)-(b.order||9999));
      setPosts(updated);
      localStorage.setItem('posts', JSON.stringify(updated));
      return true;
    }
  };

  // Atualiza status (inicial e/ou atual) de vários indicadores de uma vez
  const handleBulkStatus = async (updates: Array<{ id: string; semaforoInicial?: 'green' | 'yellow' | 'red' | null; semaforoGeral?: 'green' | 'yellow' | 'red' }>, editor: string) => {
    const applyLocal = (list: Post[]) => list.map(p => {
      const u = updates.find(x => x.id === p.id);
      if (!u) return p;
      const next: Post = { ...p, dataAtualizacao: Date.now(), lastEditor: editor };
      if (u.semaforoInicial === null) delete next.semaforoInicial;
      else if (u.semaforoInicial) next.semaforoInicial = u.semaforoInicial;
      if (u.semaforoGeral) next.semaforoGeral = u.semaforoGeral;
      return next;
    });
    if (usingServer) {
      try {
        const response = await fetch('/api/posts/bulk-status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ updates, editor }),
        });
        if (!response.ok) throw new Error('Erro lote');
        setPosts(prev => applyLocal(prev));
        return true;
      } catch (err) { return false; }
    } else {
      const updated = applyLocal(posts);
      setPosts(updated);
      localStorage.setItem('posts', JSON.stringify(updated));
      return true;
    }
  };

  // Importa arquivo JSON no formato do "Exportar Dados"
  const handleImportJson = async (items: any[]) => {
    const response = await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(items),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || 'Erro na importação');
    await fetchPosts();
    return json as { created: number; updated: number };
  };

  const handleDeletePost = async (postId: string) => {
    if (usingServer) {
      await fetch(`/api/posts/${postId}`, { method: 'DELETE' });
      setPosts(prev => prev.filter(p => p.id !== postId));
    } else {
      const updated = posts.filter(p => p.id !== postId);
      setPosts(updated);
      localStorage.setItem('posts', JSON.stringify(updated));
    }
  };

  return (
    <Router>
      <div className="min-h-screen bg-[#020617] text-slate-100 font-sans">
        <header className="bg-slate-900/90 backdrop-blur-md sticky top-0 z-40 border-b border-slate-800">
          <div className="max-w-[104rem] mx-auto px-4 h-14 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-4">
              <img src="https://pmsgc-goncalinho.wvai75.easypanel.host/brasao.png" className="h-8 w-auto" alt="Logo" />
              <div>
                <h1 className="text-lg font-bold text-white leading-none">Gestão de Indicadores</h1>
                <span className="text-[0.625rem] text-emerald-400 font-bold uppercase tracking-widest">Sala de Situação Executiva • Anual</span>
              </div>
            </Link>
            <div className="flex items-center gap-3">
                <Link to="/painel" className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-400 hover:text-emerald-400 border border-slate-700 rounded-lg transition-all active:scale-95 hover:bg-slate-800">
                    <LayoutDashboard size={14} /> Painel
                </Link>
                <button onClick={() => setIsAdminOpen(true)} className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-400 hover:text-emerald-400 border border-slate-700 rounded-lg transition-all active:scale-95 hover:bg-slate-800">
                    <Lock size={14} /> Gestão
                </button>
            </div>
          </div>
        </header>

        <main className="max-w-[104rem] mx-auto px-4 py-4">
          <Routes>
            <Route path="/" element={<DashboardView isLoading={isLoading} />} />
            <Route path="/topic/:topicId" element={<TopicDetailView posts={posts} isLoading={isLoading} />} />
            <Route path="/painel" element={<SummaryPanel posts={posts} />} />
          </Routes>
        </main>

        {isAdminOpen && (
          <AdminPanel 
            isOpen={isAdminOpen}
            onClose={() => setIsAdminOpen(false)}
            posts={posts}
            onAddPost={handleAddPost}
            onEditPost={handleEditPost}
            onDeletePost={handleDeletePost}
            onBulkStatus={handleBulkStatus}
            onImportJson={handleImportJson}
            usingServer={usingServer}
          />
        )}
        <AIAssistant posts={posts} />
      </div>
    </Router>
  );
}

const DashboardView = ({ isLoading }: { isLoading: boolean }) => {
  const navigate = useNavigate();
  return (
    <div className="space-y-10 py-10">
      <div className="text-center">
        <h2 className="text-4xl font-black text-white mb-2">Painel de Monitoramento Anual</h2>
        <p className="text-slate-400 max-w-xl mx-auto">Acompanhamento transparente das metas e resultados da gestão municipal.</p>
      </div>
      {isLoading ? <div className="flex justify-center py-20"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-500"></div></div> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {TOPICS.map(topic => <TopicCard key={topic.id} topic={topic} onClick={(id) => navigate(`/topic/${id}`)} />)}
        </div>
      )}
    </div>
  );
};

const dotClass = (s: string) => s === 'green'
  ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.6)]'
  : s === 'yellow' ? 'bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.6)]'
  : 'bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.6)]';

const activeRowClass = (s: string) => s === 'green'
  ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
  : s === 'yellow' ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
  : 'bg-red-500/10 text-red-300 border border-red-500/20';

const TopicDetailView = ({ posts, isLoading }: { posts: Post[], isLoading: boolean }) => {
  const { topicId } = useParams();
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  
  // Estados para filtros e busca
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatuses, setFilterStatuses] = useState<string[]>(['all']);
  const [filterIniciais, setFilterIniciais] = useState<string[]>(['all']);

  // Modo de visualização: grade (padrão) ou um indicador por vez (apresentação)
  const [viewMode, setViewMode] = useState<'grid' | 'slide'>(() => {
    try { return localStorage.getItem('viewMode') === 'slide' ? 'slide' : 'grid'; } catch { return 'grid'; }
  });
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const touchStartX = useRef<number | null>(null);

  const changeViewMode = (mode: 'grid' | 'slide') => {
    setViewMode(mode);
    try { localStorage.setItem('viewMode', mode); } catch {}
  };
  const [filterRecorrencias, setFilterRecorrencias] = useState<string[]>(['all']);
  const [isPeriodMenuOpen, setIsPeriodMenuOpen] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'alpha' | 'status'>('default');

  const periodMenuRef = useRef<HTMLDivElement>(null);

  const topic = TOPICS.find(t => t.id === topicId);
  const topicPosts = posts.filter(p => p.topicId === topicId);

  // Fecha menu de períodos ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (periodMenuRef.current && !periodMenuRef.current.contains(event.target as Node)) {
        setIsPeriodMenuOpen(false);
      }
    };
    if (isPeriodMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isPeriodMenuOpen]);

  // Extrair periodicidades únicas para este tópico
  const uniqueRecorrencias = useMemo(() => {
      const recs = new Set<string>();
      topicPosts.forEach(p => {
          if (!p.recorrencia) return;
          const parts = p.recorrencia.split(',').map(s => s.trim()).filter(Boolean);
          if (parts.length > 0) {
              parts.forEach(part => recs.add(part));
          } else {
              recs.add(p.recorrencia.trim());
          }
      });
      return Array.from(recs).sort();
  }, [topicPosts]);

  const toggleRecorrencia = (rec: string) => {
      setFilterRecorrencias(prev => {
          if (rec === 'all') return ['all'];
          const withoutAll = prev.filter(r => r !== 'all');
          if (withoutAll.includes(rec)) {
              const next = withoutAll.filter(r => r !== rec);
              return next.length === 0 ? ['all'] : next;
          } else {
              return [...withoutAll, rec];
          }
      });
  };

  const selectAllRecorrencias = () => {
      setFilterRecorrencias(['all']);
  };

  const getRecorrenciaCount = (rec: string) => {
      return topicPosts.filter(p => {
          if (!p.recorrencia) return false;
          const parts = p.recorrencia.split(',').map(s => s.trim().toLowerCase());
          return parts.includes(rec.toLowerCase()) || p.recorrencia.toLowerCase() === rec.toLowerCase();
      }).length;
  };

  // Lógica de Filtragem e Ordenação
  const processedPosts = useMemo(() => {
      let result = topicPosts.filter(post => {
          const matchesSearch = (post.indicatorName || post.chartConfig.title).toLowerCase().includes(searchTerm.toLowerCase());
          const matchesStatus = matchesAtual(post, filterStatuses) && matchesInicial(post, filterIniciais);
          
          let matchesRecorrencia = true;
          if (!filterRecorrencias.includes('all') && filterRecorrencias.length > 0) {
              if (!post.recorrencia) {
                  matchesRecorrencia = false;
              } else {
                  const parts = post.recorrencia.split(',').map(s => s.trim().toLowerCase());
                  matchesRecorrencia = filterRecorrencias.some(fr => 
                      parts.includes(fr.toLowerCase()) || post.recorrencia.toLowerCase().includes(fr.toLowerCase())
                  );
              }
          }

          return matchesSearch && matchesStatus && matchesRecorrencia;
      });

      if (sortBy === 'alpha') {
          result.sort((a, b) => (a.indicatorName || a.chartConfig.title).localeCompare(b.indicatorName || b.chartConfig.title));
      } else if (sortBy === 'status') {
          const weight = { red: 3, yellow: 2, green: 1 };
          result.sort((a, b) => {
              const wa = weight[a.semaforoGeral || 'green'] || 0;
              const wb = weight[b.semaforoGeral || 'green'] || 0;
              return wb - wa; // Críticos primeiro
          });
      }
      // 'default' mantém a ordem original (que já é baseada no campo 'order' do banco)

      return result;
  }, [topicPosts, searchTerm, filterStatuses, filterIniciais, filterRecorrencias, sortBy]);

  // Volta ao primeiro indicador sempre que os filtros mudam
  useEffect(() => { setCurrentIndex(0); }, [topicId, searchTerm, filterStatuses, filterIniciais, filterRecorrencias, sortBy]);
  useEffect(() => {
    if (currentIndex > 0 && currentIndex >= processedPosts.length) setCurrentIndex(Math.max(0, processedPosts.length - 1));
  }, [processedPosts.length, currentIndex]);

  const goTo = (index: number) => {
    const total = processedPosts.length;
    if (total === 0) return;
    const next = (index + total) % total; // circular
    setDirection(index > currentIndex ? 1 : -1);
    setCurrentIndex(next);
  };
  const goNext = () => goTo(currentIndex + 1);
  const goPrev = () => goTo(currentIndex - 1);

  // Navegação pelo teclado (setas) no modo apresentação
  useEffect(() => {
    if (viewMode !== 'slide' || selectedPost) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!topic) return <div className="text-center py-20">Não encontrado</div>;

  // Card do indicador (usado na grade e no modo um por vez)
  const renderCard = (post: Post, large: boolean) => {
    const status = post.semaforoGeral || 'green';
    const rules = post.semaforoRules || { green: 'Normal', yellow: 'Atenção', red: 'Crítico' };
    const progressColor = post.progress >= 100 ? 'bg-emerald-500' : post.progress > 50 ? 'bg-blue-500' : 'bg-amber-500';

    const calibragem = (
      <div className="flex gap-3 bg-slate-950/40 border border-slate-800/80 rounded-xl p-3">
        <div className="flex flex-col items-center justify-center gap-2 pr-3 border-r border-slate-800 shrink-0 min-w-[4.5rem]">
          <div className="flex flex-col items-center gap-1">
            <span className="text-[0.5625rem] font-black text-slate-500 uppercase tracking-widest">Atual</span>
            <div className={`w-5 h-5 rounded-full ${dotClass(status)}`}></div>
          </div>
          <div className="flex flex-col items-center gap-1">
            <span className="text-[0.5625rem] font-black text-slate-500 uppercase tracking-widest">Início</span>
            {post.semaforoInicial
              ? <div className={`w-3.5 h-3.5 rounded-full ${dotClass(post.semaforoInicial)}`}></div>
              : <span className="text-[0.625rem] text-slate-600 font-bold">—</span>}
          </div>
        </div>
        <div className="flex-1 space-y-1">
          <span className="text-[0.5625rem] font-black text-purple-400 uppercase tracking-widest block">Calibragem do Semáforo</span>
          {(['green', 'yellow', 'red'] as const).map(c => (
            <div key={c} className={`flex items-start gap-2 text-[0.75rem] leading-snug rounded-md px-2 py-0.5 ${status === c ? `${activeRowClass(c)} font-bold` : 'text-slate-400 border border-transparent'}`}>
              <div className={`w-2.5 h-2.5 rounded-full shrink-0 mt-[0.2rem] ${c === 'green' ? 'bg-emerald-500' : c === 'yellow' ? 'bg-amber-500' : 'bg-red-500'} ${status === c ? '' : 'opacity-50'}`}></div>
              <span className="flex-1">{(rules as any)[c] || '-'}</span>
              {post.semaforoInicial === c && <span className="text-[0.5rem] font-black uppercase text-slate-500 border border-slate-700 rounded px-1 py-0.5 shrink-0">Início</span>}
            </div>
          ))}
        </div>
      </div>
    );

    const grafico = (
      <div className={`${large ? 'h-[28rem]' : 'h-[20rem]'} bg-[#0B1120] rounded-xl p-3 border border-slate-800/80 shadow-inner overflow-hidden relative`}>
        <ChartRenderer config={post.chartConfig} />
      </div>
    );

    const progresso = (
      <div className="space-y-1.5">
        <div className="flex justify-between text-[0.625rem] font-black text-slate-400 uppercase tracking-tighter">
          <span>Execução da Meta</span>
          <span className={`${post.progress >= 100 ? 'text-emerald-400' : 'text-slate-200'}`}>{post.progress}%</span>
        </div>
        <div className="h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800/50">
          <div className={`h-full ${progressColor} transition-all duration-1000`} style={{ width: `${post.progress}%` }}></div>
        </div>
      </div>
    );

    // Tabela compacta de "Informações do Indicador" (usada no modo um por vez)
    const r: any = post.report || {};
    const infos: any[] = (r.indicadoresChave || []).filter((i: any) => i && (i.nome || i.resultado));
    const tabela = infos.length > 0 && (
      <div className="flex-1 min-h-0 flex flex-col border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-3 py-1.5 bg-slate-950/60 border-b border-slate-800 text-[0.5625rem] font-black uppercase tracking-widest text-slate-400">Informações do Indicador</div>
        <div className="overflow-auto custom-scrollbar max-h-[13rem]">
          <table className="w-full text-left text-[0.6875rem]">
            <thead className="bg-slate-900/90 text-slate-500 uppercase font-black sticky top-0">
              <tr>
                <th className="px-3 py-1.5">{r.headerIndicador || 'Indicador'}</th>
                <th className="px-3 py-1.5">{r.headerResultado || 'Resultado'}</th>
                <th className="px-3 py-1.5">{r.headerMeta || 'Meta'}</th>
                <th className="px-3 py-1.5 text-center">Sinal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {infos.map((i: any, idx: number) => (
                <tr key={idx}>
                  <td className="px-3 py-1 text-slate-200 font-semibold">{i.nome}</td>
                  <td className="px-3 py-1 text-emerald-400 font-bold whitespace-nowrap">{String(i.resultado ?? '')}</td>
                  <td className="px-3 py-1 text-slate-400 whitespace-nowrap">{String(i.meta ?? '')}</td>
                  <td className="px-3 py-1"><div className={`mx-auto w-2.5 h-2.5 rounded-full ${i.status === 'red' ? 'bg-red-500' : i.status === 'yellow' ? 'bg-amber-500' : 'bg-emerald-500'}`}></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );

    const rodape = (
      <div className="flex items-center justify-between text-[0.625rem] text-slate-500 font-bold border-t border-slate-800 pt-3">
        <span className="flex items-center gap-1.5"><User size={11}/> {post.responsavel}</span>
        <span className="flex items-center gap-1.5"><Clock size={11}/> {new Date(post.dataAtualizacao).toLocaleDateString()}</span>
      </div>
    );

    return (
      <div key={post.id} className="bg-slate-900/40 border border-slate-800/60 rounded-2xl hover:border-emerald-500/50 hover:z-20 transition-all flex flex-col h-full group relative">
        <div className="px-4 py-3 flex items-center justify-between bg-slate-900/80 border-b border-slate-800 relative z-10 rounded-t-2xl gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="shrink-0">
              <SemaforoWithTooltip status={status} rules={rules} sizeClass={large ? 'w-9 h-9' : 'w-7 h-7'} />
            </div>
            <div className="min-w-0">
              {post.recorrencia && <span className="text-[0.5625rem] font-black text-slate-500 uppercase tracking-widest">{post.recorrencia}</span>}
              <h3 className={`font-bold ${large ? 'text-lg' : 'text-sm'} text-slate-100 leading-tight`}>{post.indicatorName || post.chartConfig.title}</h3>
            </div>
          </div>
          <button onClick={() => setSelectedPost(post)} title="Abrir relatório completo" className="shrink-0 p-2 bg-slate-800 text-slate-400 hover:text-white hover:bg-emerald-600 rounded-lg transition-all"><Maximize2 size={15}/></button>
        </div>

        {large ? (
          <div className="p-4 flex-1 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-4">
            <div className="flex flex-col gap-4">
              {calibragem}
              {progresso}
              {tabela}
              <div className="mt-auto">{rodape}</div>
            </div>
            {grafico}
          </div>
        ) : (
          <div className="p-4 flex-1 space-y-3">
            {calibragem}
            {grafico}
            {progresso}
            {rodape}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="mb-3 flex flex-col md:flex-row md:items-end justify-between border-b border-slate-800 pb-3 gap-3">
        <div>
          <Link to="/" className="text-[0.6875rem] text-slate-500 hover:text-white flex items-center gap-1 mb-1"><ArrowLeft size={11}/> Voltar ao Início</Link>
          <h2 className="text-2xl font-bold leading-tight">{topic.label}</h2>
          <p className="text-slate-400 text-xs">{topic.description}</p>
        </div>

        {/* Barra de Ferramentas (Filtros e Busca) */}
        <div className="flex flex-col sm:flex-row flex-wrap gap-3 w-full md:w-auto md:items-center">
            
            {/* Modo de visualização */}
            <div className="flex bg-slate-900 rounded-xl p-1 border border-slate-800" title="Modo de visualização">
              <button type="button" onClick={() => changeViewMode('grid')} className={`px-2.5 py-1 text-[0.6875rem] font-black uppercase rounded-lg transition-all flex items-center gap-1.5 ${viewMode === 'grid' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}>
                <LayoutGrid size={12} /> Grade
              </button>
              <button type="button" onClick={() => changeViewMode('slide')} className={`px-2.5 py-1 text-[0.6875rem] font-black uppercase rounded-lg transition-all flex items-center gap-1.5 ${viewMode === 'slide' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}>
                <GalleryHorizontal size={12} /> Um por vez
              </button>
            </div>

            {/* Busca */}
            <div className="relative group flex-1 md:flex-none">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-emerald-500 transition-colors" size={14} />
                <input 
                    type="text" 
                    placeholder="Buscar..." 
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="w-full sm:w-40 bg-slate-900 text-white text-xs py-2 pl-9 pr-4 rounded-xl border border-slate-800 outline-none focus:border-emerald-500 transition-all font-medium placeholder:text-slate-500"
                />
            </div>

            {/* Filtro Periodicidade com Caixas de Seleção */}
            <div className="relative" ref={periodMenuRef}>
                <button
                    type="button"
                    onClick={() => setIsPeriodMenuOpen(prev => !prev)}
                    className={`w-full sm:w-auto flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-bold uppercase transition-all ${
                        !filterRecorrencias.includes('all') && filterRecorrencias.length > 0
                            ? 'bg-slate-900 border-emerald-500 text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.15)]'
                            : 'bg-slate-900 border-slate-800 text-white hover:bg-slate-800'
                    }`}
                >
                    <div className="flex items-center gap-1.5 truncate">
                        <Calendar size={13} className={!filterRecorrencias.includes('all') && filterRecorrencias.length > 0 ? 'text-emerald-400' : 'text-slate-500'} />
                        <span className="truncate">
                            {filterRecorrencias.includes('all') || filterRecorrencias.length === 0
                                ? 'Período'
                                : filterRecorrencias.length === 1
                                    ? filterRecorrencias[0]
                                    : `Período (${filterRecorrencias.length})`}
                        </span>
                    </div>
                    {!filterRecorrencias.includes('all') && filterRecorrencias.length > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                    )}
                    <ChevronDown size={14} className={`text-slate-500 shrink-0 transition-transform duration-200 ${isPeriodMenuOpen ? 'rotate-180 text-emerald-400' : ''}`}/>
                </button>

                {isPeriodMenuOpen && (
                    <div className="absolute right-0 sm:left-0 top-full mt-2 w-72 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-3 z-50 backdrop-blur-xl">
                        <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 px-1">
                            <div className="flex items-center gap-1.5">
                                <Calendar size={13} className="text-emerald-400" />
                                <span className="text-[0.6875rem] font-black uppercase text-slate-300 tracking-wider">Filtrar Período</span>
                            </div>
                            {!filterRecorrencias.includes('all') && (
                                <button
                                    type="button"
                                    onClick={selectAllRecorrencias}
                                    className="text-[0.625rem] font-bold text-emerald-400 hover:text-emerald-300 hover:underline uppercase transition-colors"
                                >
                                    Todos
                                </button>
                            )}
                        </div>

                        <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                            {/* Opção: Todos */}
                            <label className="flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-slate-800 cursor-pointer text-xs font-semibold text-slate-200 transition-colors group">
                                <input
                                    type="checkbox"
                                    checked={filterRecorrencias.includes('all')}
                                    onChange={selectAllRecorrencias}
                                    className="w-4 h-4 rounded bg-slate-950 border-slate-700 text-emerald-500 focus:ring-emerald-500/20 focus:ring-offset-0 cursor-pointer accent-emerald-500"
                                />
                                <span className="flex-1 group-hover:text-white">Todos os períodos</span>
                                <span className="text-[0.625rem] font-mono text-slate-500 bg-slate-800/80 px-1.5 py-0.5 rounded">
                                    {topicPosts.length}
                                </span>
                            </label>

                            <div className="border-t border-slate-800/80 my-1"></div>

                            {/* Caixas de seleção para cada período */}
                            {uniqueRecorrencias.length > 0 ? (
                                uniqueRecorrencias.map(r => {
                                    const isChecked = !filterRecorrencias.includes('all') && filterRecorrencias.includes(r);
                                    const count = getRecorrenciaCount(r);
                                    return (
                                        <label
                                            key={r}
                                            className={`flex items-center gap-3 px-2.5 py-2 rounded-xl cursor-pointer text-xs font-medium transition-colors ${
                                                isChecked
                                                    ? 'bg-emerald-500/10 text-emerald-300 font-semibold'
                                                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={isChecked}
                                                onChange={() => toggleRecorrencia(r)}
                                                className="w-4 h-4 rounded bg-slate-950 border-slate-700 text-emerald-500 focus:ring-emerald-500/20 focus:ring-offset-0 cursor-pointer accent-emerald-500"
                                            />
                                            <span className="flex-1 truncate">{r}</span>
                                            <span className={`text-[0.625rem] font-mono px-1.5 py-0.5 rounded ${
                                                isChecked ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-500 bg-slate-800/80'
                                            }`}>
                                                {count}
                                            </span>
                                        </label>
                                    );
                                })
                            ) : (
                                <div className="py-3 px-2 text-center text-xs text-slate-500 italic">
                                    Nenhum período cadastrado
                                </div>
                            )}
                        </div>

                        {!filterRecorrencias.includes('all') && (
                            <div className="pt-2 mt-2 border-t border-slate-800 flex justify-between items-center text-[0.625rem] text-slate-400 px-1">
                                <span>{filterRecorrencias.length} selecionado(s)</span>
                                <button
                                    type="button"
                                    onClick={() => setIsPeriodMenuOpen(false)}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold transition-all"
                                >
                                    Aplicar
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Ordenação */}
            <div className="relative">
                <select 
                    value={sortBy} 
                    onChange={e => setSortBy(e.target.value as any)}
                    className="w-full sm:w-32 appearance-none bg-slate-900 text-white text-xs font-bold uppercase pl-3 pr-8 py-2 rounded-xl border border-slate-800 focus:border-emerald-500 outline-none cursor-pointer hover:bg-slate-800 transition-all"
                >
                    <option value="default">Padrão</option>
                    <option value="alpha">A-Z</option>
                    <option value="status">Prioridade</option>
                </select>
                <ArrowUpDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" size={12}/>
            </div>

        </div>
      </div>

      {/* Filtros de status (inicial x atual), na mesma linha */}
      <div className="mb-3">
        <StatusFilters
          posts={topicPosts}
          atual={filterStatuses}
          inicial={filterIniciais}
          onAtualChange={setFilterStatuses}
          onInicialChange={setFilterIniciais}
        />
      </div>

      {/* Resumo de totais (Vermelho, Amarelo, Verde) da secretaria */}
      <StatusSummary
        posts={topicPosts.filter(p => matchesInicial(p, filterIniciais))}
        activeStatuses={filterStatuses}
        onToggleStatus={(s) => setFilterStatuses(prev => {
          let next = prev.filter(x => x !== 'all');
          next = next.includes(s) ? next.filter(x => x !== s) : [...next, s];
          return next.length === 0 ? ['all'] : next;
        })}
      />

      {processedPosts.length === 0 ? (
            <div className="text-center py-20 text-slate-500 bg-slate-900/20 rounded-3xl border border-slate-800 border-dashed">
                <Search className="mx-auto mb-4 opacity-20" size={48} />
                <p className="text-sm font-bold uppercase">Nenhum indicador encontrado com os filtros atuais.</p>
            </div>
      ) : viewMode === 'grid' ? (
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {processedPosts.map(post => renderCard(post, false))}
      </div>
      ) : (
      /* Modo apresentação: um indicador por vez, navegando para os lados conforme o filtro */
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs font-black uppercase tracking-widest text-slate-400">
            Indicador <span className="text-white">{currentIndex + 1}</span> de {processedPosts.length}
          </span>
          <div className="flex items-center gap-3">
            <span className="hidden lg:block text-[0.625rem] font-bold uppercase text-slate-600">Setas ← → do teclado ou deslize para os lados</span>
            <button type="button" onClick={goPrev} disabled={processedPosts.length < 2} className="flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-[0.625rem] font-black uppercase text-slate-300 hover:text-white hover:border-emerald-500 disabled:opacity-30"><ChevronLeft size={14}/> Anterior</button>
            <button type="button" onClick={goNext} disabled={processedPosts.length < 2} className="flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-[0.625rem] font-black uppercase text-white hover:bg-emerald-500 disabled:opacity-30">Próximo <ChevronRight size={14}/></button>
          </div>
        </div>

        <div className="relative flex items-stretch gap-2 md:gap-3">
          <button type="button" onClick={goPrev} disabled={processedPosts.length < 2} aria-label="Indicador anterior" className="shrink-0 self-start sticky top-[45vh] p-2 md:p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-emerald-600 hover:border-emerald-500 transition-all disabled:opacity-30 disabled:pointer-events-none">
            <ChevronLeft size={22} />
          </button>

          <div
            className="flex-1 min-w-0 overflow-hidden px-1 py-1"
            onTouchStart={e => { touchStartX.current = e.touches[0].clientX; }}
            onTouchEnd={e => {
              if (touchStartX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(dx) > 50) (dx < 0 ? goNext() : goPrev());
            }}
          >
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.div
                key={processedPosts[currentIndex]?.id}
                custom={direction}
                initial={{ x: direction > 0 ? 120 : -120, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: direction > 0 ? -120 : 120, opacity: 0 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
              >
                {processedPosts[currentIndex] && renderCard(processedPosts[currentIndex], true)}
              </motion.div>
            </AnimatePresence>
          </div>

          <button type="button" onClick={goNext} disabled={processedPosts.length < 2} aria-label="Próximo indicador" className="shrink-0 self-start sticky top-[45vh] p-2 md:p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-emerald-600 hover:border-emerald-500 transition-all disabled:opacity-30 disabled:pointer-events-none">
            <ChevronRight size={22} />
          </button>
        </div>

        {/* Navegação rápida: um ponto por indicador, na cor do status atual */}
        <div className="flex flex-wrap justify-center gap-1.5 pt-1">
          {processedPosts.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => goTo(i)}
              title={p.indicatorName || p.chartConfig.title}
              className={`h-2.5 rounded-full transition-all ${i === currentIndex ? 'w-7 ring-2 ring-white/60' : 'w-2.5 opacity-60 hover:opacity-100'} ${(p.semaforoGeral || 'green') === 'green' ? 'bg-emerald-500' : p.semaforoGeral === 'yellow' ? 'bg-amber-500' : 'bg-red-500'}`}
            />
          ))}
        </div>
      </div>
      )}

      {selectedPost && (
        <ReportModal post={selectedPost} onClose={() => setSelectedPost(null)} />
      )}
    </div>
  );
};

export default App;
