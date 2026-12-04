
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { GoogleGenAI } = require('@google/genai');

const app = express();
const PORT = process.env.PORT || 3000;

// Configuração do Gemini
let ai;
if (process.env.GEMINI_API_KEY) {
  ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Configuração do Banco de Dados SQLite
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)){
    fs.mkdirSync(dataDir);
}
const dbPath = path.join(dataDir, 'database.db');

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Erro ao conectar ao banco de dados:', err.message);
  } else {
    console.log('Conectado ao banco de dados SQLite.');
    initDb();
  }
});

function initDb() {
  const sql = `
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      topicId TEXT NOT NULL,
      description TEXT NOT NULL,
      chartConfig TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      extraData TEXT -- Nova coluna para armazenar JSON completo (Report, Progresso, etc)
    )
  `;
  db.run(sql, (err) => {
    if (err) console.error('Erro ao criar tabela:', err.message);
    else {
      // Tenta adicionar a coluna extraData se ela não existir (Migração Simples)
      db.run("ALTER TABLE posts ADD COLUMN extraData TEXT", (alterErr) => {
         // Se der erro, provavelmente a coluna já existe, ignoramos.
         if (!alterErr) console.log("Coluna extraData adicionada com sucesso.");
         seedIfEmpty();
      });
    }
  });
}

// --- IMPORTAÇÃO (formato do "Exportar Dados" do SEMAFORO) ---

const dbAll = (sql, params = []) => new Promise((resolve, reject) => db.all(sql, params, (e, rows) => e ? reject(e) : resolve(rows)));
const dbRun = (sql, params = []) => new Promise((resolve, reject) => db.run(sql, params, function (e) { e ? reject(e) : resolve(this); }));

const normalizeName = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const VALID_STATUS = ['green', 'yellow', 'red'];

// Converte um item exportado em um Post completo (mesma estrutura usada pelo frontend)
function exportItemToPost(item, index, baseTime) {
  const ie = item.identificacaoEstrategia || {};
  const re = item.resumoExecutivo || {};
  const sem = item.semaforo || {};
  const chartConfig = item.dadosGrafico || { type: 'bar', title: item.indicatorName || '', data: [] };
  const indicadoresChave = (item.informacoesIndicador && item.informacoesIndicador.indicadoresChave) || [];
  const hasExtra = indicadoresChave.some(i => i.extra !== undefined && i.extra !== '' && i.extra !== '-');
  const status = VALID_STATUS.includes(sem.statusGeral) ? sem.statusGeral : 'green';

  return {
    id: `${baseTime}${String(index).padStart(3, '0')}`,
    topicId: item.topicId,
    description: (item.indicatorName || '').trim(),
    chartConfig,
    createdAt: baseTime - index,
    extra: {
      indicatorName: (item.indicatorName || '').trim(),
      order: index,
      responsavel: ie.responsavelPolitico || '',
      fonteOficial: '',
      recorrencia: ie.periodo || '',
      dataAtualizacao: baseTime,
      semaforoRules: sem.regras || { green: 'Normal', yellow: 'Atenção', red: 'Crítico' },
      semaforoGeral: status,
      ...(VALID_STATUS.includes(sem.statusInicial) ? { semaforoInicial: sem.statusInicial } : {}),
      progress: 0,
      progressHistory: [],
      lastEditor: 'Importação JSON',
      report: {
        objetivo: ie.objetivo || '', importanciaPrefeito: ie.importanciaPrefeito || '', formula: ie.formula || '', acaoCrise: ie.acaoCrise || '',
        secretaria: ie.secretaria || '', periodo: ie.periodo || '',
        responsavelPolitico: ie.responsavelPolitico || '', responsavelTecnico: ie.responsavelTecnico || '',
        pontoFocal: { nome: '', cargo: '', telefone: '', email: '' },
        resumoAvanços: re['resumoAvanços'] || '', resumoAtrasos: re.resumoAtrasos || '', resumoDecisoes: re.resumoDecisoes || '',
        headerIndicador: 'Indicador', headerResultado: 'Resultado', headerMeta: 'Meta', headerExtra: 'Variação',
        showExtraColumn: hasExtra,
        indicadoresChave,
        metasPrioritarias: [], problemasCriticos: [], decisoesPrefeito: [],
        riscos: { tipos: [], descricao: '' }, compromissos: [], anexos: '',
        layout: { chartWidthPercent: 40, isVertical: false, order: 'chart-first' }
      }
    }
  };
}

// Importa uma lista: atualiza indicadores com mesmo nome + secretaria; cria os demais.
async function importItems(items) {
  const rows = await dbAll('SELECT * FROM posts');
  const existing = new Map();
  rows.forEach(r => {
    const extra = r.extraData ? JSON.parse(r.extraData) : {};
    existing.set(`${r.topicId}|${normalizeName(extra.indicatorName || r.description)}`, { row: r, extra });
  });
  const maxOrder = rows.reduce((m, r) => { const o = (JSON.parse(r.extraData || '{}').order); return typeof o === 'number' && o > m ? o : m; }, -1);
  const baseTime = Date.now();
  let created = 0, updated = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || !item.topicId || !item.indicatorName) continue;
    const post = exportItemToPost(item, i, baseTime);
    const key = `${post.topicId}|${normalizeName(post.extra.indicatorName)}`;
    const found = existing.get(key);
    if (found) {
      // Preserva id, ordem, status inicial, progresso e campos não exportados
      const merged = {
        ...found.extra,
        indicatorName: post.extra.indicatorName,
        semaforoRules: post.extra.semaforoRules,
        semaforoGeral: post.extra.semaforoGeral,
        ...(post.extra.semaforoInicial ? { semaforoInicial: post.extra.semaforoInicial } : {}),
        dataAtualizacao: baseTime,
        lastEditor: 'Importação JSON',
        report: { ...(found.extra.report || {}), ...post.extra.report,
          metasPrioritarias: (found.extra.report || {}).metasPrioritarias || [],
          problemasCriticos: (found.extra.report || {}).problemasCriticos || [],
          decisoesPrefeito: (found.extra.report || {}).decisoesPrefeito || [],
          riscos: (found.extra.report || {}).riscos || post.extra.report.riscos,
          layout: (found.extra.report || {}).layout || post.extra.report.layout },
      };
      await dbRun('UPDATE posts SET description = ?, chartConfig = ?, extraData = ? WHERE id = ?',
        [post.description, JSON.stringify(post.chartConfig), JSON.stringify(merged), found.row.id]);
      updated++;
    } else {
      post.extra.order = maxOrder + 1 + i;
      await dbRun('INSERT INTO posts (id, topicId, description, chartConfig, createdAt, extraData) VALUES (?, ?, ?, ?, ?, ?)',
        [post.id, post.topicId, post.description, JSON.stringify(post.chartConfig), post.createdAt, JSON.stringify(post.extra)]);
      created++;
    }
  }
  return { created, updated };
}

// Na primeira execução (banco vazio), carrega os dados atuais do sistema a partir de seed/indicadores.json
function seedIfEmpty() {
  const seedPath = path.join(__dirname, 'seed', 'indicadores.json');
  if (!fs.existsSync(seedPath)) return;
  db.get('SELECT COUNT(*) AS total FROM posts', async (err, row) => {
    if (err || !row || row.total > 0) return;
    try {
      const items = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
      const result = await importItems(items);
      console.log(`Carga inicial concluída: ${result.created} indicadores criados.`);
    } catch (e) {
      console.error('Erro na carga inicial:', e.message);
    }
  });
}

// --- API ROUTES ---

// Listar todos os posts
app.get('/api/posts', (req, res) => {
  const sql = 'SELECT * FROM posts ORDER BY createdAt DESC';
  db.all(sql, [], (err, rows) => {
    if (err) {
      res.status(400).json({ error: err.message });
      return;
    }
    // O frontend fará o parse do chartConfig e extraData
    res.json({ data: rows });
  });
});

// Criar novo post
app.post('/api/posts', (req, res) => {
  // Extraímos apenas o que precisamos para colunas fixas, o resto vai pro extraData
  const { id, topicId, description, chartConfig, createdAt, ...rest } = req.body;
  
  // O 'rest' contém: responsavel, report, progress, etc.
  const extraDataStr = JSON.stringify(rest);
  const chartConfigStr = JSON.stringify(chartConfig);

  const sql = `INSERT INTO posts (id, topicId, description, chartConfig, createdAt, extraData) VALUES (?, ?, ?, ?, ?, ?)`;
  const params = [id, topicId, description, chartConfigStr, createdAt, extraDataStr];

  db.run(sql, params, function(err) {
    if (err) {
      res.status(400).json({ error: err.message });
      return;
    }
    res.json({ message: 'Post criado com sucesso', id: id });
  });
});

// Atualizar post (Edição)
app.put('/api/posts/:id', (req, res) => {
  const { topicId, description, chartConfig, ...rest } = req.body;
  const id = req.params.id;
  
  const extraDataStr = JSON.stringify(rest);
  const chartConfigStr = JSON.stringify(chartConfig);

  const sql = `UPDATE posts SET topicId = ?, description = ?, chartConfig = ?, extraData = ? WHERE id = ?`;
  const params = [topicId, description, chartConfigStr, extraDataStr, id];

  db.run(sql, params, function(err) {
    if (err) {
      res.status(400).json({ error: err.message });
      return;
    }
    res.json({ message: 'Post atualizado com sucesso', changes: this.changes });
  });
});

// Importar JSON no formato do "Exportar Dados"
app.post('/api/import', async (req, res) => {
  const items = Array.isArray(req.body) ? req.body : req.body && req.body.items;
  if (!Array.isArray(items)) return res.status(400).json({ error: 'O arquivo deve conter uma lista de indicadores.' });
  try {
    const result = await importItems(items);
    res.json({ message: 'Importação concluída', ...result });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Atualização em lote de status (inicial e/ou atual)
// Corpo: { updates: [{ id, semaforoInicial?, semaforoGeral? }], editor }
app.post('/api/posts/bulk-status', async (req, res) => {
  const { updates, editor } = req.body || {};
  if (!Array.isArray(updates)) return res.status(400).json({ error: 'Formato inválido.' });
  try {
    let changes = 0;
    for (const u of updates) {
      const rows = await dbAll('SELECT extraData FROM posts WHERE id = ?', [u.id]);
      if (!rows.length) continue;
      const extra = rows[0].extraData ? JSON.parse(rows[0].extraData) : {};
      if (VALID_STATUS.includes(u.semaforoInicial)) extra.semaforoInicial = u.semaforoInicial;
      if (u.semaforoInicial === null) delete extra.semaforoInicial;
      if (VALID_STATUS.includes(u.semaforoGeral)) extra.semaforoGeral = u.semaforoGeral;
      if (editor) extra.lastEditor = editor;
      extra.dataAtualizacao = Date.now();
      await dbRun('UPDATE posts SET extraData = ? WHERE id = ?', [JSON.stringify(extra), u.id]);
      changes++;
    }
    res.json({ message: 'Status atualizados', changes });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Deletar post
app.delete('/api/posts/:id', (req, res) => {
  const sql = 'DELETE FROM posts WHERE id = ?';
  db.run(sql, req.params.id, function(err) {
    if (err) {
      res.status(400).json({ error: err.message });
      return;
    }
    res.json({ message: 'Post deletado', changes: this.changes });
  });
});

app.post('/api/gemini/chat', async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: 'API key do Gemini não configurada no servidor.' });
  }
  try {
    const { message, files, systemContext } = req.body;
    let parts = [];
    if (systemContext) {
       parts.push({ text: "CONTEXTO DO SISTEMA ATUAL:\n" + JSON.stringify(systemContext, null, 2) + "\n\n" });
    }
    if (message) {
      parts.push({ text: message });
    }
    if (files && files.length > 0) {
      for (const file of files) {
        parts.push({
          inlineData: {
            mimeType: file.mimeType,
            data: file.base64
          }
        });
      }
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: { parts },
      config: {
        systemInstruction: "Você é um assistente IA analítico especializado em gestão de indicadores públicos municipais. Sua função é ajudar o usuário a ler informações, sugerir quebras de metas e cruzar dados. Responda em Markdown (use negrito, itálico, quebras de linha)."
      }
    });

    res.json({ text: response.text });
  } catch (err) {
    console.error('Erro na API Gemini:', err);
    if (err.status === 429 || (err.message && err.message.includes('429')) || (err.message && err.message.toLowerCase().includes('quota'))) {
        return res.status(429).json({ error: 'O limite de uso gratuito da Inteligência Artificial foi atingido. Por favor, aguarde cerca de 1 a 2 minutos para que a cota seja restabelecida e tente novamente.' });
    }
    res.status(500).json({ error: 'Falha ao comunicar com a inteligência artificial.' });
  }
});

app.use(express.static(path.join(__dirname, 'dist')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});
