/* ═══════════════════════════════════════
   FUTBOLSCAN — METRICS ENGINE
   Deriva métricas nuevas a partir de columnas existentes
   Ej: regates/90 + % completados → regates completados/90
═══════════════════════════════════════ */

const MetricsEngine = (() => {

  function norm(s) {
    return String(s || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[_,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Extrae el "tema" de una columna quitando modificadores de calidad/cantidad
  function getTopic(col) {
    return norm(col)
      .replace(/\bper\s*90\b|\/\s*90\b|\bp90\b|\bpor\s*90\b/g, '')
      .replace(/\baccurate\b|\bsuccessful\b|\bcompleted\b|\bwon\b|\bcorrect\b/g, '')
      .replace(/\bprecisos?\b|\bcompletados?\b|\bexitosos?\b|\bacertados?\b|\bcorrectos?\b|\bganados?\b/g, '')
      .replace(/\bpct\b|\bpercent\b|\bporcentaje\b/g, '')
      .replace(/(,\s*)?%\s*$|^\s*%\s*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function topicsMatch(tA, tB) {
    if (!tA || !tB || tA.length < 2 || tB.length < 2) return false;
    if (tA === tB) return true;
    if (tA.includes(tB) || tB.includes(tA)) return true;
    const wa = tA.split(' ').filter(w => w.length > 3);
    const wb = tB.split(' ').filter(w => w.length > 3);
    return wa.some(w => wb.includes(w));
  }

  // Genera un nombre legible para la métrica derivada
  function getDerivedLabel(pctCol) {
    let label = norm(pctCol)
      .replace(/(,\s*)?%\s*$|^\s*%\s*/g, '')
      .replace(/\bpct\b|\bpercent\b|\bporcentaje\s*(de)?\b/g, '')
      .trim();
    label = label.charAt(0).toUpperCase() + label.slice(1);
    return label + '/90';
  }

  function derive(dataset) {
    const { headers, data, numericCols, detected } = dataset;
    const added = [];

    // ── REGLA 1: per-90 × % → métrica efectiva por 90 min ──────────
    // Ej: "Regates/90" × "% Regates completados" → "Regates completados/90 (calc)"
    const per90Cols = numericCols.filter(h => /per\s*90|\/\s*90|\bp90\b/i.test(h));
    const pctCols   = numericCols.filter(h =>
      /(,\s*)?%\s*$|^\s*%/i.test(h) || /\bpct\b|\bpercent\b|\bporcentaje\b/i.test(h)
    );

    per90Cols.forEach(p90col => {
      const tA = getTopic(p90col);
      pctCols.forEach(pctCol => {
        const tB = getTopic(pctCol);
        if (!topicsMatch(tA, tB)) return;

        const newName = getDerivedLabel(pctCol);
        if (headers.includes(newName) || added.includes(newName)) return;

        let n = 0;
        data.forEach(row => {
          const rate = parseFloat(row[p90col]);
          const pct  = parseFloat(row[pctCol]);
          if (!isNaN(rate) && !isNaN(pct)) {
            row[newName] = Math.round(rate * pct / 100 * 100) / 100;
            n++;
          }
        });

        if (n > 0) {
          headers.push(newName);
          numericCols.push(newName);
          added.push(newName);
        }
      });
    });

    // ── REGLA 2: totales → por 90 min (si hay columna de minutos) ───
    // Ej: "Goles" + "Minutos jugados" → "Goles/90 (calc)"
    const minutesCol = detected.minutesCol;
    if (minutesCol) {
      const countCols = numericCols.filter(h => {
        if (h === minutesCol) return false;
        if (/per\s*90|\/\s*90|\bp90\b/i.test(h)) return false;
        if (/(,\s*)?%\s*$|^\s*%/i.test(h) || /\bpct\b/i.test(h)) return false;
        const tH = getTopic(h);
        return !per90Cols.some(p => getTopic(p) === tH);
      });

      countCols.forEach(col => {
        const newName = col + '/90';
        if (headers.includes(newName) || added.includes(newName)) return;

        let n = 0;
        data.forEach(row => {
          const count = parseFloat(row[col]);
          const mins  = parseFloat(row[minutesCol]);
          if (!isNaN(count) && !isNaN(mins) && mins > 0) {
            row[newName] = Math.round(count / mins * 90 * 100) / 100;
            n++;
          }
        });

        if (n > 0) {
          headers.push(newName);
          numericCols.push(newName);
          added.push(newName);
        }
      });
    }

    // ── REGLA 3: % desde conteos A y B ──────────────────────────────
    // Ej: "Tiros al arco" / "Tiros totales" → "% Tiros al arco (calc)"
    // Solo si los temas son relacionados por contención de palabras
    const rawCountCols = numericCols.filter(h => {
      const n = norm(h);
      return !h.endsWith('(calc)') && !n.includes('90') && !n.match(/%|pct|percent/) && h !== minutesCol;
    });

    rawCountCols.forEach((colA, iA) => {
      rawCountCols.forEach((colB, iB) => {
        if (iA >= iB) return;
        const tA = getTopic(colA);
        const tB = getTopic(colB);
        if (!tA || !tB) return;

        // tA debe "contener" a tB (colB is subset of colA) — ej: "tiros totales" y "tiros al arco"
        if (!tA.includes(tB) && !tB.includes(tA)) return;
        if (tA === tB) return;

        // El más corto es el "subconjunto"
        const [denomCol, numerCol] = tA.length > tB.length ? [colA, colB] : [colB, colA];
        const numerTopic = getTopic(numerCol);
        const newName = '% ' + numerTopic.charAt(0).toUpperCase() + numerTopic.slice(1) + '';
        if (headers.includes(newName) || added.includes(newName)) return;

        let n = 0;
        data.forEach(row => {
          const num = parseFloat(row[numerCol]);
          const den = parseFloat(row[denomCol]);
          if (!isNaN(num) && !isNaN(den) && den > 0) {
            row[newName] = Math.round(num / den * 100 * 10) / 10;
            n++;
          }
        });

        if (n > 0) {
          headers.push(newName);
          numericCols.push(newName);
          added.push(newName);
        }
      });
    });

    return added;
  }

  return { derive };

})();
