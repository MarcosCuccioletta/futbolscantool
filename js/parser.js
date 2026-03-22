/* ═══════════════════════════════════
   FUTBOLSCAN — DATA PARSER
   Handles CSV and Excel files from
   Wyscout, Sofascore, Fotmob
═══════════════════════════════════ */

const Parser = (() => {

  // Known player name column names from different platforms
  const PLAYER_COLS = [
    'player', 'jugador', 'nombre', 'name', 'player name', 'full name',
    'playername', 'player_name', 'nome', 'nom', 'spieler', 'giocatore',
    'short name', 'shortname', 'fullname'
  ];

  const POSITION_COLS = [
    'position', 'posición', 'posicion', 'pos', 'role', 'primary position',
    'main position', 'position group', 'primary_position', 'posizione',
    'poste', 'position principale', 'posicao'
  ];

  const TEAM_COLS = [
    'team', 'equipo', 'club', 'team name', 'teamname', 'current team',
    'team_name', 'squadra', 'équipe', 'mannschaft', 'clube'
  ];

  const MINUTES_COLS = [
    'minutes played', 'minutes', 'minutos jugados', 'minutos', 'mins',
    'minutes_played', 'minutesplayed', 'minuti', 'min', 'total minutes',
    'total_minutes', 'mins played', 'min played'
  ];

  function normalize(s) {
    return String(s || '').toLowerCase().trim();
  }

  function findColumn(headers, candidates) {
    const normHeaders = headers.map(h => normalize(h));
    for (const cand of candidates) {
      const idx = normHeaders.indexOf(normalize(cand));
      if (idx !== -1) return headers[idx];
    }
    // Partial match fallback
    for (const cand of candidates) {
      const n = normalize(cand);
      const match = normHeaders.findIndex(h => h.includes(n) || n.includes(h));
      if (match !== -1) return headers[match];
    }
    return null;
  }

  function isNumericColumn(values) {
    const sample = values.filter(v => v !== null && v !== undefined && v !== '').slice(0, 30);
    if (sample.length === 0) return false;
    const numericCount = sample.filter(v => !isNaN(parseFloat(String(v).replace(',', '.'))) && isFinite(v)).length;
    return numericCount / sample.length > 0.7;
  }

  function parseValue(v) {
    if (v === null || v === undefined || v === '') return null;
    const s = String(v).trim().replace(',', '.');
    const n = parseFloat(s);
    if (!isNaN(n)) return n;
    return v;
  }

  function processData(rawData) {
    if (!rawData || rawData.length < 2) return null;

    // Limpiar fila de headers: ignorar columnas completamente vacías
    const rawHeaders = rawData[0] || [];
    const headers = rawHeaders
      .map(h => String(h === null || h === undefined ? '' : h).trim())
      .filter(h => h !== '');

    if (headers.length === 0) return null;

    const validHeaderCount = headers.length;

    const rows = rawData.slice(1).filter(row =>
      Array.isArray(row) && row.some(cell => cell !== null && cell !== undefined && cell !== '')
    );

    // Convert to array of objects — solo las primeras N columnas (N = headers.length)
    const data = rows.map(row => {
      const obj = {};
      headers.forEach((h, i) => {
        // Normalizar el valor: SheetJS a veces entrega objetos de fecha, etc.
        let val = row[i] !== undefined ? row[i] : null;
        if (val !== null && typeof val === 'object') {
          val = String(val);
        }
        obj[h] = val;
      });
      return obj;
    });

    // Auto-detect key columns
    const playerCol = findColumn(headers, PLAYER_COLS) || headers[0];
    const positionCol = findColumn(headers, POSITION_COLS);
    const teamCol = findColumn(headers, TEAM_COLS);
    const minutesCol = findColumn(headers, MINUTES_COLS);

    // Identify numeric columns
    const numericCols = headers.filter(h => {
      const vals = data.map(r => r[h]);
      return isNumericColumn(vals);
    });

    // Parse numeric values
    data.forEach(row => {
      numericCols.forEach(col => {
        row[col] = parseValue(row[col]);
      });
    });

    return {
      headers,
      data,
      numericCols,
      textCols: headers.filter(h => !numericCols.includes(h)),
      detected: { playerCol, positionCol, teamCol, minutesCol }
    };
  }

  // Parse CSV string using PapaParse
  async function parseCSV(file) {
    return new Promise((resolve, reject) => {
      Papa.parse(file, {
        header: false,
        skipEmptyLines: true,
        encoding: 'UTF-8',
        complete: (results) => {
          try {
            const processed = processData(results.data);
            resolve(processed);
          } catch (e) {
            reject(e);
          }
        },
        error: reject
      });
    });
  }

  // Parse Excel file using SheetJS
  async function parseExcel(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const wb = XLSX.read(data, { type: 'array' });
          const sheetName = wb.SheetNames[0];
          const ws = wb.Sheets[sheetName];
          const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
          const processed = processData(rawData);
          resolve(processed);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = reject;
      reader.readAsArrayBuffer(file);
    });
  }

  async function parseFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'csv') return parseCSV(file);
    if (ext === 'xlsx' || ext === 'xls') return parseExcel(file);
    throw new Error('Formato no soportado. Usá .csv, .xlsx o .xls');
  }

  // Filter data by minimum minutes
  function filterByMinutes(dataset, minutesCol, minMinutes) {
    if (!minutesCol || !minMinutes || minMinutes <= 0) return dataset.data;
    return dataset.data.filter(row => {
      const mins = parseFloat(row[minutesCol]);
      return !isNaN(mins) && mins >= minMinutes;
    });
  }

  // Get unique values for a column
  function uniqueValues(data, col) {
    if (!col) return [];
    const vals = [...new Set(data.map(r => r[col]).filter(v => v !== null && v !== undefined && v !== ''))];
    return vals.sort((a, b) => String(a).localeCompare(String(b)));
  }

  return { parseFile, filterByMinutes, uniqueValues, findColumn };

})();
