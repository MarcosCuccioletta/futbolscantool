/* ═══════════════════════════════════════
   FUTBOLSCAN — CHART RENDERER
   All chart types — HiDPI, modern aesthetics
═══════════════════════════════════════ */

const Charts = (() => {

  let currentChart = null;

  const COLORS = {
    highlight: '#C41E1E',
    base: '#5A5A5A',
    grid: 'rgba(255,255,255,0.06)',
    text: 'rgba(255,255,255,0.45)',
    textBright: 'rgba(255,255,255,0.88)',
    bg: '#141414',
    axis: 'rgba(255,255,255,0.1)',
    panelBg: 'rgba(255,255,255,0.025)',
    panelBorder: 'rgba(255,255,255,0.07)',
    avgLine: 'rgba(255,255,255,0.28)',
    tickText: 'rgba(255,255,255,0.22)',
    labelText: 'rgba(255,255,255,0.38)',
  };

  const DPR = () => Math.min(window.devicePixelRatio || 1, 3);

  function updateThemeColors() {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    COLORS.grid       = isLight ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.06)';
    COLORS.text       = isLight ? 'rgba(0,0,0,0.5)'  : 'rgba(255,255,255,0.45)';
    COLORS.textBright = isLight ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.88)';
    COLORS.bg         = isLight ? '#F0F0F0'           : '#141414';
    COLORS.axis       = isLight ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.1)';
    COLORS.panelBg    = isLight ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.025)';
    COLORS.panelBorder= isLight ? 'rgba(0,0,0,0.1)'  : 'rgba(255,255,255,0.07)';
    COLORS.avgLine    = isLight ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.28)';
    COLORS.tickText   = isLight ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.22)';
    COLORS.labelText  = isLight ? 'rgba(0,0,0,0.5)'  : 'rgba(255,255,255,0.38)';
  }

  function destroyCurrentChart() {
    if (currentChart) { currentChart.destroy(); currentChart = null; }
  }

  function applyColors(h, b) {
    if (h) COLORS.highlight = h;
    if (b) COLORS.base = b;
  }

  // helper for table highlight
  function hexToRgba(hex, alpha) {
    const r = parseInt((hex || '#C41E1E').slice(1,3), 16) || 196;
    const g = parseInt((hex || '#C41E1E').slice(3,5), 16) || 30;
    const b = parseInt((hex || '#C41E1E').slice(5,7), 16) || 30;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // Crea un canvas HiDPI con ctx ya escalado
  function makeCanvas(w, h) {
    const dpr = DPR();
    const cvs = document.createElement('canvas');
    cvs.width  = Math.round(w * dpr);
    cvs.height = Math.round(h * dpr);
    cvs.style.width  = w + 'px';
    cvs.style.height = h + 'px';
    cvs.style.display = 'block';
    const ctx = cvs.getContext('2d');
    ctx.scale(dpr, dpr);
    return { cvs, ctx, dpr };
  }

  // ─── HORIZONTAL BAR ────────────────────────────────────────────────────
  function renderHBar(container, data, config) {
    destroyCurrentChart();
    container.innerHTML = '';

    const { metric, highlightPlayer, topN = 20, sortDir = 'desc',
            highlightColor, baseColor, playerCol, showAvg } = config;
    applyColors(highlightColor, baseColor);

    let rows = data
      .filter(r => r[metric] != null && !isNaN(parseFloat(r[metric])))
      .map(r => ({ ...r, _v: parseFloat(r[metric]) }));
    rows.sort((a, b) => sortDir === 'desc' ? b._v - a._v : a._v - b._v);
    const top = rows.slice(0, topN);

    const labels   = top.map(r => r[playerCol] || '—');
    const values   = top.map(r => r._v);
    const isHL     = top.map(r => r[playerCol] === highlightPlayer);
    const bgColors = isHL.map(h => h ? COLORS.highlight : COLORS.base + '99');

    const w = config.chartW || 660;
    const h = config.chartH || Math.max(280, top.length * 29);

    const cvs = document.createElement('canvas');
    cvs.width  = w; cvs.height = h;
    cvs.style.width = w + 'px'; cvs.style.height = h + 'px';
    cvs.style.display = 'block';
    container.appendChild(cvs);

    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const minV = Math.min(...values);
    const sugMin = minV > 0 ? Math.max(0, minV * 0.82) : minV * 1.18;

    currentChart = new Chart(cvs, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: bgColors,
          borderColor: isHL.map(h => h ? COLORS.highlight : 'transparent'),
          borderWidth: isHL.map(h => h ? 2 : 0),
          borderRadius: 4,
          borderSkipped: false,
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: false,
        animation: false,
        devicePixelRatio: DPR(),
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(20,20,20,0.95)',
            titleColor: COLORS.textBright,
            bodyColor: COLORS.text,
            borderColor: 'rgba(255,255,255,0.08)',
            borderWidth: 1,
            callbacks: { label: ctx => '  ' + formatVal(ctx.raw) }
          },
          ...(showAvg ? {
            annotation: {
              annotations: { avgLine: {
                type: 'line', xMin: avg, xMax: avg,
                borderColor: 'rgba(255,255,255,0.3)',
                borderWidth: 1.5, borderDash: [5, 4],
                label: { display: true, content: 'prom ' + formatVal(avg),
                  color: COLORS.text, font: { size: 10, family: "'Space Mono',monospace" },
                  position: 'start', backgroundColor: 'transparent' }
              }}
            }
          } : {})
        },
        scales: {
          x: {
            min: sugMin,
            grid: { color: COLORS.grid, drawBorder: false },
            ticks: {
              color: COLORS.text,
              font: { family: "'Space Mono',monospace", size: 9 },
              callback: v => formatVal(v)
            },
            border: { color: 'transparent' }
          },
          y: {
            grid: { display: false },
            ticks: {
              color: ctx => labels[ctx.index] === highlightPlayer ? COLORS.highlight : COLORS.textBright,
              font: ctx => ({
                family: "'Barlow Condensed',sans-serif",
                size: 12,
                weight: labels[ctx.index] === highlightPlayer ? '700' : '500'
              }),
              maxTicksLimit: topN,
            },
            border: { color: 'transparent' }
          }
        }
      }
    });
  }

  // ─── SCATTER PLOT ──────────────────────────────────────────────────────
  function renderScatter(container, data, config) {
    destroyCurrentChart();
    container.innerHTML = '';

    const { metricX, metricY, highlightPlayer, highlightColor, baseColor,
            playerCol, showQuadrants, colorMetric, xMin, xMax, yMin, yMax } = config;
    applyColors(highlightColor, baseColor);

    const filtered = data.filter(r =>
      !isNaN(parseFloat(r[metricX])) && !isNaN(parseFloat(r[metricY]))
    );
    if (filtered.length === 0) {
      container.innerHTML = '<p class="no-data-msg">No hay datos para mostrar</p>';
      return;
    }

    // Color gradient function (red→yellow→green by percentile of colorMetric)
    function lerpColor(t) {
      let r, g, b;
      if (t < 0.5) {
        const s = t * 2;
        r = Math.round(239 + (234 - 239) * s);
        g = Math.round(68  + (179 - 68) * s);
        b = Math.round(68  + (8   - 68) * s);
      } else {
        const s = (t - 0.5) * 2;
        r = Math.round(234 + (34  - 234) * s);
        g = Math.round(179 + (197 - 179) * s);
        b = Math.round(8   + (94  - 8)   * s);
      }
      return `rgb(${r},${g},${b})`;
    }

    let colorFnRow = () => COLORS.base + 'CC';
    let colorValsMap = null;
    if (colorMetric) {
      const vals = filtered.map(r => parseFloat(r[colorMetric])).filter(v => !isNaN(v)).sort((a, b) => a - b);
      const cMin = vals[0]; const cMax = vals[vals.length - 1]; const cRange = cMax - cMin || 1;
      colorValsMap = new Map(filtered.map(r => [r, parseFloat(r[colorMetric])]));
      colorFnRow = (row) => {
        const v = colorValsMap.get(row);
        if (isNaN(v)) return COLORS.base + 'CC';
        return lerpColor((v - cMin) / cRange);
      };
    }

    const regular = filtered.filter(r => r[playerCol] !== highlightPlayer);
    const highlighted = filtered.filter(r => r[playerCol] === highlightPlayer);

    const w = config.chartW || 600;
    const extraBottom = colorMetric ? 38 : 0;
    const h = (config.chartH || 500) - extraBottom;

    const cvs = document.createElement('canvas');
    cvs.width = w; cvs.height = h + extraBottom;
    cvs.style.width = w + 'px'; cvs.style.height = (h + extraBottom) + 'px';
    cvs.style.display = 'block';
    container.appendChild(cvs);

    currentChart = new Chart(cvs, {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'Jugadores',
            data: regular.map(r => ({ x: parseFloat(r[metricX]), y: parseFloat(r[metricY]), name: r[playerCol] })),
            backgroundColor: colorMetric ? regular.map(r => colorFnRow(r)) : regular.map(() => COLORS.base + 'B0'),
            borderColor: 'transparent',
            borderWidth: 0,
            pointRadius: 5.5,
            pointHoverRadius: 8,
          },
          {
            label: highlightPlayer || '—',
            data: highlighted.map(r => ({ x: parseFloat(r[metricX]), y: parseFloat(r[metricY]), name: r[playerCol] })),
            backgroundColor: COLORS.highlight,
            borderColor: '#FFFFFF',
            borderWidth: 2.5,
            pointRadius: 10,
            pointHoverRadius: 14,
          }
        ]
      },
      options: {
        responsive: false,
        animation: false,
        devicePixelRatio: DPR(),
        layout: { padding: { top: 10, right: 14, bottom: colorMetric ? 32 : 10, left: 6 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(10,10,10,0.95)',
            titleFont: { family: "'Barlow Condensed',sans-serif", size: 13, weight: '700' },
            bodyFont: { family: "'Space Mono',monospace", size: 10 },
            bodyColor: 'rgba(255,255,255,0.65)',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
            callbacks: {
              title: items => items[0].raw.name || '',
              label: ctx => ` ${metricX}: ${formatVal(ctx.raw.x)}   ${metricY}: ${formatVal(ctx.raw.y)}`
            }
          }
        },
        scales: {
          x: {
            ...(xMin != null ? { min: xMin } : { grace: '5%' }),
            ...(xMax != null ? { max: xMax } : {}),
            title: {
              display: true, text: metricX,
              color: COLORS.text,
              font: { family: "'Barlow Condensed',sans-serif", size: 12, weight: '700' },
              padding: { top: 6 }
            },
            grid: { color: COLORS.grid },
            ticks: {
              color: COLORS.text,
              font: { family: "'Space Mono',monospace", size: 9 },
              callback: v => formatVal(v), maxTicksLimit: 7
            },
            border: { color: COLORS.axis }
          },
          y: {
            ...(yMin != null ? { min: yMin } : { grace: '5%' }),
            ...(yMax != null ? { max: yMax } : {}),
            title: {
              display: true, text: metricY,
              color: COLORS.text,
              font: { family: "'Barlow Condensed',sans-serif", size: 12, weight: '700' }
            },
            grid: { color: COLORS.grid },
            ticks: {
              color: COLORS.text,
              font: { family: "'Space Mono',monospace", size: 9 },
              callback: v => formatVal(v), maxTicksLimit: 7
            },
            border: { color: COLORS.axis }
          }
        }
      },
      plugins: [{
        id: 'avgLines',
        afterDraw(chart) {
          if (!showQuadrants) return;
          const { ctx, chartArea: { left, right, top, bottom }, scales } = chart;
          const allX = filtered.map(r => parseFloat(r[metricX]));
          const allY = filtered.map(r => parseFloat(r[metricY]));
          const avgX = allX.reduce((a, b) => a + b, 0) / allX.length;
          const avgY = allY.reduce((a, b) => a + b, 0) / allY.length;
          const xPx = scales.x.getPixelForValue(avgX);
          const yPx = scales.y.getPixelForValue(avgY);
          ctx.save();
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
          ctx.beginPath(); ctx.moveTo(xPx, top); ctx.lineTo(xPx, bottom); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(left, yPx); ctx.lineTo(right, yPx); ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = "bold 9px 'Barlow Condensed',sans-serif";
          ctx.fillStyle = 'rgba(255,255,255,0.38)';
          ctx.textAlign = 'center'; ctx.fillText('Prom.', xPx, top - 3);
          ctx.restore();
        }
      }, {
        id: 'playerGlow',
        beforeDatasetsDraw(chart) {
          if (!highlighted.length) return;
          const { ctx, scales } = chart;
          highlighted.forEach(r => {
            const px = scales.x.getPixelForValue(parseFloat(r[metricX]));
            const py = scales.y.getPixelForValue(parseFloat(r[metricY]));
            const grad = ctx.createRadialGradient(px, py, 0, px, py, 26);
            grad.addColorStop(0, COLORS.highlight + '55');
            grad.addColorStop(1, 'transparent');
            ctx.fillStyle = grad;
            ctx.beginPath(); ctx.arc(px, py, 26, 0, Math.PI * 2); ctx.fill();
          });
        }
      }, {
        id: 'playerLabels',
        afterDatasetsDraw(chart) {
          if (!highlighted.length) return;
          const { ctx, chartArea, scales } = chart;
          highlighted.forEach(r => {
            const px = scales.x.getPixelForValue(parseFloat(r[metricX]));
            const py = scales.y.getPixelForValue(parseFloat(r[metricY]));
            const name = r[playerCol] || '';
            ctx.save();
            ctx.font = "bold 11px 'Barlow Condensed',sans-serif";
            const tw = ctx.measureText(name).width;
            // Clamp label so it never exits chart area left or right
            const lx = Math.max(chartArea.left + 4, Math.min(px + 14, chartArea.right - tw - 6));
            const ly = Math.max(chartArea.top + 14, Math.min(py - 1, chartArea.bottom - 4));
            const isLight = document.documentElement.getAttribute('data-theme') === 'light';
            ctx.fillStyle = isLight ? 'rgba(240,240,240,0.9)' : 'rgba(8,8,8,0.86)';
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(lx - 3, ly - 12, tw + 6, 15, 3) : ctx.rect(lx - 3, ly - 12, tw + 6, 15);
            ctx.fill();
            ctx.fillStyle = isLight ? '#111111' : '#FFFFFF';
            ctx.fillText(name, lx, ly - 1);
            ctx.restore();
          });
        }
      }, {
        id: 'colorLegend',
        afterDraw(chart) {
          if (!colorMetric) return;
          const { ctx, chartArea: { left, right, bottom: cb } } = chart;
          const barW = Math.min(180, right - left);
          const bx = left + (right - left - barW) / 2;
          const by = cb + 12;
          const grad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
          grad.addColorStop(0, '#EF4444'); grad.addColorStop(0.5, '#EAB308'); grad.addColorStop(1, '#22C55E');
          ctx.fillStyle = grad;
          ctx.beginPath();
          if (ctx.roundRect) { ctx.roundRect(bx, by, barW, 5, 2.5); } else { ctx.rect(bx, by, barW, 5); }
          ctx.fill();
          ctx.font = "9px 'Barlow Condensed',sans-serif";
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.textAlign = 'left';  ctx.fillText('Bajo', bx, by + 15);
          ctx.textAlign = 'center'; ctx.fillText(colorMetric.length > 20 ? colorMetric.slice(0,19)+'…' : colorMetric, bx + barW / 2, by + 15);
          ctx.textAlign = 'right'; ctx.fillText('Alto', bx + barW, by + 15);
        }
      }]
    });
  }

  // ─── RADAR CHART ───────────────────────────────────────────────────────
  function renderRadar(container, data, config) {
    destroyCurrentChart();
    container.innerHTML = '';

    const { player1, player2, metrics, highlightColor, baseColor, playerCol } = config;
    applyColors(highlightColor, baseColor);

    if (!metrics || metrics.length < 3) {
      container.innerHTML = '<p class="no-data-msg">Seleccioná al menos 3 métricas</p>';
      return;
    }

    const p1row = data.find(r => r[playerCol] === player1);
    let p2row = config.player2Row || (player2 ? data.find(r => r[playerCol] === player2) : null);
    if (!p1row) { container.innerHTML = '<p class="no-data-msg">Jugador no encontrado</p>'; return; }

    const metricStats = metrics.map(m => {
      const vals = data.map(r => parseFloat(r[m])).filter(v => !isNaN(v));
      return { metric: m, min: Math.min(...vals), max: Math.max(...vals) };
    });

    const norm = (val, s) => s.max === s.min ? 50 : Math.round(((val - s.min) / (s.max - s.min)) * 100);

    const p1vals = metricStats.map(s => norm(parseFloat(p1row[s.metric]) || 0, s));
    const p2vals = p2row ? metricStats.map(s => norm(parseFloat(p2row[s.metric]) || 0, s)) : null;

    // SIEMPRE cuadrado para evitar óvalos
    const size = Math.min(config.chartW || 560, config.chartH || 560);

    const cvs = document.createElement('canvas');
    cvs.width  = size; cvs.height = size;
    cvs.style.width  = size + 'px';
    cvs.style.height = size + 'px';
    cvs.style.display = 'block';
    cvs.style.margin  = '0 auto';
    container.appendChild(cvs);

    const datasets = [{
      label: player1,
      data: p1vals,
      backgroundColor: COLORS.highlight + '2A',
      borderColor: COLORS.highlight,
      borderWidth: 2.5,
      pointBackgroundColor: COLORS.highlight,
      pointBorderColor: '#FFFFFF',
      pointBorderWidth: 1.5,
      pointRadius: 4,
      pointHoverRadius: 6,
    }];

    if (p2vals) {
      datasets.push({
        label: config.player2Label || player2,
        data: p2vals,
        backgroundColor: COLORS.base + '22',
        borderColor: COLORS.base + 'CC',
        borderWidth: 1.8,
        pointBackgroundColor: COLORS.base,
        pointBorderColor: '#FFFFFF',
        pointBorderWidth: 1,
        pointRadius: 3,
        borderDash: [5, 4],
      });
    }

    currentChart = new Chart(cvs, {
      type: 'radar',
      data: { labels: metrics, datasets },
      options: {
        responsive: false,
        animation: false,
        devicePixelRatio: DPR(),
        scales: {
          r: {
            min: 0, max: 100,
            grid: { color: 'rgba(255,255,255,0.08)' },
            angleLines: { color: 'rgba(255,255,255,0.07)' },
            pointLabels: {
              color: COLORS.textBright,
              font: { family: "'Barlow Condensed',sans-serif", size: 11, weight: '600' },
              padding: 12,
              callback(label) {
                if (label.length <= 20) return label;
                const words = label.split(/\s+/);
                if (words.length === 1) return label;
                const mid = Math.ceil(words.length / 2);
                return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
              }
            },
            ticks: { display: false, stepSize: 25 },
            backgroundColor: 'transparent',
          }
        },
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: {
              color: COLORS.textBright,
              font: { family: "'Barlow Condensed',sans-serif", size: 13 },
              usePointStyle: true,
              pointStyleWidth: 10,
              padding: 16,
            }
          },
          tooltip: {
            backgroundColor: 'rgba(20,20,20,0.95)',
            titleColor: COLORS.textBright,
            bodyColor: COLORS.text,
            borderColor: 'rgba(255,255,255,0.08)',
            borderWidth: 1,
            callbacks: {
              label: ctx => ` ${ctx.dataset.label}: ${ctx.raw}%`
            }
          }
        }
      }
    });
  }

  // ─── VERTICAL BAR ──────────────────────────────────────────────────────
  function renderVBar(container, data, config) {
    destroyCurrentChart();
    container.innerHTML = '';

    const { metric, highlightPlayer, topN = 15, sortDir = 'desc',
            highlightColor, baseColor, playerCol } = config;
    applyColors(highlightColor, baseColor);

    let rows = data
      .filter(r => r[metric] != null && !isNaN(parseFloat(r[metric])))
      .map(r => ({ ...r, _v: parseFloat(r[metric]) }));
    rows.sort((a, b) => sortDir === 'desc' ? b._v - a._v : a._v - b._v);
    const top = rows.slice(0, topN);

    const labels    = top.map(r => (r[playerCol] || '—').split(' ').pop());
    const fullNames = top.map(r => r[playerCol] || '—');
    const values    = top.map(r => r._v);
    const isHL      = top.map(r => r[playerCol] === highlightPlayer);
    const bgColors  = isHL.map(h => h ? COLORS.highlight : COLORS.base + '88');

    const w = config.chartW || 660;
    const h = config.chartH || 380;

    const cvs = document.createElement('canvas');
    cvs.width = w; cvs.height = h;
    cvs.style.width = w + 'px'; cvs.style.height = h + 'px';
    cvs.style.display = 'block';
    container.appendChild(cvs);

    currentChart = new Chart(cvs, {
      type: 'bar',
      data: {
        labels,
        datasets: [{ data: values, backgroundColor: bgColors, borderRadius: 5, borderSkipped: false }]
      },
      options: {
        responsive: false,
        animation: false,
        devicePixelRatio: DPR(),
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: 'rgba(20,20,20,0.95)',
            titleColor: COLORS.textBright,
            bodyColor: COLORS.text,
            borderColor: 'rgba(255,255,255,0.08)',
            borderWidth: 1,
            callbacks: {
              title: ctx => fullNames[ctx[0].dataIndex],
              label: ctx => '  ' + formatVal(ctx.raw)
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: ctx => fullNames[ctx.index] === highlightPlayer ? COLORS.highlight : COLORS.textBright,
              font: { family: "'Barlow Condensed',sans-serif", size: 11 },
              maxRotation: 45,
            },
            border: { color: 'transparent' }
          },
          y: {
            grid: { color: COLORS.grid },
            ticks: { color: COLORS.text, font: { family: "'Space Mono',monospace", size: 9 }, callback: v => formatVal(v) },
            border: { color: 'transparent' }
          }
        }
      }
    });
  }

  // ─── PERCENTILE PROFILE ────────────────────────────────────────────────
  function renderPercentile(container, data, config) {
    destroyCurrentChart();
    container.innerHTML = '';

    const { player1, metrics, highlightColor, playerCol } = config;
    applyColors(highlightColor, null);

    if (!metrics || metrics.length === 0) {
      container.innerHTML = '<p class="no-data-msg">Seleccioná métricas para el perfil</p>';
      return;
    }

    const p1row = data.find(r => r[playerCol] === player1);
    if (!p1row) { container.innerHTML = '<p class="no-data-msg">Jugador no encontrado</p>'; return; }

    // Header jugador
    const header = document.createElement('div');
    header.style.cssText = [
      "font-family:'Bebas Neue',cursive", 'font-size:20px', 'letter-spacing:2px',
      'color:#fff', 'margin-bottom:14px', 'padding-bottom:10px',
      'border-bottom:1px solid rgba(255,255,255,0.08)',
    ].join(';');
    header.textContent = player1;
    container.appendChild(header);

    const wrap = document.createElement('div');
    wrap.className = 'percentile-chart';

    metrics.forEach(m => {
      const vals = data.map(r => parseFloat(r[m])).filter(v => !isNaN(v)).sort((a, b) => a - b);
      const pVal = parseFloat(p1row[m]);
      if (isNaN(pVal)) return;

      const rank = vals.filter(v => v <= pVal).length;
      const pct  = Math.round((rank / vals.length) * 100);

      let color;
      if (pct >= 80) color = '#22C55E';
      else if (pct >= 60) color = '#84CC16';
      else if (pct >= 40) color = '#EAB308';
      else if (pct >= 20) color = '#F97316';
      else color = '#EF4444';

      const row = document.createElement('div');
      row.className = 'perc-row';
      row.innerHTML = `
        <div class="perc-label" title="${m}">${m}</div>
        <div class="perc-track">
          <div class="perc-fill" style="width:${pct}%;--fill-color:${color};"></div>
        </div>
        <div class="perc-val" style="color:${color}">${pct}</div>
      `;
      wrap.appendChild(row);
    });

    container.appendChild(wrap);
  }

  // ─── TABLE ─────────────────────────────────────────────────────────────
  function renderTable(container, data, config) {
    destroyCurrentChart();
    container.innerHTML = '';

    const { cols, highlightPlayer, topN = 15, sortCol, sortDir = 'desc', playerCol } = config;
    if (!cols || cols.length === 0) {
      container.innerHTML = '<p class="no-data-msg">Seleccioná las columnas a mostrar</p>';
      return;
    }

    let sorted = [...data];
    if (sortCol) {
      sorted.sort((a, b) => {
        const va = parseFloat(a[sortCol]), vb = parseFloat(b[sortCol]);
        if (!isNaN(va) && !isNaN(vb)) return sortDir === 'desc' ? vb - va : va - vb;
        return String(a[sortCol]).localeCompare(String(b[sortCol]));
      });
    }
    const top = sorted.slice(0, topN);

    const table = document.createElement('table');
    table.className = 'chart-table';

    const thead = document.createElement('thead');
    const tr    = document.createElement('tr');
    tr.innerHTML = '<th class="col-rank">#</th>' + cols.map(c => `<th>${c}</th>`).join('');
    thead.appendChild(tr); table.appendChild(thead);

    const hlColor = config.highlightColor || COLORS.highlight;
    const tbody = document.createElement('tbody');
    top.forEach((row, i) => {
      const tr   = document.createElement('tr');
      const isHL = row[playerCol] === highlightPlayer;
      if (isHL) tr.style.background = hexToRgba(hlColor, 0.15);
      tr.innerHTML = `<td class="col-rank">${i + 1}</td>` + cols.map(c => {
        const val  = row[c];
        const isN  = !isNaN(parseFloat(val)) && isFinite(val);
        const cls  = c === playerCol ? 'col-name' : (isN ? 'col-num' : '');
        const style = (c === playerCol && isHL) ? ` style="color:${hlColor};font-weight:700"` : '';
        return `<td class="${cls}"${style}>${isN ? formatVal(parseFloat(val)) : (val || '—')}</td>`;
      }).join('');
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    container.appendChild(table);
  }

  // ─── STRIP / BEESWARM (1 métrica horizontal) ───────────────────────────
  function renderStrip(container, data, config) {
    destroyCurrentChart();
    container.innerHTML = '';

    const { metrics, highlightPlayer, highlightColor, baseColor, playerCol } = config;
    applyColors(highlightColor, baseColor);

    if (!metrics || metrics.length === 0) {
      container.innerHTML = '<p class="no-data-msg">Seleccioná al menos 1 métrica</p>';
      return;
    }

    const w = config.chartW || 640;

    // Wrapper ensures vertical stacking regardless of cc-body flex layout
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;flex-direction:column;gap:14px;width:100%;align-self:stretch;padding:4px 0';
    container.appendChild(wrapper);

    function hashStr(s) {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) h = (Math.imul(h ^ s.charCodeAt(i), 16777619)) >>> 0;
      return h;
    }
    function jitterY(name, metric, spread) {
      return ((hashStr(name + '|' + metric) % 1000) / 1000 - 0.5) * spread;
    }

    metrics.forEach(metric => {
      const rows = data.filter(r => r[metric] != null && !isNaN(parseFloat(r[metric])));
      if (rows.length === 0) return;

      const values = rows.map(r => parseFloat(r[metric]));
      const minV   = Math.min(...values);
      const maxV   = Math.max(...values);
      const avgV   = values.reduce((a, b) => a + b, 0) / values.length;
      const range  = maxV - minV || 1;

      const panel = document.createElement('div');
      panel.style.cssText = [
        `background:${COLORS.panelBg}`, `border:1px solid ${COLORS.panelBorder}`,
        'border-radius:10px', 'padding:12px 14px 10px', 'flex-shrink:0',
      ].join(';');

      const lbl = document.createElement('div');
      lbl.style.cssText = [
        "font-family:'Barlow Condensed',sans-serif", 'font-size:11px', 'font-weight:700',
        `color:${COLORS.text}`, 'text-transform:uppercase',
        'letter-spacing:0.6px', 'margin-bottom:8px',
      ].join(';');
      lbl.textContent = metric;
      panel.appendChild(lbl);

      const panelH = 72;
      const { cvs, ctx } = makeCanvas(w, panelH);

      const padL = 10, padR = 10, padT = 18, padB = 18;
      const plotW  = w - padL - padR;
      const midY   = padT + (panelH - padT - padB) / 2;
      const spread = panelH - padT - padB - 8;

      // Axis
      ctx.strokeStyle = COLORS.axis;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, panelH - padB); ctx.lineTo(w - padR, panelH - padB); ctx.stroke();

      // Ticks
      const ticks = 4;
      for (let i = 0; i <= ticks; i++) {
        const val = minV + range * i / ticks;
        const x   = padL + plotW * i / ticks;
        ctx.fillStyle = COLORS.tickText;
        ctx.font = "8px 'Space Mono',monospace";
        ctx.textAlign = 'center';
        ctx.fillText(formatVal(val), x, panelH - 3);
        ctx.strokeStyle = COLORS.grid;
        ctx.beginPath(); ctx.moveTo(x, padT - 4); ctx.lineTo(x, panelH - padB); ctx.stroke();
      }

      // Avg line
      const avgX = padL + (avgV - minV) / range * plotW;
      ctx.save();
      ctx.strokeStyle = COLORS.avgLine; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(avgX, padT - 4); ctx.lineTo(avgX, panelH - padB); ctx.stroke();
      ctx.restore();

      const lblX = avgX > w * 0.7 ? avgX - 4 : avgX + 4;
      ctx.fillStyle = COLORS.labelText;
      ctx.font = "bold 8px 'Space Mono',monospace";
      ctx.textAlign = avgX > w * 0.7 ? 'right' : 'left';
      ctx.fillText('prom: ' + formatVal(avgV), lblX, 11);

      // Regular dots
      rows.forEach(row => {
        const name = row[playerCol] || '';
        if (name === highlightPlayer) return;
        const val = parseFloat(row[metric]);
        const x   = padL + (val - minV) / range * plotW;
        const y   = midY + jitterY(name, metric, spread);
        ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.base + '80'; ctx.fill();
      });

      // Highlighted
      const hlRow = rows.find(r => (r[playerCol] || '') === highlightPlayer);
      if (hlRow) {
        const val = parseFloat(hlRow[metric]);
        const x   = padL + (val - minV) / range * plotW;
        const y   = midY + jitterY(highlightPlayer, metric, spread);

        const grd = ctx.createRadialGradient(x, y, 0, x, y, 16);
        grd.addColorStop(0, COLORS.highlight + '55'); grd.addColorStop(1, 'transparent');
        ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fillStyle = grd; ctx.fill();

        ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.highlight; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      }

      panel.appendChild(cvs);

      if (hlRow) {
        const val    = parseFloat(hlRow[metric]);
        const isAbove = val > avgV;
        const clr    = isAbove ? '#4ADE80' : '#F87171';
        const dir    = isAbove ? 'por encima' : val < avgV ? 'por debajo' : 'igual al';
        const txt    = document.createElement('div');
        txt.style.cssText = [
          "font-size:11px", "font-family:'Barlow',sans-serif",
          `color:${COLORS.text}`, 'margin-top:5px', 'line-height:1.4',
        ].join(';');
        txt.innerHTML = `<span style="color:${COLORS.highlight};font-weight:600">${highlightPlayer}</span>: `
          + `<strong style="color:${COLORS.textBright}">${formatVal(val)}</strong> — ${dir} del promedio `
          + `<span style="color:${clr}">(${formatVal(avgV)})</span>`;
        panel.appendChild(txt);
      }

      wrapper.appendChild(panel);
    });
  }

  // ─── FORMAT ────────────────────────────────────────────────────────────
  function formatVal(v) {
    if (v == null || isNaN(v)) return '—';
    const n = parseFloat(v);
    if (Number.isInteger(n)) return n.toString();
    if (Math.abs(n) >= 100) return n.toFixed(1);
    return n.toFixed(2);
  }

  // ─── DISPATCH ──────────────────────────────────────────────────────────
  function render(type, container, data, config) {
    updateThemeColors();

    // Preserve player image overlay — chart renders wipe innerHTML
    const overlay = document.getElementById('playerImgOverlay');
    if (overlay && overlay.parentNode === container) container.removeChild(overlay);

    switch (type) {
      case 'hbar':       renderHBar(container, data, config); break;
      case 'scatter':    renderScatter(container, data, config); break;
      case 'radar':      renderRadar(container, data, config); break;
      case 'vbar':       renderVBar(container, data, config); break;
      case 'percentile': renderPercentile(container, data, config); break;
      case 'table':      renderTable(container, data, config); break;
      case 'strip':      renderStrip(container, data, config); break;
      default: container.innerHTML = '<p class="no-data-msg">Tipo no reconocido</p>';
    }

    // Re-attach overlay after render
    if (overlay) container.appendChild(overlay);
  }

  function destroy() { destroyCurrentChart(); }

  return { render, destroy, formatVal };

})();
