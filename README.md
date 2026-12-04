# Painel de Monitoramento Anual — PMSGC

Versão anual do painel de indicadores (baseado no projeto SEMAFORO) da Prefeitura de São Gonçalo dos Campos.

## Novidades em relação ao SEMAFORO

- **Painel de Monitoramento Anual**: novo nome na tela inicial e no título.
- **Resumo de totais por secretaria**: ao abrir uma secretaria, logo abaixo dos filtros aparece o total de indicadores em Vermelho, Amarelo e Verde. Clique em uma cor para filtrar. Quando há status inicial lançado, mostra também a comparação início → atual (quantos melhoraram, pioraram ou mantiveram).
- **Calibragem do Semáforo no card**: ao lado do sinal atual, cada card exibe as três regras de calibragem, com a regra vigente destacada.
- **Status Inicial do Indicador**: novo campo com a cor com que o indicador iniciou o ano (parâmetro de comparação). Pode ser definido no passo 1 do cadastro ou em lote.
- **Lançamento em Lote** (Gestão → Lote): selecione vários indicadores e aplique de uma vez o status inicial e/ou o status atual, ou copie o status atual para o inicial. Nada é gravado até clicar em **Salvar**.
- **Importar JSON** (Gestão → Importar): importa o mesmo formato gerado pelo botão **Exportar**. Indicadores com mesmo nome e secretaria são atualizados (preservando status inicial, ordem e progresso); os demais são criados.

## Dados iniciais

`seed/indicadores.json` contém os dados exportados do sistema atual em 04/12/2026 (53 indicadores). Na primeira execução, com o banco vazio, eles são carregados automaticamente.

## Executar

```bash
npm install
npm run build
npm start          # http://localhost:3000
```

Ou com Docker (`Dockerfile` incluso). O banco SQLite fica em `data/database.db`; monte esse diretório como volume para persistir os dados.

Variável opcional: `GEMINI_API_KEY` (assistente de IA).
