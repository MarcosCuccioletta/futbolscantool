/* ═══════════════════════════════════════════════════
   FUTBOLSCAN — MAIN APP CONTROLLER
   Ties together parser, charts, export
═══════════════════════════════════════════════════ */

(function () {

  // ── STATE ──────────────────────────────────────────
  let dataset = null;        // full parsed dataset
  let filteredData = null;   // after minutes filter
  let currentChartType = 'hbar';
  let chartRendered = false;
  let parsedInstruction = { player: null, context: null, raw: '' };
  let stripSlides = [];
  let currentSlideIndex = 0;
  let lastStripConfig = null;

  // ── DOM REFS ───────────────────────────────────────
  const $ = id => document.getElementById(id);
  const $$ = sel => document.querySelectorAll(sel);

  // ── INIT ───────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initTabs();
    initSettings();
    initInstruction();
    initUploadMode();
    initUpload();
    initOCR();
    initChartTypeButtons();
    initColorPalette();
    initGenerate();
    initExport();
    initAIAssistant();
    initPlayerImage();
    initSimilar();
  });

  // ── THEME ──────────────────────────────────────────
  function initTheme() {
    const btn = $('themeToggle');
    const saved = localStorage.getItem('fs_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    btn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('fs_theme', next);
    });
  }

  // ── SETTINGS MODAL ────────────────────────────────
  function initSettings() {
    const modal = $('settingsModal');
    const openBtn = $('settingsBtn');
    const closeBtn = $('closeSettings');
    const saveBtn = $('saveApiKey');
    const keyInput = $('apiKeyInput');
    const toggleBtn = $('toggleApiKey');
    const statusEl = $('apiKeyStatus');

    // Load saved key
    const saved = localStorage.getItem('fs_api_key') || '';
    if (saved) {
      keyInput.value = saved;
      statusEl.textContent = 'API key guardada ✓';
      statusEl.className = 'api-key-status ok';
    }

    openBtn.addEventListener('click', () => modal.classList.remove('hidden'));
    closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', e => { if (e.target === modal) modal.classList.add('hidden'); });

    toggleBtn.addEventListener('click', () => {
      keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
    });

    saveBtn.addEventListener('click', () => {
      const key = keyInput.value.trim();
      if (!key) {
        statusEl.textContent = 'Ingresá una API key válida';
        statusEl.className = 'api-key-status err';
        return;
      }
      if (!key.startsWith('sk-ant-')) {
        statusEl.textContent = 'La key debe empezar con sk-ant-...';
        statusEl.className = 'api-key-status err';
        return;
      }
      localStorage.setItem('fs_api_key', key);
      statusEl.textContent = 'API key guardada correctamente ✓';
      statusEl.className = 'api-key-status ok';
      toast('success', 'API key guardada');
      setTimeout(() => modal.classList.add('hidden'), 800);
    });
  }

  function getApiKey() { return localStorage.getItem('fs_api_key') || ''; }
  function getOcrModel() { return ($('ocrModel') || {}).value || 'claude-sonnet-4-6'; }

  // ── TABS ───────────────────────────────────────────
  function initTabs() {
    $$('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        $$('.nav-btn').forEach(b => b.classList.remove('active'));
        $$('.tab-pane').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        $('tab-' + tab).classList.add('active');
      });
    });
  }

  function switchTab(tab) {
    $$('.nav-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    $$('.tab-pane').forEach(p => {
      p.classList.toggle('active', p.id === 'tab-' + tab);
    });
  }

  // ── INSTRUCTION PARSER ────────────────────────────
  function initInstruction() {
    const input = $('userInstruction');
    if (!input) return;

    input.addEventListener('input', () => {
      parsedInstruction = parseInstruction(input.value);
      renderInstructionTags(parsedInstruction);
    });

    // Auto-expand textarea
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = input.scrollHeight + 'px';
    });
  }

  function parseInstruction(text) {
    if (!text.trim()) return { player: null, context: null, raw: '' };

    const raw = text.trim();
    let player = null;
    let context = null;

    // Detect player name patterns:
    // "jugador: X", "destacar: X", "analizar: X", "player: X", "jugador a destacar: X"
    const playerPatterns = [
      /(?:jugador[^:]*|player[^:]*|destacar[^:]*|analizar[^:]*|highlight[^:]*):\s*([A-ZÁÉÍÓÚÑ][^\n·,;]+)/i,
      /(?:enfocado en|focus on|para|sobre)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñA-Z\s.'-]{2,30})/i,
    ];

    for (const re of playerPatterns) {
      const m = raw.match(re);
      if (m) {
        player = m[1].trim().replace(/[·,;].*$/, '').trim();
        break;
      }
    }

    // Everything else = context
    const contextText = raw
      .replace(/(?:jugador[^:]*|destacar[^:]*|analizar[^:]*|player[^:]*):\s*[^\n·,;]+[·,;]?/i, '')
      .trim()
      .replace(/^[·,;\s]+|[·,;\s]+$/g, '')
      .trim();

    if (contextText.length > 3) context = contextText;

    return { player, context, raw };
  }

  function renderInstructionTags({ player, context }) {
    const tagsEl = $('instructionTags');
    if (!tagsEl) return;
    tagsEl.innerHTML = '';

    if (player) {
      const tag = document.createElement('div');
      tag.className = 'instruction-tag player';
      tag.innerHTML = `
        <svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3.465 14.493a1.23 1.23 0 0 0 .41 1.412A9.957 9.957 0 0 0 10 18c2.31 0 4.438-.784 6.131-2.1.43-.333.604-.903.408-1.41a7.002 7.002 0 0 0-13.074.003Z"/></svg>
        ${escHtml(player)}
      `;
      tagsEl.appendChild(tag);
    }

    if (context) {
      const tag = document.createElement('div');
      tag.className = 'instruction-tag context';
      tag.innerHTML = `
        <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v12a1 1 0 1 1 0 2h-3a1 1 0 0 1-1-1v-2a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v2a1 1 0 0 1-1 1H4a2 2 0 0 1-2-2V4Z" clip-rule="evenodd"/></svg>
        ${escHtml(context.length > 60 ? context.slice(0, 58) + '…' : context)}
      `;
      tagsEl.appendChild(tag);
    }
  }

  // ── UPLOAD MODE TOGGLE ────────────────────────────
  function initUploadMode() {
    $$('.umode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.umode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const mode = btn.dataset.mode;
        $('modeFile').classList.toggle('hidden', mode !== 'file');
        $('modeImage').classList.toggle('hidden', mode !== 'image');
      });
    });
  }

  // ── UPLOAD ─────────────────────────────────────────
  function initUpload() {
    const zone = $('uploadZone');
    const fileInput = $('fileInput');
    const browseBtn = $('browseBtn');
    const changeFileBtn = $('changeFileBtn');
    const goVisualizeBtn = $('goVisualizeBtn');
    const applyFilterBtn = $('applyFilterBtn');

    browseBtn.addEventListener('click', e => { e.stopPropagation(); fileInput.click(); });
    zone.addEventListener('click', () => fileInput.click());

    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    });

    fileInput.addEventListener('change', e => {
      if (e.target.files[0]) handleFile(e.target.files[0]);
    });

    changeFileBtn.addEventListener('click', () => {
      $('dataPreview').classList.add('hidden');
      $('uploadZone').classList.remove('hidden');
      dataset = null;
      filteredData = null;
      fileInput.value = '';
    });

    goVisualizeBtn.addEventListener('click', () => {
      if (!dataset) {
        toast('error', 'Primero cargá un archivo de datos');
        return;
      }
      try {
        applyDataFilter();
        switchTab('visualize');
        buildChartConfig(currentChartType);
        applyInstructionToCard();
        // Sincronizar filtro rápido con el valor del tab de datos
        const vizMins = $('vizMinMinutes');
        const mainMins = $('minMinutes');
        if (vizMins && mainMins) vizMins.value = mainMins.value;
        const countEl = $('vizFilterCount');
        if (countEl && filteredData) countEl.textContent = `${filteredData.length} jugadores`;
        toast('success', `${(filteredData || dataset.data).length} jugadores listos para visualizar`);
      } catch (err) {
        console.error('Error al visualizar:', err);
        toast('error', 'Error al cargar la vista: ' + err.message);
      }
    });

    applyFilterBtn.addEventListener('click', () => {
      try {
        applyDataFilter();
        toast('success', `${filteredData.length} jugadores tras el filtro`);
      } catch (err) {
        toast('error', err.message);
      }
    });
  }

  async function handleFile(file) {
    const zone = $('uploadZone');

    // Mostrar spinner
    zone.classList.remove('hidden');
    $('dataPreview').classList.add('hidden');
    zone.innerHTML = `
      <div class="upload-content" style="text-align:center; padding:48px 32px;">
        <div class="spinner"></div>
        <p style="margin-top:16px; color:var(--text-secondary); font-family:'Barlow',sans-serif;">
          Leyendo <strong>${escHtml(file.name)}</strong>…
        </p>
      </div>
    `;

    try {
      dataset = await Parser.parseFile(file);

      if (!dataset || !dataset.data || dataset.data.length === 0) {
        throw new Error('El archivo está vacío o no tiene datos válidos');
      }

      // Derivar métricas automáticamente
      const derived = MetricsEngine.derive(dataset);

      // Restaurar zona de upload y mostrar preview
      zone.classList.add('hidden');
      zone.innerHTML = ''; // limpiar para próxima vez
      renderDataPreview(file, dataset);
      $('dataPreview').classList.remove('hidden');
      populateSimilarTab(dataset);

      const derivedMsg = derived.length > 0 ? ` · +${derived.length} métricas ⚡` : '';
      toast('success', `${dataset.data.length} jugadores · ${dataset.headers.length} columnas${derivedMsg}`);

    } catch (err) {
      console.error('Error parsing file:', err);
      zone.classList.remove('hidden');
      zone.innerHTML = `
        <div class="upload-content" style="text-align:center; padding:48px 32px;">
          <div class="upload-icon-wrap" style="color:var(--accent); margin: 0 auto 20px; width:64px; height:64px;">
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5">
              <circle cx="24" cy="24" r="20"/>
              <line x1="24" y1="14" x2="24" y2="26"/>
              <circle cx="24" cy="32" r="2" fill="currentColor"/>
            </svg>
          </div>
          <h2 class="upload-title" style="color:var(--accent)">No se pudo leer el archivo</h2>
          <p class="upload-subtitle">${escHtml(err.message)}</p>
          <button class="btn-primary" id="retryUploadBtn">Intentar con otro archivo</button>
        </div>
      `;
      const retryBtn = $('retryUploadBtn');
      if (retryBtn) retryBtn.addEventListener('click', () => {
        $('fileInput').click();
      });
      toast('error', err.message);
    }
  }

  function renderDataPreview(file, ds) {
    $('dataFilename').textContent = file.name;
    $('dataStats').textContent = `${ds.data.length} jugadores · ${ds.headers.length} columnas`;

    // Populate column selectors
    populateSelect($('playerCol'), ds.headers, ds.detected.playerCol);
    populateSelect($('positionCol'), ['—', ...ds.headers], ds.detected.positionCol);
    populateSelect($('teamCol'), ['—', ...ds.headers], ds.detected.teamCol);

    if (ds.detected.minutesCol) {
      const val = ds.data[0]?.[ds.detected.minutesCol];
      // leave minMinutes at default 0
    }

    renderTablePreview(ds.data.slice(0, 100), ds.headers);
  }

  function renderTablePreview(rows, headers) {
    const thead = $('tableHead');
    const tbody = $('tableBody');

    thead.innerHTML = '<tr>' + headers.map(h =>
      `<th>${escHtml(h)}</th>`
    ).join('') + '</tr>';

    tbody.innerHTML = rows.slice(0, 50).map((row, i) =>
      '<tr>' + headers.map(h => {
        const v = row[h];
        const isNum = typeof v === 'number';
        return `<td class="${isNum ? 'col-number' : ''}">${escHtml(v !== null && v !== undefined ? String(v) : '—')}</td>`;
      }).join('') + '</tr>'
    ).join('');
  }

  function applyDataFilter() {
    if (!dataset) return;

    const playerColEl = $('playerCol');
    const playerCol = playerColEl ? playerColEl.value : dataset.detected.playerCol;
    const minMins = parseInt(($('minMinutes') || {}).value, 10) || 0;
    const minutesCol = dataset.detected.minutesCol;

    if (playerCol) dataset.detected.playerCol = playerCol;

    const posEl = $('positionCol');
    const posVal = posEl ? posEl.value : '';
    dataset.detected.positionCol = (!posVal || posVal === '—') ? null : posVal;

    const teamEl = $('teamCol');
    const teamVal = teamEl ? teamEl.value : '';
    dataset.detected.teamCol = (!teamVal || teamVal === '—') ? null : teamVal;

    filteredData = Parser.filterByMinutes(dataset, minutesCol, minMins);
    if (!filteredData || filteredData.length === 0) {
      filteredData = dataset.data; // fallback: sin filtro
    }

    // Update preview (solo si el elemento existe y es visible)
    const statsEl = $('dataStats');
    if (statsEl) statsEl.textContent = `${filteredData.length} jugadores · ${dataset.headers.length} columnas`;
    renderTablePreview(filteredData.slice(0, 50), dataset.headers);
  }

  // Pre-carga el subtítulo de la tarjeta con el contexto de la instrucción
  function applyInstructionToCard() {
    if (!parsedInstruction.raw) return;
    const subEl = $('cardSubtitle');
    if (subEl && !subEl.value && parsedInstruction.context) {
      subEl.value = parsedInstruction.context;
    }
  }

  // ── CHART TYPE BUTTONS ─────────────────────────────
  function initChartTypeButtons() {
    $$('.ct-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.ct-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentChartType = btn.dataset.chart;
        buildChartConfig(currentChartType);
        chartRendered = false;
      });
    });
  }

  // ── CHART CONFIG BUILDER ───────────────────────────
  function buildChartConfig(type) {
    const cfgEl = $('chartConfig');
    if (!cfgEl) return;

    if (!dataset) {
      cfgEl.innerHTML = `
        <div class="cfg-block-title">Configuración</div>
        <p class="cfg-empty-msg">Primero cargá un archivo de datos</p>
      `;
      return;
    }

    const data = filteredData || dataset.data;

    // Si numericCols está vacío, intentar inferirlo del primer row
    let numCols = dataset.numericCols || [];
    if (numCols.length === 0) {
      // Fallback: todas las columnas que no sean la de jugador
      numCols = dataset.headers.filter(h => h !== dataset.detected.playerCol);
    }
    if (numCols.length === 0) numCols = dataset.headers;

    const playerCol = dataset.detected.playerCol || dataset.headers[0];
    const players = Parser.uniqueValues(data, playerCol);

    // Auto-detect player from instruction (fuzzy match against dataset)
    const detectedPlayer = resolvePlayerFromInstruction(players, parsedInstruction.player);

    // Percentiles del jugador detectado → hints en los selectores de métricas
    const hintPlayer = detectedPlayer || players[0];
    const pctHints   = computePlayerPercentiles(hintPlayer, data, playerCol, numCols);
    const hasHints   = hintPlayer && Object.keys(pctHints).length > 0;

    cfgEl.innerHTML = '<div class="cfg-block-title">Configuración</div>'
      + (hasHints ? `<div class="hint-player-banner">
          <span class="hint-dot" style="background:#22C55E"></span>
          <span class="hint-dot" style="background:#EAB308"></span>
          <span class="hint-dot" style="background:#EF4444"></span>
          Percentiles de <strong>${escHtml(hintPlayer)}</strong> en el dataset
         </div>` : '');

    if (type === 'hbar' || type === 'vbar') {
      cfgEl.innerHTML += `
        <div class="cfg-field">
          <label>Métrica</label>
          ${buildSelect('cfgMetric', numCols, numCols[0])}
        </div>
        <div class="cfg-field">
          <label>Jugador destacado</label>
          ${buildSelect('cfgHighlight', ['— Ninguno —', ...players], detectedPlayer || players[0])}
        </div>
        <div class="cfg-field">
          <label>Top N jugadores</label>
          <input type="number" id="cfgTopN" value="15" min="5" max="50">
        </div>
        <div class="cfg-field">
          <label>Ordenar</label>
          <select id="cfgSortDir">
            <option value="desc">Mayor a menor</option>
            <option value="asc">Menor a mayor</option>
          </select>
        </div>
        <div class="cfg-field">
          <label>Mostrar línea promedio</label>
          <select id="cfgShowAvg">
            <option value="1">Sí</option>
            <option value="0">No</option>
          </select>
        </div>
      `;

    } else if (type === 'scatter') {
      cfgEl.innerHTML += `
        <div class="cfg-field">
          <label>Eje X (métrica)</label>
          ${buildSelect('cfgMetricX', numCols, numCols[0])}
        </div>
        <div class="cfg-field">
          <label>Eje Y (métrica)</label>
          ${buildSelect('cfgMetricY', numCols, numCols[1] || numCols[0])}
        </div>
        <div class="cfg-field">
          <label>Color por métrica <small style="color:var(--text-muted)">(opcional)</small></label>
          ${buildSelect('cfgColorMetric', ['— Sin colorear —', ...numCols], '— Sin colorear —')}
        </div>
        <div class="cfg-field">
          <label>Jugador destacado</label>
          ${buildSelect('cfgHighlight', ['— Ninguno —', ...players], detectedPlayer || players[0])}
        </div>
        <div class="cfg-field">
          <label>Líneas de promedio</label>
          <select id="cfgShowQuad">
            <option value="1">Mostrar</option>
            <option value="0">Ocultar</option>
          </select>
        </div>
        <div class="cfg-field">
          <label>Recortar ejes <small style="color:var(--text-muted)">(dejar vacío = auto)</small></label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px">
            <input type="number" id="cfgXMin" placeholder="X mín" style="font-size:12px">
            <input type="number" id="cfgXMax" placeholder="X máx" style="font-size:12px">
            <input type="number" id="cfgYMin" placeholder="Y mín" style="font-size:12px">
            <input type="number" id="cfgYMax" placeholder="Y máx" style="font-size:12px">
          </div>
        </div>
      `;

    } else if (type === 'radar') {
      cfgEl.innerHTML += `
        <div class="cfg-field">
          <label>Jugador principal</label>
          ${buildSelect('cfgPlayer1', players, detectedPlayer || players[0])}
        </div>
        <div class="cfg-field">
          <label>Comparar con</label>
          ${buildSelect('cfgPlayer2', ['— Solo 1 jugador —', '⌀ Promedio del dataset', ...players], '⌀ Promedio del dataset')}
        </div>
        <div class="cfg-field">
          <label>Métricas (seleccioná entre 3 y 12)</label>
          <div id="cfgRadarMetrics">
            ${buildMetricCheckboxes(numCols, 8, pctHints)}
          </div>
          <button class="select-all-metrics-btn" onclick="toggleAllMetrics('cfgRadarMetrics', ${JSON.stringify(numCols)})">Seleccionar todas</button>
        </div>
      `;

    } else if (type === 'percentile') {
      cfgEl.innerHTML += `
        <div class="cfg-field">
          <label>Jugador</label>
          ${buildSelect('cfgPlayer1', players, detectedPlayer || players[0])}
        </div>
        <div class="cfg-field">
          <label>Métricas para el perfil</label>
          <div id="cfgPercMetrics">
            ${buildMetricCheckboxes(numCols, 10, pctHints)}
          </div>
          <button class="select-all-metrics-btn" onclick="toggleAllMetrics('cfgPercMetrics', ${JSON.stringify(numCols)})">Seleccionar todas</button>
        </div>
      `;

    } else if (type === 'table') {
      cfgEl.innerHTML += `
        <div class="cfg-field">
          <label>Columnas a mostrar</label>
          <div id="cfgTableCols">
            ${buildColumnCheckboxes(dataset.headers, playerCol, numCols, numCols[0])}
          </div>
          <small class="cfg-hint">Toca ↕ en una métrica numérica para ordenar por ella</small>
        </div>
        <div class="cfg-field">
          <label>Orden</label>
          <select id="cfgSortDir">
            <option value="desc">Mayor → Menor</option>
            <option value="asc">Menor → Mayor</option>
          </select>
        </div>
        <div class="cfg-field">
          <label>Jugador destacado</label>
          ${buildSelect('cfgHighlight', ['— Ninguno —', ...players], detectedPlayer || players[0])}
        </div>
        <div class="cfg-field">
          <label>Top N filas</label>
          <input type="number" id="cfgTopN" value="15" min="5" max="50">
        </div>
      `;

    } else if (type === 'strip') {
      cfgEl.innerHTML += `
        <div class="cfg-field">
          <label>Jugador destacado</label>
          ${buildSelect('cfgHighlight', ['— Ninguno —', ...players], detectedPlayer || players[0])}
        </div>
        <div class="cfg-field">
          <label>Métricas (una franja por métrica)</label>
          <div id="cfgStripMetrics">
            ${buildMetricCheckboxes(numCols, 5, pctHints)}
          </div>
          <button class="select-all-metrics-btn" onclick="toggleAllMetrics('cfgStripMetrics', ${JSON.stringify(numCols)})">Seleccionar todas</button>
        </div>
      `;
    }
  }

  // Busca el jugador más parecido al texto detectado en la instrucción
  function resolvePlayerFromInstruction(players, instructionPlayer) {
    if (!instructionPlayer || !players.length) return null;

    const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const target = norm(instructionPlayer);

    // Exact match first
    const exact = players.find(p => norm(p) === target);
    if (exact) return exact;

    // Contains match (e.g., "Núñez" matches "D. Núñez")
    const contains = players.find(p => norm(p).includes(target) || target.includes(norm(p)));
    if (contains) return contains;

    // Partial word match (apellido)
    const words = target.split(/\s+/);
    const partial = players.find(p => words.some(w => w.length > 3 && norm(p).includes(w)));
    if (partial) return partial;

    return null;
  }

  // ── PERCENTILES DEL JUGADOR DESTACADO (hints para métricas) ──────────
  function computePlayerPercentiles(player, data, playerCol, numericCols) {
    if (!player || !data.length) return {};
    const row = data.find(r => r[playerCol] === player);
    if (!row) return {};
    const result = {};
    numericCols.forEach(col => {
      const vals = data.map(r => parseFloat(r[col])).filter(v => !isNaN(v)).sort((a, b) => a - b);
      const pVal = parseFloat(row[col]);
      if (!isNaN(pVal) && vals.length > 0) {
        result[col] = Math.round((vals.filter(v => v <= pVal).length / vals.length) * 100);
      }
    });
    return result;
  }

  function updatePercentileHints(player) {
    if (!dataset || !player) return;
    const data = filteredData || dataset.data;
    const playerCol = dataset.detected.playerCol;
    const numCols = dataset.numericCols || [];
    const hints = computePlayerPercentiles(player, data, playerCol, numCols);

    ['cfgRadarMetrics', 'cfgPercMetrics', 'cfgStripMetrics'].forEach(cid => {
      const container = $(cid);
      if (!container) return;
      container.querySelectorAll('.metric-check-row').forEach(row => {
        const cb = row.querySelector('input[type="checkbox"]');
        const dot = row.querySelector('.metric-pct-dot');
        if (!cb || !dot) return;
        const p = hints[cb.value];
        if (p !== undefined) {
          const color = p >= 66 ? '#22C55E' : p >= 33 ? '#EAB308' : '#EF4444';
          dot.style.background = color;
          dot.title = `${p}° percentil · ${p >= 66 ? 'Alto' : p >= 33 ? 'Medio' : 'Bajo'}`;
        }
      });
    });

    const banner = document.querySelector('.hint-player-banner strong');
    if (banner) banner.textContent = player;
  }

  function buildSelect(id, options, defaultVal) {
    const opts = options.map(o => `<option value="${escAttr(o)}" ${o === defaultVal ? 'selected' : ''}>${escHtml(o)}</option>`).join('');
    return `<select id="${id}">${opts}</select>`;
  }

  // percentiles = { colName: 0-100 } opcional — muestra dot de color
  function buildMetricCheckboxes(cols, maxChecked, percentiles) {
    return cols.map((col, i) => {
      let hint = '';
      if (percentiles && percentiles[col] !== undefined) {
        const p = percentiles[col];
        const color = p >= 66 ? '#22C55E' : p >= 33 ? '#EAB308' : '#EF4444';
        const label = p >= 66 ? 'Alto' : p >= 33 ? 'Medio' : 'Bajo';
        hint = `<span class="metric-pct-dot" style="background:${color}" title="${p}° percentil · ${label}"></span>`;
      }
      return `
        <div class="metric-check-row">
          <input type="checkbox" id="mc_${i}" value="${escAttr(col)}" ${i < maxChecked ? 'checked' : ''}>
          <label for="mc_${i}">${escHtml(col)}</label>
          ${hint}
        </div>
      `;
    }).join('');
  }

  // Para tablas: checkboxes con botón de sort integrado
  function buildColumnCheckboxes(cols, playerCol, numCols, firstSort) {
    const sortDefault = firstSort || cols.find(c => numCols && numCols.includes(c)) || cols[0];
    return cols.map((col, i) => {
      const checked = i < 5 || col === playerCol;
      const isNumeric = numCols && numCols.includes(col);
      const isSort = col === sortDefault;
      return `
        <div class="metric-check-row">
          <input type="checkbox" id="cc_${i}" value="${escAttr(col)}" ${checked ? 'checked' : ''}>
          <label for="cc_${i}">${escHtml(col)}</label>
          ${isNumeric ? `<button class="sort-col-btn${isSort ? ' active' : ''}" data-col="${escAttr(col)}" title="Ordenar por esta columna" type="button">↕</button>` : ''}
        </div>
      `;
    }).join('');
  }

  // Exposed globally for inline onclick
  window.toggleAllMetrics = function(containerId, cols) {
    const container = $(containerId);
    const checks = container.querySelectorAll('input[type="checkbox"]');
    const allChecked = Array.from(checks).every(c => c.checked);
    checks.forEach(c => c.checked = !allChecked);
  };

  // ── GENERATE ───────────────────────────────────────
  function initGenerate() {
    $('generateBtn').addEventListener('click', generateChart);

    // Live update card text
    ['cardTitle', 'cardSubtitle'].forEach(id => {
      $(id).addEventListener('input', updateCardText);
    });
    $('exportFormat').addEventListener('change', updateFormatIndicator);

    // Live percentile hints update when player selector changes
    $('chartConfig').addEventListener('change', e => {
      if (!dataset) return;
      const id = e.target.id;
      if (id === 'cfgHighlight' || id === 'cfgPlayer1') {
        const player = e.target.value;
        if (player && player !== '— Ninguno —' && player !== '— Solo 1 jugador —') {
          updatePercentileHints(player);
        }
      }
    });

    // Sort-col-btn delegation (table config)
    document.addEventListener('click', e => {
      if (e.target.classList.contains('sort-col-btn')) {
        const container = e.target.closest('#cfgTableCols');
        if (container) {
          container.querySelectorAll('.sort-col-btn').forEach(b => b.classList.remove('active'));
          e.target.classList.add('active');
        }
      }
    });

    // Carousel navigation (strip chart)
    const prevBtn = $('prevSlide');
    const nextBtn = $('nextSlide');
    if (prevBtn) prevBtn.addEventListener('click', () => navigateStrip(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => navigateStrip(1));

    // Filtro rápido de minutos en tab visualizar
    const vizFilterBtn = $('vizApplyFilterBtn');
    const vizMinsInput = $('vizMinMinutes');
    if (vizFilterBtn) {
      vizFilterBtn.addEventListener('click', () => {
        if (!dataset) { toast('error', 'Primero cargá datos en la tab Datos'); return; }
        const mins = parseInt(vizMinsInput.value, 10) || 0;
        // Sync with data tab input too
        const mainMins = $('minMinutes');
        if (mainMins) mainMins.value = mins;
        dataset.detected.minutesCol = dataset.detected.minutesCol;
        filteredData = Parser.filterByMinutes(dataset, dataset.detected.minutesCol, mins);
        if (!filteredData || filteredData.length === 0) filteredData = dataset.data;
        const countEl = $('vizFilterCount');
        if (countEl) countEl.textContent = `${filteredData.length} jugadores`;
        buildChartConfig(currentChartType);
        toast('success', `Filtro aplicado: ${filteredData.length} jugadores`);
      });
    }
  }

  function updateCardText() {
    const title = $('cardTitle').value || 'TÍTULO DEL GRÁFICO';
    const sub = $('cardSubtitle').value || 'Subtítulo · Contexto';

    $('ccTitle').textContent = title;
    $('ccSubtitle').textContent = sub;
  }

  function updateFormatIndicator() {
    const fmt = $('exportFormat').value;
    const [w, h] = fmt.split('-');
    $('previewDimTag').textContent = `${w} × ${h}`;
  }

  function getCheckedValues(containerId) {
    const el = $(containerId);
    if (!el) return [];
    return Array.from(el.querySelectorAll('input[type="checkbox"]:checked')).map(c => c.value);
  }

  function getVal(id) {
    const el = $(id);
    return el ? el.value : null;
  }

  function generateChart() {
    if (!dataset) {
      toast('error', 'Primero cargá un archivo de datos');
      switchTab('upload');
      return;
    }

    const data = filteredData || dataset.data;
    const playerCol = dataset.detected.playerCol;
    const highlightColor = $('highlightColor').value;
    const baseColor = $('baseColor').value;
    const config = {
      playerCol,
      highlightColor,
      baseColor,
    };

    // Per-chart config
    if (currentChartType === 'hbar' || currentChartType === 'vbar') {
      config.metric = getVal('cfgMetric');
      const hl = getVal('cfgHighlight');
      config.highlightPlayer = hl === '— Ninguno —' ? null : hl;
      config.topN = parseInt(getVal('cfgTopN') || '15');
      config.sortDir = getVal('cfgSortDir') || 'desc';
      config.showAvg = getVal('cfgShowAvg') === '1';
      if (!config.metric) { toast('error', 'Seleccioná una métrica'); return; }

    } else if (currentChartType === 'scatter') {
      config.metricX = getVal('cfgMetricX');
      config.metricY = getVal('cfgMetricY');
      const hl = getVal('cfgHighlight');
      config.highlightPlayer = hl === '— Ninguno —' ? null : hl;
      config.showQuadrants = getVal('cfgShowQuad') === '1';
      const cm = getVal('cfgColorMetric');
      config.colorMetric = (!cm || cm === '— Sin colorear —') ? null : cm;
      const xMinV = parseFloat($('cfgXMin')?.value); config.xMin = isNaN(xMinV) ? undefined : xMinV;
      const xMaxV = parseFloat($('cfgXMax')?.value); config.xMax = isNaN(xMaxV) ? undefined : xMaxV;
      const yMinV = parseFloat($('cfgYMin')?.value); config.yMin = isNaN(yMinV) ? undefined : yMinV;
      const yMaxV = parseFloat($('cfgYMax')?.value); config.yMax = isNaN(yMaxV) ? undefined : yMaxV;
      if (!config.metricX || !config.metricY) { toast('error', 'Seleccioná métricas X e Y'); return; }

    } else if (currentChartType === 'radar') {
      config.player1 = getVal('cfgPlayer1');
      const p2 = getVal('cfgPlayer2');
      config.metrics = getCheckedValues('cfgRadarMetrics');
      if (!config.player1) { toast('error', 'Seleccioná un jugador'); return; }
      if (config.metrics.length < 3) { toast('error', 'Seleccioná al menos 3 métricas'); return; }

      if (!p2 || p2 === '— Solo 1 jugador —') {
        config.player2 = null;
      } else if (p2 === '⌀ Promedio del dataset') {
        // Calcular fila promedio del dataset para las métricas seleccionadas
        config.player2 = null;
        const avgRow = {};
        config.metrics.forEach(m => {
          const vals = data.map(r => parseFloat(r[m])).filter(v => !isNaN(v));
          avgRow[m] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        });
        config.player2Row = avgRow;
        config.player2Label = '⌀ Promedio';
      } else {
        config.player2 = p2;
      }

    } else if (currentChartType === 'percentile') {
      config.player1 = getVal('cfgPlayer1');
      config.metrics = getCheckedValues('cfgPercMetrics');
      if (!config.player1) { toast('error', 'Seleccioná un jugador'); return; }
      if (config.metrics.length === 0) { toast('error', 'Seleccioná al menos 1 métrica'); return; }

    } else if (currentChartType === 'table') {
      config.cols = getCheckedValues('cfgTableCols');
      // Read sort column from active ↕ button (integrated sort), fallback to first numeric col
      const activeSortBtn = document.querySelector('#cfgTableCols .sort-col-btn.active');
      const numericHeaders = (dataset.numericCols || []);
      config.sortCol = activeSortBtn ? activeSortBtn.dataset.col : (numericHeaders[0] || config.cols[1] || config.cols[0]);
      config.sortDir = getVal('cfgSortDir') || 'desc';
      const hl = getVal('cfgHighlight');
      config.highlightPlayer = hl === '— Ninguno —' ? null : hl;
      config.topN = parseInt(getVal('cfgTopN') || '15');
      if (config.cols.length === 0) { toast('error', 'Seleccioná al menos 1 columna'); return; }

    } else if (currentChartType === 'strip') {
      const hl = getVal('cfgHighlight');
      config.highlightPlayer = hl === '— Ninguno —' ? null : hl;
      const allMetrics = getCheckedValues('cfgStripMetrics');
      if (allMetrics.length === 0) { toast('error', 'Seleccioná al menos 1 métrica'); return; }
      // Build slides: max 2 metrics per slide
      stripSlides = [];
      for (let i = 0; i < allMetrics.length; i += 2) stripSlides.push(allMetrics.slice(i, i + 2));
      currentSlideIndex = 0;
      config.metrics = stripSlides[0];
    }

    // Show card
    const card = $('chartCard');
    const placeholder = $('previewPlaceholder');
    card.classList.remove('hidden');
    placeholder.classList.add('hidden');

    // Update card text
    updateCardText();

    // Set card dimensions for preview
    const fmtKey = $('exportFormat').value;
    const fmt = Exporter.getFormat(fmtKey);
    const stageW = $('previewStage').offsetWidth || 800;
    const maxW = Math.min(stageW - 48, 720);
    const scale = maxW / fmt.w;
    const previewH = fmt.h * scale;
    card.style.width = maxW + 'px';

    // Strip auto-sizing: 1 panel ≈ 130px
    let bodyH;
    if (currentChartType === 'strip' && config.metrics) {
      bodyH = Math.max(200, config.metrics.length * 130 + 30);
      card.style.height = (bodyH + 96) + 'px';
    } else {
      card.style.height = previewH + 'px';
      bodyH = Math.max(200, previewH - 96);
    }
    $('ccBody').style.height = bodyH + 'px';

    // Pass explicit dimensions so charts don't rely on offsetWidth
    config.chartW = maxW - 32;
    config.chartH = bodyH - 16;

    // Store config for carousel re-renders
    if (currentChartType === 'strip') {
      lastStripConfig = { ...config };
      const carouselNav = $('carouselNav');
      if (carouselNav) {
        carouselNav.classList.toggle('hidden', stripSlides.length <= 1);
        $('slideCounter').textContent = `1 / ${stripSlides.length}`;
      }
    } else {
      const carouselNav = $('carouselNav');
      if (carouselNav) carouselNav.classList.add('hidden');
    }

    // Render into cc-body
    Charts.render(currentChartType, $('ccBody'), data, config);
    chartRendered = true;

    toast('success', 'Gráfico generado');
  }

  // ── STRIP CAROUSEL ─────────────────────────────────
  function navigateStrip(delta) {
    if (!lastStripConfig || stripSlides.length === 0) return;
    currentSlideIndex = (currentSlideIndex + delta + stripSlides.length) % stripSlides.length;
    $('slideCounter').textContent = `${currentSlideIndex + 1} / ${stripSlides.length}`;

    const slideMetrics = stripSlides[currentSlideIndex];
    const config = { ...lastStripConfig, metrics: slideMetrics };
    const bodyH = Math.max(200, slideMetrics.length * 130 + 30);

    const card = $('chartCard');
    card.style.height = (bodyH + 96) + 'px';
    $('ccBody').style.height = bodyH + 'px';
    config.chartH = bodyH - 16;

    const data = filteredData || dataset.data;
    Charts.render('strip', $('ccBody'), data, config);
  }

  // ── PLAYER IMAGE OVERLAY ───────────────────────────
  function initPlayerImage() {
    const input = $('playerImgInput');
    const drop = $('playerImgDrop');
    const cfg = $('playerImgCfg');
    const overlay = $('playerImgOverlay');
    const img = $('playerImg');
    const sizeSlider = $('playerImgSize');
    const sizeVal = $('playerImgSizeVal');
    const opacitySlider = $('playerImgOpacity');
    const opacityVal = $('playerImgOpacityVal');
    const removeBtn = $('removePlayerImg');
    if (!input || !overlay || !img) return;

    let currentPos = 'mid-right';

    const POS_STYLES = {
      'top-left':    { top:'10px', left:'10px', right:'', bottom:'', transform:'none' },
      'top-center':  { top:'10px', left:'50%',  right:'', bottom:'', transform:'translateX(-50%)' },
      'top-right':   { top:'10px', right:'10px',left:'',  bottom:'', transform:'none' },
      'mid-left':    { top:'50%',  left:'10px', right:'', bottom:'', transform:'translateY(-50%)' },
      'mid-right':   { top:'50%',  right:'10px',left:'',  bottom:'', transform:'translateY(-50%)' },
      'mid-right2':  { top:'50%',  left:'50%',  right:'', bottom:'', transform:'translate(-50%,-50%)' },
      'bot-left':    { bottom:'10px', left:'10px',  right:'', top:'', transform:'none' },
      'bot-center':  { bottom:'10px', left:'50%',   right:'', top:'', transform:'translateX(-50%)' },
      'bot-right':   { bottom:'10px', right:'10px', left:'',  top:'', transform:'none' },
    };

    function applyPos(pos) {
      const s = POS_STYLES[pos] || POS_STYLES['mid-right'];
      Object.assign(overlay.style, { top: s.top||'', right: s.right||'', bottom: s.bottom||'', left: s.left||'', transform: s.transform||'' });
    }

    function loadImage(file) {
      if (!file || !file.type.startsWith('image/')) { toast('error', 'Formato no soportado'); return; }
      const url = URL.createObjectURL(file);
      img.src = url;
      img.style.width = sizeSlider.value + 'px';
      img.style.opacity = (parseInt(opacitySlider.value) / 100).toFixed(2);
      overlay.style.display = 'block';
      applyPos(currentPos);
      drop.classList.add('has-img');
      cfg.classList.remove('hidden');
      drop.querySelector('span').textContent = file.name.slice(0, 22) + (file.name.length > 22 ? '…' : '');
    }

    input.addEventListener('change', e => { if (e.target.files[0]) loadImage(e.target.files[0]); });

    // Drag onto drop zone
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('drag-over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('drag-over'));
    drop.addEventListener('drop', e => {
      e.preventDefault(); drop.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file) loadImage(file);
    });

    // Position grid
    $$('.pos-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.pos-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentPos = btn.dataset.pos;
        applyPos(currentPos);
      });
    });

    // Size
    sizeSlider.addEventListener('input', () => {
      img.style.width = sizeSlider.value + 'px';
      sizeVal.textContent = sizeSlider.value + 'px';
    });

    // Opacity
    opacitySlider.addEventListener('input', () => {
      img.style.opacity = (parseInt(opacitySlider.value) / 100).toFixed(2);
      opacityVal.textContent = opacitySlider.value + '%';
    });

    // Remove
    removeBtn.addEventListener('click', () => {
      img.src = '';
      overlay.style.display = 'none';
      cfg.classList.add('hidden');
      drop.classList.remove('has-img');
      drop.querySelector('span').textContent = 'PNG del jugador · clic o arrastrá';
      input.value = '';
    });
  }

  // ── AI ASSISTANT ───────────────────────────────────
  function initAIAssistant() {
    const toggleBtn = $('aiToggleBtn');
    const panel = $('aiChatPanel');
    const chevron = $('aiChevron');
    const sendBtn = $('aiSendBtn');
    const inputEl = $('aiChatInput');
    const noKeyEl = $('aiNoKey');
    const openSettings = $('aiOpenSettings');
    if (!toggleBtn) return;

    // Toggle panel
    toggleBtn.addEventListener('click', () => {
      panel.classList.toggle('hidden');
      chevron.textContent = panel.classList.contains('hidden') ? '▼' : '▲';
      // Check API key on open
      if (!panel.classList.contains('hidden')) {
        const hasKey = !!getApiKey();
        if (noKeyEl) noKeyEl.classList.toggle('hidden', hasKey);
      }
    });

    if (openSettings) openSettings.addEventListener('click', () => { $('settingsBtn').click(); });

    // Send on button click
    sendBtn.addEventListener('click', sendAIMessage);
    // Send on Ctrl+Enter
    inputEl.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') sendAIMessage();
    });
  }

  async function sendAIMessage() {
    const inputEl = $('aiChatInput');
    const messagesEl = $('aiMessages');
    const sendBtn = $('aiSendBtn');
    const msg = inputEl.value.trim();
    if (!msg) return;
    if (!getApiKey()) { toast('error', 'Configurá tu API key en Ajustes'); return; }

    inputEl.value = '';

    // Add user message
    addAIMessage('user', msg);

    // Disable send while loading
    sendBtn.disabled = true;
    const loadingEl = addAIMessage('loading', '…');

    try {
      const context = buildAIContext();
      const result = await callAIAssistant(msg, context);

      loadingEl.remove();
      if (result.error) {
        addAIMessage('error', 'Error: ' + result.error);
      } else {
        // Strip <CAMBIOS> block from visible text
        const visibleText = result.text.replace(/<CAMBIOS>[\s\S]*?<\/CAMBIOS>/g, '').trim();
        addAIMessage('bot', visibleText);

        const changes = parseAIChanges(result.text);
        if (changes) applyAIChanges(changes);
      }
    } catch (e) {
      loadingEl.remove();
      addAIMessage('error', 'Error inesperado: ' + e.message);
    } finally {
      sendBtn.disabled = false;
    }
  }

  function addAIMessage(type, text) {
    const messagesEl = $('aiMessages');
    const div = document.createElement('div');
    div.className = `ai-msg ai-msg-${type}`;
    if (type === 'loading') {
      div.innerHTML = '<span class="ai-typing"><span></span><span></span><span></span></span>';
    } else {
      div.textContent = text;
    }
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return div;
  }

  function buildAIContext() {
    const data = filteredData || (dataset ? dataset.data : []);
    const numCols = dataset ? (dataset.numericCols || []) : [];
    const playerCol = dataset ? (dataset.detected.playerCol || dataset.headers[0]) : '';
    const players = dataset ? Parser.uniqueValues(data, playerCol) : [];

    const metrics = getCheckedValues('cfgRadarMetrics').length
      ? getCheckedValues('cfgRadarMetrics')
      : getCheckedValues('cfgPercMetrics').length
        ? getCheckedValues('cfgPercMetrics')
        : getCheckedValues('cfgStripMetrics');

    return {
      chartType: currentChartType,
      highlightPlayer: getVal('cfgHighlight'),
      metrics,
      metric: getVal('cfgMetric'),
      metricX: getVal('cfgMetricX'),
      metricY: getVal('cfgMetricY'),
      colorMetric: getVal('cfgColorMetric'),
      availableMetrics: numCols,
      players: players.slice(0, 20),
      title: ($('cardTitle') || {}).value || '',
      subtitle: ($('cardSubtitle') || {}).value || '',
    };
  }

  async function callAIAssistant(userMessage, context) {
    const apiKey = getApiKey();

    const systemPrompt = `Sos el asistente de FutbolScan, experto en análisis de datos de fútbol sudamericano.

Contexto del gráfico actual:
- Tipo: ${context.chartType} (hbar=barras horiz, vbar=barras vert, scatter=dispersión, radar=radar, percentile=perfil, table=tabla, strip=franja)
- Título: "${context.title}"
- Subtítulo: "${context.subtitle}"
- Jugador destacado: ${context.highlightPlayer || 'ninguno'}
- Métricas seleccionadas: ${(context.metrics || []).slice(0,8).join(', ')}
- Métrica principal: ${context.metric || context.metricX || '—'}
- Métricas disponibles: ${context.availableMetrics.slice(0, 25).join(', ')}
- Jugadores disponibles: ${context.players.join(', ')}

Cuando el usuario pida modificaciones, incluí EXACTAMENTE al final de tu respuesta:
<CAMBIOS>
{"campo": valor}
</CAMBIOS>

Campos modificables: title (string), subtitle (string), highlightColor ("#hex"), baseColor ("#hex"), highlightPlayer (string o null), metrics (array de strings), metric (string), topN (número), sortDir ("asc"/"desc"), metricX (string), metricY (string), colorMetric (string o null).
Solo incluí los campos que realmente cambien. Respondé en español, de forma concisa y experta en fútbol.`;

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 800,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMessage }]
      })
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.error?.message || `HTTP ${resp.status}`);
    }
    const data = await resp.json();
    return { text: data.content[0]?.text || '' };
  }

  function parseAIChanges(text) {
    const m = text.match(/<CAMBIOS>\s*([\s\S]*?)\s*<\/CAMBIOS>/);
    if (!m) return null;
    try { return JSON.parse(m[1]); } catch { return null; }
  }

  function applyAIChanges(changes) {
    if (!changes || typeof changes !== 'object') return;
    let needsRerender = false;

    if (changes.title != null) {
      const el = $('cardTitle'); if (el) el.value = changes.title;
    }
    if (changes.subtitle != null) {
      const el = $('cardSubtitle'); if (el) el.value = changes.subtitle;
    }
    if (changes.title != null || changes.subtitle != null) updateCardText();

    if (changes.highlightColor) {
      const el = $('highlightColor'); if (el) el.value = changes.highlightColor;
      const prev = $('previewHighlight'); if (prev) prev.style.background = changes.highlightColor;
      needsRerender = true;
    }
    if (changes.baseColor) {
      const el = $('baseColor'); if (el) el.value = changes.baseColor;
      const prev = $('previewBase'); if (prev) prev.style.background = changes.baseColor;
      needsRerender = true;
    }
    if (changes.highlightPlayer !== undefined) {
      const sel = $('cfgHighlight');
      if (sel) {
        const opt = Array.from(sel.options).find(o => o.value === changes.highlightPlayer || (changes.highlightPlayer === null && o.value === '— Ninguno —'));
        if (opt) sel.value = opt.value;
        needsRerender = true;
      }
    }
    if (changes.topN != null) { const el = $('cfgTopN'); if (el) { el.value = changes.topN; needsRerender = true; } }
    if (changes.sortDir) { const el = $('cfgSortDir'); if (el) { el.value = changes.sortDir; needsRerender = true; } }
    if (changes.metric) { const el = $('cfgMetric'); if (el) { el.value = changes.metric; needsRerender = true; } }
    if (changes.metricX) { const el = $('cfgMetricX'); if (el) { el.value = changes.metricX; needsRerender = true; } }
    if (changes.metricY) { const el = $('cfgMetricY'); if (el) { el.value = changes.metricY; needsRerender = true; } }
    if (changes.colorMetric !== undefined) { const el = $('cfgColorMetric'); if (el) { el.value = changes.colorMetric || '— Sin colorear —'; needsRerender = true; } }
    if (Array.isArray(changes.metrics)) {
      ['cfgRadarMetrics', 'cfgPercMetrics', 'cfgStripMetrics'].forEach(cid => {
        const c = $(cid); if (!c) return;
        c.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.checked = changes.metrics.includes(cb.value); });
      });
      needsRerender = true;
    }

    if (needsRerender && chartRendered) generateChart();
  }

  // ── EXPORT ─────────────────────────────────────────
  function initExport() {
    $('exportBtn').addEventListener('click', async () => {
      if (!chartRendered) { toast('error', 'Primero generá el gráfico'); return; }
      const fmtKey   = $('exportFormat').value;
      const title    = ($('cardTitle').value || 'futbolscan').toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
      const filename = `futbolscan_${title}_${fmtKey}.png`;
      toast('success', 'Exportando en alta resolución…');
      try {
        await Exporter.exportCard($('chartCard'), fmtKey, filename);
        toast('success', '¡Imagen PNG descargada!');
      } catch (err) {
        const isFileProto = location.protocol === 'file:';
        const msg = isFileProto
          ? 'Para exportar usá: py server.py (abre en navegador vía HTTP)'
          : 'Error al exportar: ' + err.message;
        toast('error', msg);
      }
    });

    const copyBtn = $('copyBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        if (!chartRendered) { toast('error', 'Primero generá el gráfico'); return; }
        toast('success', 'Copiando imagen…');
        try {
          const result = await Exporter.copyToClipboard($('chartCard'));
          if (result.ok) {
            toast('success', '¡Imagen copiada al portapapeles!');
          } else if (result.reason === 'no-api') {
            toast('error', 'Tu navegador no soporta copiar imágenes. Usá Exportar PNG.');
          } else {
            toast('error', 'No se pudo copiar (necesita HTTPS o localhost). Usá python server.py');
          }
        } catch (err) {
          toast('error', 'Error al copiar: ' + err.message);
        }
      });
    }
  }

  // ── OCR — IMAGE DATA EXTRACTION ───────────────────
  let currentImageFile = null;

  function initOCR() {
    const dropZone = $('imageDropZone');
    const imageInput = $('imageInput');
    const browseImageBtn = $('browseImageBtn');
    const changeImageBtn = $('changeImageBtn');
    const extractBtn = $('extractOcrBtn');
    const reExtractBtn = $('reExtractBtn');
    const loadBtn = $('loadOcrDataBtn');
    const noKeyMsg = $('ocrNoKeyMsg');

    // Check API key presence on load
    checkOcrKeyStatus();

    browseImageBtn.addEventListener('click', e => { e.stopPropagation(); imageInput.click(); });
    changeImageBtn.addEventListener('click', e => { e.stopPropagation(); imageInput.click(); });
    dropZone.addEventListener('click', () => { if (!currentImageFile) imageInput.click(); });

    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
    dropZone.addEventListener('drop', e => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) loadImagePreview(file);
      else toast('error', 'Arrastrá una imagen (PNG, JPG, WEBP...)');
    });

    imageInput.addEventListener('change', e => {
      if (e.target.files[0]) loadImagePreview(e.target.files[0]);
    });

    extractBtn.addEventListener('click', runOCR);
    reExtractBtn.addEventListener('click', runOCR);

    loadBtn.addEventListener('click', () => {
      const csv = $('ocrCsvEditor').value.trim();
      if (!csv) { toast('error', 'No hay datos para cargar'); return; }
      loadCSVString(csv, 'imagen_ocr.csv');
      // Switch to file mode to show data
      $$('.umode-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.mode === 'file');
      });
      $('modeFile').classList.remove('hidden');
      $('modeImage').classList.add('hidden');
    });
  }

  function checkOcrKeyStatus() {
    const key = getApiKey();
    const msg = $('ocrNoKeyMsg');
    if (msg) msg.classList.toggle('hidden', !!key);
  }

  function loadImagePreview(file) {
    currentImageFile = file;
    const url = URL.createObjectURL(file);
    $('imagePreviewEl').src = url;
    $('imageDropContent').classList.add('hidden');
    $('imagePreviewWrap').classList.remove('hidden');
    // Show/hide no-key message
    checkOcrKeyStatus();
  }

  async function runOCR() {
    if (!currentImageFile) { toast('error', 'Primero seleccioná una imagen'); return; }
    const apiKey = getApiKey();
    if (!apiKey) {
      $('settingsBtn').click();
      toast('error', 'Configurá tu API key primero');
      return;
    }

    const hint = $('ocrHint').value;
    const context = $('ocrContext').value;
    const model = getOcrModel();

    // Show loading
    $('ocrEmpty').classList.add('hidden');
    $('ocrResult').classList.add('hidden');
    $('ocrLoading').classList.remove('hidden');
    $('ocrLoadingMsg').textContent = 'Claude está analizando la imagen…';

    try {
      const csv = await OCR.extractFromImage(currentImageFile, apiKey, model, hint, context);
      const rowCount = OCR.countRows(csv);

      $('ocrLoading').classList.add('hidden');
      $('ocrCsvEditor').value = csv;
      $('ocrRowsCount').textContent = `${rowCount} fila${rowCount !== 1 ? 's' : ''} extraída${rowCount !== 1 ? 's' : ''}`;
      $('ocrResult').classList.remove('hidden');

      toast('success', `Datos extraídos: ${rowCount} jugadores/filas`);
    } catch (err) {
      $('ocrLoading').classList.add('hidden');
      $('ocrEmpty').classList.remove('hidden');
      toast('error', err.message);
    }
  }

  function loadCSVString(csvString, filename) {
    // Use PapaParse to parse the CSV string
    const result = Papa.parse(csvString, { header: false, skipEmptyLines: true });
    if (!result.data || result.data.length < 2) {
      toast('error', 'CSV inválido o sin datos suficientes');
      return;
    }

    try {
      // Process via Parser's internal processData (we call parseCSV on a blob)
      const blob = new Blob([csvString], { type: 'text/csv' });
      const file = new File([blob], filename, { type: 'text/csv' });

      handleFile(file);
    } catch (err) {
      toast('error', 'Error al cargar: ' + err.message);
    }
  }

  // ── SIMILAR PLAYERS ────────────────────────────────
  function initSimilar() {
    $('findSimilarBtn').addEventListener('click', findSimilarPlayers);
  }

  function populateSimilarTab(ds) {
    const data = filteredData || ds.data;
    const playerCol = ds.detected.playerCol;
    const posCol = ds.detected.positionCol;

    const players = Parser.uniqueValues(data, playerCol);
    const refEl = $('refPlayer');
    refEl.innerHTML = players.map(p => `<option value="${escAttr(p)}">${escHtml(p)}</option>`).join('');

    // Position filter
    const posFilter = $('similarPosFilter');
    if (posCol) {
      const positions = Parser.uniqueValues(data, posCol);
      posFilter.innerHTML = '<option value="">Todas las posiciones</option>' +
        positions.map(p => `<option value="${escAttr(p)}">${escHtml(p)}</option>`).join('');
    }

    // Metrics checkboxes
    const metricsList = $('metricsList');
    metricsList.innerHTML = ds.numericCols.map((col, i) => `
      <div class="metric-check-row">
        <input type="checkbox" id="sm_${i}" value="${escAttr(col)}" ${i < 10 ? 'checked' : ''}>
        <label for="sm_${i}">${escHtml(col)}</label>
      </div>
    `).join('');
  }

  function findSimilarPlayers() {
    if (!dataset) {
      toast('error', 'Primero cargá un archivo de datos');
      return;
    }

    const data = filteredData || dataset.data;
    const playerCol = dataset.detected.playerCol;
    const posCol = dataset.detected.positionCol;
    const teamCol = dataset.detected.teamCol;

    const refName = $('refPlayer').value;
    const count = parseInt($('similarCount').value) || 8;
    const posFilter = $('similarPosFilter').value;
    const metrics = getCheckedValues('metricsList');

    if (!refName) { toast('error', 'Seleccioná un jugador de referencia'); return; }
    if (metrics.length === 0) { toast('error', 'Seleccioná al menos 1 métrica'); return; }

    const refRow = data.find(r => r[playerCol] === refName);
    if (!refRow) { toast('error', 'Jugador no encontrado en el dataset'); return; }

    // Optional position filter
    let pool = posFilter && posCol
      ? data.filter(r => r[posCol] === posFilter && r[playerCol] !== refName)
      : data.filter(r => r[playerCol] !== refName);

    // Compute z-scores for normalization
    const stats = metrics.map(m => {
      const vals = data.map(r => parseFloat(r[m])).filter(v => !isNaN(v));
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const std = Math.sqrt(vals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / vals.length) || 1;
      return { metric: m, mean, std };
    });

    const refVec = stats.map(s => (parseFloat(refRow[s.metric]) - s.mean) / s.std);

    const similarities = pool.map(row => {
      const vec = stats.map(s => (parseFloat(row[s.metric]) - s.mean) / s.std);
      const dist = Math.sqrt(
        refVec.reduce((sum, v, i) => sum + Math.pow(v - (isNaN(vec[i]) ? 0 : vec[i]), 2), 0)
      );
      const maxDist = Math.sqrt(metrics.length * 4); // approx max z-score dist
      const similarity = Math.max(0, Math.min(100, Math.round((1 - dist / maxDist) * 100)));
      return { row, dist, similarity };
    });

    similarities.sort((a, b) => a.dist - b.dist);
    const top = similarities.slice(0, count);

    renderSimilarResults(refRow, top, playerCol, posCol, teamCol, metrics);
  }

  function renderSimilarResults(refRow, results, playerCol, posCol, teamCol, metrics) {
    const panel = $('similarResultsPanel');
    const name = refRow[playerCol];
    const pos = posCol ? refRow[posCol] : '';
    const team = teamCol ? refRow[teamCol] : '';

    let html = `
      <div class="similar-ref-card">
        <div class="similar-ref-label">Jugador de referencia</div>
        <div class="similar-ref-name">${escHtml(name)}</div>
        <div class="similar-ref-info">${[pos, team].filter(Boolean).join(' · ')}</div>
      </div>
      <div class="similar-list">
    `;

    results.forEach((r, i) => {
      const p = r.row;
      const pname = p[playerCol];
      const ppos = posCol ? p[posCol] : '';
      const pteam = teamCol ? p[teamCol] : '';
      const sim = r.similarity;

      html += `
        <div class="similar-player-card">
          <div class="sim-rank">${i + 1}</div>
          <div class="sim-info">
            <div class="sim-name">${escHtml(pname)}</div>
            <div class="sim-details">${[ppos, pteam].filter(Boolean).join(' · ')}</div>
          </div>
          <div class="sim-score-bar">
            <div class="sim-bar-wrap">
              <div class="sim-bar-fill" style="width:${sim}%"></div>
            </div>
            <span class="sim-pct">${sim}%</span>
          </div>
        </div>
      `;
    });

    html += '</div>';
    panel.innerHTML = html;
    toast('success', `${results.length} jugadores similares encontrados`);
  }

  // ── TOAST ──────────────────────────────────────────
  function toast(type, msg) {
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;

    const icon = type === 'success'
      ? '<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd"/></svg>'
      : '<svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clip-rule="evenodd"/></svg>';

    el.innerHTML = `${icon}<span>${escHtml(msg)}</span>`;
    container.appendChild(el);

    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(20px)';
      el.style.transition = 'all 0.3s';
      setTimeout(() => el.remove(), 350);
    }, 3500);
  }

  // ── UTILS ──────────────────────────────────────────
  function escHtml(s) {
    if (s === null || s === undefined) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escAttr(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // ── COLOR PALETTE ───────────────────────────────────
  function initColorPalette() {
    const PALETTE = [
      // Rojos
      '#7F1D1D','#991B1B','#B91C1C','#DC2626','#EF4444','#F87171','#E30613','#C8102E',
      // Naranja / Amarillo
      '#C2410C','#EA580C','#F97316','#FB923C','#FBBF24','#FCD34D','#FFD700','#D4AF37',
      // Verde
      '#14532D','#166534','#15803D','#16A34A','#22C55E','#4ADE80','#006E3F','#00A651',
      // Azul claro / Celeste
      '#0C4A6E','#0284C7','#0EA5E9','#38BDF8','#7DD3FC','#00A2E8','#6CABDD','#93C5FD',
      // Azul medio / oscuro
      '#1E3A5F','#1356A3','#1D4ED8','#2563EB','#3B82F6','#60A5FA','#003087','#1A237E',
      // Neutros
      '#171717','#404040','#525252','#737373','#A3A3A3','#D4D4D4','#F5F5F5','#FFFFFF',
    ];

    const swatchesEl = $('colorSwatches');
    if (!swatchesEl) return;

    let activeSlot = 'highlight';
    const slotColors = { highlight: '#C41E1E', base: '#5A5A5A' };

    const slotHL   = $('slotHighlight');
    const slotBase = $('slotBase');
    const prevHL   = $('previewHighlight');
    const prevBase = $('previewBase');
    const hlInput  = $('highlightColor');
    const bsInput  = $('baseColor');
    const custPicker = $('customColorPicker');
    const custBtn  = $('customColorBtn');

    // Construir swatches
    PALETTE.forEach(color => {
      const btn = document.createElement('button');
      btn.className = 'color-swatch';
      btn.style.background = color;
      btn.title = color;
      btn.addEventListener('click', () => applyColor(color));
      swatchesEl.appendChild(btn);
    });

    function applyColor(color) {
      slotColors[activeSlot] = color;
      if (activeSlot === 'highlight') {
        prevHL.style.background = color;
        hlInput.value = toHex(color);
      } else {
        prevBase.style.background = color;
        bsInput.value = toHex(color);
      }
      // Marcar swatch activo
      swatchesEl.querySelectorAll('.color-swatch').forEach(s => {
        s.classList.toggle('selected', toHex(s.style.background) === toHex(color));
      });
    }

    function setActiveSlot(slot) {
      activeSlot = slot;
      slotHL.classList.toggle('active', slot === 'highlight');
      slotBase.classList.toggle('active', slot === 'base');
      // Resaltar swatch del color actual
      const cur = slotColors[slot];
      swatchesEl.querySelectorAll('.color-swatch').forEach(s => {
        s.classList.toggle('selected', toHex(s.style.background) === toHex(cur));
      });
    }

    slotHL.addEventListener('click', () => setActiveSlot('highlight'));
    slotBase.addEventListener('click', () => setActiveSlot('base'));

    custBtn.addEventListener('click', () => {
      custPicker.value = toHex(slotColors[activeSlot]);
      custPicker.click();
    });
    custPicker.addEventListener('input', e => applyColor(e.target.value));

    // Inicializar selección
    setActiveSlot('highlight');
  }

  function toHex(color) {
    if (!color) return '#000000';
    if (color.startsWith('#') && color.length === 7) return color.toLowerCase();
    // Convertir rgb(...) a hex
    const m = color.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
    if (m) return '#' + [m[1],m[2],m[3]].map(x => parseInt(x).toString(16).padStart(2,'0')).join('');
    return color.toLowerCase();
  }

  function populateSelect(el, options, defaultVal) {
    if (!el) return;
    el.innerHTML = options.map(o => {
      const val = o || '';
      return `<option value="${escAttr(val)}" ${val === defaultVal ? 'selected' : ''}>${escHtml(val)}</option>`;
    }).join('');
  }

})();
