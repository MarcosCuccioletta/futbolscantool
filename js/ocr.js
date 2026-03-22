/* ═══════════════════════════════════════════════
   FUTBOLSCAN — OCR ENGINE
   Uses Claude Vision API to extract structured
   data from screenshots and images
═══════════════════════════════════════════════ */

const OCR = (() => {

  const API_URL = 'https://api.anthropic.com/v1/messages';
  const API_VERSION = '2023-06-01';

  // Build the extraction prompt based on hint
  function buildPrompt(hint, context) {
    const contextNote = context ? `\nContexto adicional del usuario: "${context}"` : '';

    const baseInstructions = `
Sos un experto en extracción de datos de fútbol. Extraé TODOS los datos de esta imagen en formato CSV.

REGLAS ESTRICTAS:
1. Devolvé SOLO el CSV — sin explicaciones, sin markdown, sin bloques de código
2. Primera fila = encabezados exactos tal como aparecen en la imagen
3. Cada jugador/fila en su propia línea
4. Coma como separador; si un valor contiene coma, usá comillas dobles
5. Números como números simples: "1.23" no "1,23 por 90"
6. Porcentajes sin el símbolo: "45" no "45%"
7. Si hay "—" o vacío, dejá la celda vacía
8. Preservá los nombres de jugadores exactamente como aparecen
9. Si hay columnas de equipo, posición, liga → incluilas${contextNote}
`;

    const hintMap = {
      auto: 'Identificá automáticamente el tipo de tabla y extraé todo.',
      table: 'Es una tabla de estadísticas de jugadores. Extraé todos los jugadores y todas las métricas.',
      ranking: 'Es un ranking de jugadores. Extraé posición, nombre, equipo, y todas las métricas visibles.',
      match: 'Son estadísticas post-partido. Extraé jugadores, equipos y todas las métricas de rendimiento.',
      profile: 'Es un perfil individual de jugador. Creá una fila con el nombre del jugador y todas sus estadísticas como columnas.',
      any: 'Extraé cualquier dato numérico visible junto con los identificadores (nombres, equipos, etc.).',
    };

    return baseInstructions + '\n' + (hintMap[hint] || hintMap.auto);
  }

  // Convert file to base64
  async function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => {
        const base64 = e.target.result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function getMimeType(file) {
    const map = {
      'image/jpeg': 'image/jpeg',
      'image/jpg': 'image/jpeg',
      'image/png': 'image/png',
      'image/webp': 'image/webp',
      'image/gif': 'image/gif',
    };
    return map[file.type] || 'image/png';
  }

  // Main extraction function
  async function extractFromImage(file, apiKey, model, hint = 'auto', context = '') {
    if (!apiKey) throw new Error('API key no configurada. Abrí Configuración e ingresá tu Anthropic API key.');
    if (!file) throw new Error('No se seleccionó ninguna imagen.');

    const base64 = await fileToBase64(file);
    const mimeType = getMimeType(file);
    const prompt = buildPrompt(hint, context);

    const payload = {
      model: model || 'claude-sonnet-4-6',
      max_tokens: 8192,
      messages: [{
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: mimeType,
              data: base64
            }
          },
          {
            type: 'text',
            text: prompt
          }
        ]
      }]
    };

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': API_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      let errMsg = `Error HTTP ${response.status}`;
      try {
        const errData = await response.json();
        errMsg = errData.error?.message || errMsg;
        if (response.status === 401) errMsg = 'API key inválida. Verificala en Configuración.';
        if (response.status === 429) errMsg = 'Límite de uso alcanzado. Esperá un momento.';
        if (response.status === 400) errMsg = 'Imagen no válida o demasiado grande. Probá reducir el tamaño.';
      } catch (_) {}
      throw new Error(errMsg);
    }

    const data = await response.json();
    let csv = data.content?.[0]?.text?.trim() || '';

    // Clean up: remove markdown code blocks if Claude added them anyway
    csv = csv.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();

    // Validate we got something useful
    if (!csv || csv.split('\n').length < 2) {
      throw new Error('La IA no pudo extraer datos estructurados de esta imagen. Probá con otra imagen más clara o cambiá el tipo de extracción.');
    }

    return csv;
  }

  // Count rows in CSV (excluding header)
  function countRows(csv) {
    const lines = csv.split('\n').filter(l => l.trim().length > 0);
    return Math.max(0, lines.length - 1);
  }

  // Validate and preview CSV
  function previewCSV(csv) {
    const lines = csv.split('\n').filter(l => l.trim());
    if (lines.length === 0) return { headers: [], rows: [], valid: false };

    // Try to detect separator
    const firstLine = lines[0];
    const sep = firstLine.includes('\t') ? '\t' : ',';

    const headers = parseCSVLine(firstLine, sep);
    const rows = lines.slice(1, 6).map(l => parseCSVLine(l, sep));

    return { headers, rows, valid: headers.length > 1 && rows.length > 0, sep };
  }

  function parseCSVLine(line, sep = ',') {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === sep && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }

  return { extractFromImage, countRows, previewCSV };

})();
