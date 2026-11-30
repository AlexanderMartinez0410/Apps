(() => {
  const MM_TO_PX = 96 / 25.4;

  const PAPER_SIZES = {
    A4: { w: 210, h: 297, label: 'A4' },
    LETTER: { w: 215.9, h: 279.4, label: 'Carta' },
    LEGAL: { w: 215.9, h: 355.6, label: 'Oficio' },
  };

  const state = {
    text: 'BIENVENIDOS\nCAMPAÑA 2026',
    uppercase: true,
    uniqueLetters: true,
    stripAccents: true,
    mode: 'letters', // 'letters' | 'banner' | 'images'
    heightCm: 20,
    fitOnePage: false,
    fitPerPage: 0, // 0 = manual, 4 = 4 por hoja sin pasar el papel
    copiesPerLetter: 1,
    spacingPct: 8,
    packLetters: false,
    images: [], // { id, name, src, natW, natH, aspect }
    imageOpacity: 1,
    imageGrayscale: false,
    font: "'Anton', Impact, sans-serif",
    weight: '700',
    italic: 'normal',
    fillMode: 'outline', // 'outline' | 'dashed' | 'solid'
    strokeMm: 1.2,
    color: '#1e293b',
    paper: 'A4',
    orientation: 'portrait',
    marginMm: 10,
    overlapMm: 5,
    guides: true,
    labels: true,
    skipBlank: true,
    view: 'sheets', // 'sheets' | 'assembled'
    zoom: 0.55,
  };

  const els = {
    contentCardTitle: document.getElementById('content-card-title'),
    textPanel: document.getElementById('text-panel'),
    imagesPanel: document.getElementById('images-panel'),
    inputImages: document.getElementById('input-images'),
    btnUploadImages: document.getElementById('btn-upload-images'),
    btnClearImages: document.getElementById('btn-clear-images'),
    imagesList: document.getElementById('images-list'),
    optImgOpacity: document.getElementById('opt-img-opacity'),
    optImgGrayscale: document.getElementById('opt-img-grayscale'),
    charBreakdown: document.getElementById('char-breakdown'),
    statCharsLabel: document.getElementById('stat-chars-label'),
    labelHeightCm: document.getElementById('label-height-cm'),
    cardStyle: document.getElementById('card-style'),
    inputText: document.getElementById('input-text'),
    btnSample: document.getElementById('btn-sample'),
    optUppercase: document.getElementById('opt-uppercase'),
    optUniqueLetters: document.getElementById('opt-unique-letters'),
    rowUniqueLetters: document.getElementById('row-unique-letters'),
    optStripAccents: document.getElementById('opt-strip-accents'),
    rowStripAccents: document.getElementById('row-strip-accents'),
    optHeightCm: document.getElementById('opt-height-cm'),
    optSpacing: document.getElementById('opt-spacing'),
    optPackLetters: document.getElementById('opt-pack-letters'),
    rowPackLetters: document.getElementById('row-pack-letters'),
    optCopies: document.getElementById('opt-copies'),
    rowCopies: document.getElementById('row-copies'),
    optFont: document.getElementById('opt-font'),
    optWeight: document.getElementById('opt-weight'),
    optItalic: document.getElementById('opt-italic'),
    optStrokeMm: document.getElementById('opt-stroke-mm'),
    optColor: document.getElementById('opt-color'),
    optPaper: document.getElementById('opt-paper'),
    optOrientation: document.getElementById('opt-orientation'),
    optMarginMm: document.getElementById('opt-margin-mm'),
    optOverlapMm: document.getElementById('opt-overlap-mm'),
    optGuides: document.getElementById('opt-guides'),
    optLabels: document.getElementById('opt-labels'),
    optSkipBlank: document.getElementById('opt-skip-blank'),
    optZoom: document.getElementById('opt-zoom'),
    zoomVal: document.getElementById('zoom-val'),
    btnPrint: document.getElementById('btn-print'),
    viewSheets: document.getElementById('view-sheets'),
    viewAssembled: document.getElementById('view-assembled'),
    statChars: document.getElementById('stat-chars'),
    statPages: document.getElementById('stat-pages'),
    statSize: document.getElementById('stat-size'),
    tabPagesCount: document.getElementById('tab-pages-count'),
    charCountsList: document.getElementById('char-counts-list'),
    blankInfo: document.getElementById('blank-info'),
    modeHint: document.getElementById('mode-hint'),
    dynamicPrintStyle: document.getElementById('dynamic-print-style'),
  };

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d', { willReadFrequently: true });
  const glyphCache = new Map();

  function stripDiacriticsKeepingEnye(str) {
    // Conserva Ñ/ñ y quita tildes de ÁÉÍÓÚÜ / áéíóúü
    return str
      .replace(/[ÁÀÂÃÄ]/g, 'A')
      .replace(/[áàâãä]/g, 'a')
      .replace(/[ÉÈÊË]/g, 'E')
      .replace(/[éèêë]/g, 'e')
      .replace(/[ÍÌÎÏ]/g, 'I')
      .replace(/[íìîï]/g, 'i')
      .replace(/[ÓÒÔÕÖ]/g, 'O')
      .replace(/[óòôõö]/g, 'o')
      .replace(/[ÚÙÛÜ]/g, 'U')
      .replace(/[úùûü]/g, 'u');
  }

  function getProcessedText() {
    let raw = state.text || '';
    if (state.uppercase) raw = raw.toUpperCase();
    if (state.mode === 'letters' && state.stripAccents) {
      raw = stripDiacriticsKeepingEnye(raw);
    }
    return raw;
  }

  function getPaperDimensions() {
    const base = PAPER_SIZES[state.paper] || PAPER_SIZES.A4;
    const isLandscape = state.orientation === 'landscape';
    const w = isLandscape ? base.h : base.w;
    const h = isLandscape ? base.w : base.h;
    const margin = Math.max(0, Math.min(state.marginMm, Math.min(w, h) / 3));
    const usableW = Math.max(20, w - margin * 2);
    const usableH = Math.max(20, h - margin * 2);
    const overlap = Math.max(0, Math.min(state.overlapMm, Math.min(usableW, usableH) / 2));
    return { w, h, margin, usableW, usableH, overlap };
  }

  function getEffectiveWeight() {
    if (state.font.includes('Anton') || state.font.includes('Bebas Neue')) {
      return '400';
    }
    return state.weight;
  }

  function buildFontString(pxSize) {
    return `${state.italic} ${getEffectiveWeight()} ${pxSize}px ${state.font}`;
  }

  /**
   * Mide los límites reales de tinta de un carácter en unidades relativas al fontSize.
   */
  function measureGlyphMetrics(char) {
    const effWeight = getEffectiveWeight();
    const key = `${state.font}|${effWeight}|${state.italic}|${char}`;
    if (glyphCache.has(key)) return glyphCache.get(key);

    const testPx = 160;
    const pad = 100;
    const width = testPx * 2 + pad * 2;
    const height = testPx * 2 + pad * 2;
    measureCanvas.width = width;
    measureCanvas.height = height;

    measureCtx.clearRect(0, 0, width, height);
    measureCtx.font = buildFontString(testPx);
    measureCtx.textBaseline = 'alphabetic';
    measureCtx.fillStyle = '#000';

    const baselineY = Math.round(height * 0.68);
    const originX = pad;
    const advance = measureCtx.measureText(char).width;

    measureCtx.fillText(char, originX, baselineY);
    const img = measureCtx.getImageData(0, 0, width, height).data;

    let minX = width;
    let maxX = -1;
    let minY = height;
    let maxY = -1;

    for (let y = 0; y < height; y++) {
      const rowOffset = y * width * 4;
      for (let x = 0; x < width; x++) {
        if (img[rowOffset + x * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    let metrics;
    if (maxX < minX || maxY < minY) {
      metrics = {
        advanceRatio: advance / testPx,
        leftRatio: 0,
        rightRatio: advance / testPx,
        topRatio: -0.72,
        bottomRatio: 0,
        widthRatio: advance / testPx,
        heightRatio: 0.72,
        hasInk: false,
      };
    } else {
      metrics = {
        advanceRatio: advance / testPx,
        leftRatio: (minX - originX) / testPx,
        rightRatio: (maxX - originX + 1) / testPx,
        topRatio: (minY - baselineY) / testPx,
        bottomRatio: (maxY - baselineY + 1) / testPx,
        widthRatio: (maxX - minX + 1) / testPx,
        heightRatio: (maxY - minY + 1) / testPx,
        hasInk: true,
      };
    }

    glyphCache.set(key, metrics);
    return metrics;
  }

  function getCapHeightRatio() {
    const ref = measureGlyphMetrics('H');
    return ref.hasInk && ref.heightRatio > 0.1 ? ref.heightRatio : 0.72;
  }

  function escapeXml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCharFrequencies(processedText) {
    const chars = Array.from(processedText).filter((c) => !/\s/.test(c));
    const counts = new Map();
    for (const c of chars) {
      counts.set(c, (counts.get(c) || 0) + 1);
    }
    return { chars, counts };
  }

  function updateCharStats(chars, counts) {
    els.statChars.textContent =
      state.mode === 'letters' && state.uniqueLetters
        ? `${counts.size} (${chars.length})`
        : String(chars.length);

    if (counts.size === 0) {
      els.charCountsList.innerHTML = '<span class="hint">Escribe algo para ver el conteo.</span>';
      return;
    }

    const sorted = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'es'));
    els.charCountsList.innerHTML = sorted
      .map(([ch, n]) => `<div class="char-badge">${escapeXml(ch)}<span>×${n}</span></div>`)
      .join('');
  }

  function getSvgTextStyleAttrs() {
    const strokeW = state.fillMode === 'solid' ? 0 : Math.max(0.2, state.strokeMm);
    const fill = state.fillMode === 'solid' ? state.color : 'none';
    const stroke = state.fillMode === 'solid' ? 'none' : state.color;
    const dash =
      state.fillMode === 'dashed'
        ? `stroke-dasharray="${(strokeW * 2.6).toFixed(2)} ${(strokeW * 2).toFixed(2)}"`
        : '';

    return `font-family="${escapeXml(state.font)}" font-weight="${getEffectiveWeight()}" font-style="${state.italic}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" stroke-linecap="round" paint-order="stroke" ${dash}`;
  }

  function rectsIntersect(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  /**
   * Divide un bloque de dibujo en hojas y lo centra cuando cabe o en su cuadrícula.
   */
  function sliceBlockIntoPages(block, paper) {
    const { usableW, usableH, overlap } = paper;
    const stepX = Math.max(10, usableW - overlap);
    const stepY = Math.max(10, usableH - overlap);

    const cols = block.width <= usableW + 0.01 ? 1 : Math.ceil((block.width - overlap) / stepX);
    const rows = block.height <= usableH + 0.01 ? 1 : Math.ceil((block.height - overlap) / stepY);

    const gridTotalW = cols === 1 ? usableW : (cols - 1) * stepX + usableW;
    const gridTotalH = rows === 1 ? usableH : (rows - 1) * stepY + usableH;

    // Centrar el bloque dentro del área total de las hojas que ocupa
    const offsetX = Math.max(0, (gridTotalW - block.width) / 2);
    const offsetY = Math.max(0, (gridTotalH - block.height) / 2);

    const pages = [];
    let skipped = 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const viewX = c * stepX - offsetX;
        const viewY = r * stepY - offsetY;
        const cellRect = { x: viewX, y: viewY, w: usableW, h: usableH };

        const hasContent = block.items.some((item) => rectsIntersect(item.bbox, cellRect));
        if (!hasContent && state.skipBlank) {
          skipped++;
          continue;
        }

        pages.push({
          blockTitle: block.title,
          row: r + 1,
          col: c + 1,
          rows,
          cols,
          viewX,
          viewY,
          isSinglePage: cols === 1 && rows === 1,
          items: block.items,
        });
      }
    }

    return { pages, skipped };
  }

  function solveAxisFontSize(count, ratio, padMm, spacingRatio, usable) {
    const safeRatio = Math.max(0.05, ratio);
    if (count <= 1) {
      return (usable - 2 * padMm) / safeRatio;
    }
    let fontSize = (usable - count * 2 * padMm) / (count * safeRatio + (count - 1) * spacingRatio);
    if (fontSize * spacingRatio < 4) {
      fontSize = (usable - count * 2 * padMm - (count - 1) * 4) / (count * safeRatio);
    }
    return fontSize;
  }

  /**
   * Calcula la escala máxima (mm) para que quepan 4 elementos por hoja sin pasar el papel.
   */
  function computeScaleForPerPage(ratios, paper, padMm, spacingPct) {
    const spacingRatio = Math.max(0, spacingPct / 100);
    let maxW = 0.72;
    let maxH = 0.72;
    if (ratios.length > 0) {
      maxW = 0;
      maxH = 0;
      for (const r of ratios) {
        maxW = Math.max(maxW, r.w);
        maxH = Math.max(maxH, r.h);
      }
    }

    const candidates = [
      [2, 2],
      [4, 1],
      [1, 4],
    ];
    let bestScaleMm = 10;
    for (const [cols, rows] of candidates) {
      const fw = solveAxisFontSize(cols, maxW, padMm, spacingRatio, paper.usableW);
      const fh = solveAxisFontSize(rows, maxH, padMm, spacingRatio, paper.usableH);
      const f = Math.min(fw, fh) - 0.2;
      if (f > bestScaleMm) bestScaleMm = f;
    }
    return Math.max(10, bestScaleMm);
  }

  /**
   * Agrupa elementos rectangulares en hojas cuando caben dentro de usableW × usableH.
   */
  function packElementsIntoBlocks(elements, paper, gap, blocks, toPlacedItem) {
    let currentItems = [];
    let curX = 0;
    let curY = 0;
    let shelfH = 0;
    let maxUsedW = 0;
    let packNames = [];
    let packIndex = 1;

    const flushPack = () => {
      if (currentItems.length === 0) return;
      blocks.push({
        title: `Grupo ${packIndex} (${packNames.join('')})`,
        width: Math.max(maxUsedW, 1),
        height: Math.max(curY + shelfH, 1),
        items: currentItems,
      });
      packIndex++;
      currentItems = [];
      curX = 0;
      curY = 0;
      shelfH = 0;
      maxUsedW = 0;
      packNames = [];
    };

    for (const el of elements) {
      const fitsSinglePage = el.w <= paper.usableW + 0.01 && el.h <= paper.usableH + 0.01;
      if (!fitsSinglePage) {
        flushPack();
        blocks.push({
          title: el.singleTitle,
          width: el.w,
          height: el.h,
          items: [toPlacedItem(el, 0, 0)],
        });
        continue;
      }

      if (curX > 0 && curX + gap + el.w > paper.usableW + 0.01) {
        curY += shelfH + gap;
        curX = 0;
        shelfH = 0;
      }

      if (curY > 0 && curY + el.h > paper.usableH + 0.01) {
        flushPack();
      }

      const placeX = curX === 0 ? 0 : curX + gap;
      currentItems.push(toPlacedItem(el, placeX, curY));
      packNames.push(el.shortLabel);
      curX = placeX + el.w;
      shelfH = Math.max(shelfH, el.h);
      maxUsedW = Math.max(maxUsedW, curX);
    }
    flushPack();
  }

  /**
   * Construye los bloques lógicos según el modo seleccionado.
   */
  function buildLayout(processedText, paper, charCounts) {
    const capRatio = getCapHeightRatio();
    const targetHeightMm = Math.max(10, state.heightCm * 10);
    const baseFontSizeMm = targetHeightMm / capRatio;
    const strokePad = state.fillMode === 'solid' ? 0 : state.strokeMm;
    const spacingMm = baseFontSizeMm * (state.spacingPct / 100);

    const blocks = [];
    let effectiveHeightCm = state.heightCm;
    const copies = Math.max(1, Math.min(50, Math.round(state.copiesPerLetter || 1)));

    if (state.mode === 'letters') {
      const allChars = Array.from(processedText).filter((c) => !/\s/.test(c));
      const baseChars = state.uniqueLetters ? Array.from(charCounts.keys()) : allChars;
      const charsToBuild = [];
      for (const ch of baseChars) {
        for (let i = 0; i < copies; i++) {
          charsToBuild.push(ch);
        }
      }

      const padMm = Math.max(3, 2 + strokePad * 1.5);
      let perPageFontMm = baseFontSizeMm;
      let perPageSpacingMm = spacingMm;
      if (state.fitPerPage === 4 && !state.fitOnePage) {
        const uniqueRatios = Array.from(new Set(baseChars)).map((ch) => {
          const m = measureGlyphMetrics(ch);
          return { w: m.widthRatio, h: m.heightRatio };
        });
        perPageFontMm = computeScaleForPerPage(uniqueRatios, paper, padMm, state.spacingPct);
        perPageSpacingMm = perPageFontMm * (state.spacingPct / 100);
        effectiveHeightCm = Number(((perPageFontMm * capRatio) / 10).toFixed(1));
      }

      const glyphs = charsToBuild.map((ch) => {
        const m = measureGlyphMetrics(ch);
        let fontSizeMm = state.fitPerPage === 4 ? perPageFontMm : baseFontSizeMm;

        if (state.fitOnePage) {
          // Escala máxima que cabe dentro de 1 hoja sin cortarse
          const maxInkW = Math.max(10, paper.usableW - padMm * 2);
          const maxInkH = Math.max(10, paper.usableH - padMm * 2);
          const scaleByW = maxInkW / Math.max(0.05, m.widthRatio);
          const scaleByH = maxInkH / Math.max(0.05, m.heightRatio);
          fontSizeMm = Math.min(scaleByW, scaleByH);
        }

        const w = Math.max(5, m.widthRatio * fontSizeMm) + padMm * 2;
        const h = Math.max(5, m.heightRatio * fontSizeMm) + padMm * 2;
        const drawX = padMm - m.leftRatio * fontSizeMm;
        const baselineY = padMm - m.topRatio * fontSizeMm;
        const repeatCount = charCounts.get(ch) || 1;
        const titleSuffix =
          copies > 1
            ? ` (×${copies})`
            : state.uniqueLetters && repeatCount > 1
              ? ` (×${repeatCount})`
              : '';

        return {
          ch,
          w,
          h,
          drawX,
          baselineY,
          fontSizeMm,
          shortLabel: ch,
          singleTitle: `Molde "${ch}"${titleSuffix}`,
        };
      });

      const toPlacedGlyph = (g, ox, oy) => ({
        type: 'text',
        char: g.ch,
        x: ox + g.drawX,
        y: oy + g.baselineY,
        fontSizeMm: g.fontSizeMm,
        bbox: { x: ox, y: oy, w: g.w, h: g.h },
      });

      if (state.packLetters && !state.fitOnePage) {
        const gap = Math.max(4, state.fitPerPage === 4 ? perPageSpacingMm : spacingMm);
        packElementsIntoBlocks(glyphs, paper, gap, blocks, toPlacedGlyph);
      } else {
        glyphs.forEach((g) => {
          blocks.push({
            title: g.singleTitle,
            width: g.w,
            height: g.h,
            items: [toPlacedGlyph(g, 0, 0)],
          });
        });
      }
    } else if (state.mode === 'images') {
      const padMm = 2;
      const imagesToBuild = [];
      for (const img of state.images) {
        for (let i = 0; i < copies; i++) {
          imagesToBuild.push(img);
        }
      }

      let perPageHeightMm = targetHeightMm;
      let perPageSpacingMm = targetHeightMm * (state.spacingPct / 100);
      if (state.fitPerPage === 4 && !state.fitOnePage && state.images.length > 0) {
        const imgRatios = state.images.map((im) => ({ w: im.aspect, h: 1 }));
        perPageHeightMm = computeScaleForPerPage(imgRatios, paper, padMm, state.spacingPct);
        perPageSpacingMm = perPageHeightMm * (state.spacingPct / 100);
        effectiveHeightCm = Number((perPageHeightMm / 10).toFixed(1));
      }

      const imgElements = imagesToBuild.map((im, idx) => {
        let imgH = state.fitPerPage === 4 ? perPageHeightMm : targetHeightMm;
        if (state.fitOnePage) {
          const maxInkW = Math.max(10, paper.usableW - padMm * 2);
          const maxInkH = Math.max(10, paper.usableH - padMm * 2);
          imgH = Math.min(maxInkH, maxInkW / Math.max(0.05, im.aspect));
        }
        const imgW = Math.max(5, imgH * im.aspect);
        const w = imgW + padMm * 2;
        const h = imgH + padMm * 2;
        return {
          src: im.src,
          name: im.name,
          imgW,
          imgH,
          w,
          h,
          shortLabel: state.images.length === 1 ? 'Img' : `#${(idx % state.images.length) + 1}`,
          singleTitle: `Imagen "${im.name}"`,
        };
      });

      const toPlacedImg = (el, ox, oy) => ({
        type: 'image',
        src: el.src,
        x: ox + padMm,
        y: oy + padMm,
        w: el.imgW,
        h: el.imgH,
        bbox: { x: ox, y: oy, w: el.w, h: el.h },
      });

      if (state.packLetters && !state.fitOnePage) {
        const gap = Math.max(4, state.fitPerPage === 4 ? perPageSpacingMm : targetHeightMm * (state.spacingPct / 100));
        packElementsIntoBlocks(imgElements, paper, gap, blocks, toPlacedImg);
      } else {
        imgElements.forEach((el) => {
          blocks.push({
            title: el.singleTitle,
            width: el.w,
            height: el.h,
            items: [toPlacedImg(el, 0, 0)],
          });
        });
      }
    } else {
      // Modo pancarta continua
      const lines = processedText.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length > 0) {
        const padMm = 3 + strokePad;
        const lineGap = targetHeightMm * 0.28;
        const items = [];
        let curY = padMm;
        let maxW = 0;

        for (const line of lines) {
          const chars = Array.from(line);
          let curX = padMm;
          let lineMinTop = 0;
          let lineMaxBottom = 0;
          const lineMetrics = chars.map((ch) => {
            const m = measureGlyphMetrics(ch);
            if (m.hasInk) {
              lineMinTop = Math.min(lineMinTop, m.topRatio * baseFontSizeMm);
              lineMaxBottom = Math.max(lineMaxBottom, m.bottomRatio * baseFontSizeMm);
            }
            return { ch, m };
          });

          if (lineMinTop === 0 && lineMaxBottom === 0) {
            lineMinTop = -targetHeightMm;
          }
          const baselineY = curY - lineMinTop;

          for (const { ch, m } of lineMetrics) {
            const adv = (ch === ' ' ? baseFontSizeMm * 0.32 : m.advanceRatio * baseFontSizeMm) + spacingMm;
            if (m.hasInk && !/\s/.test(ch)) {
              const bx = curX + m.leftRatio * baseFontSizeMm - strokePad;
              const by = baselineY + m.topRatio * baseFontSizeMm - strokePad;
              const bw = m.widthRatio * baseFontSizeMm + strokePad * 2;
              const bh = m.heightRatio * baseFontSizeMm + strokePad * 2;
              items.push({
                char: ch,
                x: curX,
                y: baselineY,
                fontSizeMm: baseFontSizeMm,
                bbox: { x: bx, y: by, w: bw, h: bh },
              });
            }
            curX += adv;
          }

          maxW = Math.max(maxW, curX - spacingMm + padMm);
          curY = baselineY + lineMaxBottom + lineGap;
        }

        blocks.push({
          title: 'Pancarta',
          width: Math.max(maxW, 10),
          height: Math.max(curY - lineGap + padMm, 10),
          items,
        });
      }
    }

    const allPages = [];
    let totalSkipped = 0;
    for (const block of blocks) {
      const { pages, skipped } = sliceBlockIntoPages(block, paper);
      allPages.push(...pages);
      totalSkipped += skipped;
    }

    return { blocks, pages: allPages, totalSkipped, effectiveHeightCm };
  }

  function renderSvgItems(items) {
    const textStyle = getSvgTextStyleAttrs();
    const imgOpacity = state.imageOpacity < 1 ? ` opacity="${state.imageOpacity}"` : '';
    const imgFilter = state.imageGrayscale ? ' style="filter: grayscale(100%);"' : '';

    return items
      .map((it) => {
        if (it.type === 'image') {
          return `<image href="${it.src}" x="${it.x.toFixed(2)}" y="${it.y.toFixed(2)}" width="${it.w.toFixed(2)}" height="${it.h.toFixed(2)}" preserveAspectRatio="none"${imgOpacity}${imgFilter} />`;
        }
        return `<text x="${it.x.toFixed(2)}" y="${it.y.toFixed(2)}" font-size="${it.fontSizeMm.toFixed(2)}" ${textStyle}>${escapeXml(it.char)}</text>`;
      })
      .join('');
  }

  function renderPageSvg(page, pageNum, totalPages, paper) {
    const { w, h, margin, usableW, usableH } = paper;
    const clipId = `clip-p-${pageNum}`;

    const drawnItems = renderSvgItems(page.items);

    let guidesSvg = '';
    if (state.guides) {
      const mark = Math.min(5, Math.max(2.5, margin * 0.6));
      const x1 = margin;
      const y1 = margin;
      const x2 = margin + usableW;
      const y2 = margin + usableH;
      guidesSvg = `
        <g stroke="#94a3b8" stroke-width="0.25" fill="none">
          <rect x="${x1}" y="${y1}" width="${usableW}" height="${usableH}" stroke-dasharray="2 2" opacity="0.5" />
          <path d="M ${x1 - mark} ${y1} H ${x1} V ${y1 - mark}" />
          <path d="M ${x2 + mark} ${y1} H ${x2} V ${y1 - mark}" />
          <path d="M ${x1 - mark} ${y2} H ${x1} V ${y2 + mark}" />
          <path d="M ${x2 + mark} ${y2} H ${x2} V ${y2 + mark}" />
        </g>
      `;
    }

    let labelSvg = '';
    if (state.labels && margin >= 4) {
      const gridInfo = page.rows * page.cols > 1 ? ` · F${page.row} C${page.col}` : '';
      const labelText = `${page.blockTitle}${gridInfo} — Hoja ${pageNum}/${totalPages}`;
      labelSvg = `<text x="${margin}" y="${Math.max(3.5, margin - 2.2)}" font-family="Inter, sans-serif" font-size="3" fill="#64748b">${escapeXml(labelText)}</text>`;
    }

    const translateX = margin - page.viewX;
    const translateY = margin - page.viewY;

    // En 1 hoja sola no recortamos al ras para evitar morder bordes por subpíxel
    const clipAttr = page.isSinglePage ? '' : `clip-path="url(#${clipId})"`;

    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">
        <defs>
          <clipPath id="${clipId}">
            <rect x="${margin}" y="${margin}" width="${usableW}" height="${usableH}" />
          </clipPath>
        </defs>
        ${guidesSvg}
        ${labelSvg}
        <g ${clipAttr}>
          <g transform="translate(${translateX.toFixed(2)}, ${translateY.toFixed(2)})">
            ${drawnItems}
          </g>
        </g>
      </svg>
    `;
  }

  function renderAssembledBlock(block, paper) {
    const stepX = Math.max(10, paper.usableW - paper.overlap);
    const stepY = Math.max(10, paper.usableH - paper.overlap);
    const cols = block.width <= paper.usableW + 0.01 ? 1 : Math.ceil((block.width - paper.overlap) / stepX);
    const rows = block.height <= paper.usableH + 0.01 ? 1 : Math.ceil((block.height - paper.overlap) / stepY);

    let gridLines = '';
    for (let c = 1; c < cols; c++) {
      const gx = c * stepX;
      gridLines += `<line x1="${gx}" y1="0" x2="${gx}" y2="${block.height}" stroke="#3b82f6" stroke-width="0.6" stroke-dasharray="3 3" opacity="0.6" />`;
    }
    for (let r = 1; r < rows; r++) {
      const gy = r * stepY;
      gridLines += `<line x1="0" y1="${gy}" x2="${block.width}" y2="${gy}" stroke="#3b82f6" stroke-width="0.6" stroke-dasharray="3 3" opacity="0.6" />`;
    }

    const drawnItems = renderSvgItems(block.items);

    const wCm = (block.width / 10).toFixed(1);
    const hCm = (block.height / 10).toFixed(1);
    const maxDisplayW = Math.min(900, Math.max(220, block.width * 1.4));

    return `
      <div class="assembled-block">
        <div class="assembled-block-header">
          <span>${escapeXml(block.title)}</span>
          <span>${wCm} × ${hCm} cm (${cols}×${rows} hojas)</span>
        </div>
        <svg viewBox="0 0 ${block.width.toFixed(2)} ${block.height.toFixed(2)}" width="${maxDisplayW}" preserveAspectRatio="xMidYMid meet">
          ${drawnItems}
          ${gridLines}
        </svg>
      </div>
    `;
  }

  function renderImagesList() {
    els.btnClearImages.hidden = state.images.length === 0;
    if (state.images.length === 0) {
      els.imagesList.innerHTML =
        '<span class="hint">Sube una o varias imágenes para dividirlas en hojas o agruparlas.</span>';
      return;
    }

    els.imagesList.innerHTML = state.images
      .map(
        (im) => `
        <div class="image-item">
          <img src="${im.src}" alt="${escapeXml(im.name)}" />
          <div class="image-item-meta">
            <span class="image-item-name">${escapeXml(im.name)}</span>
            <span class="image-item-dim">${im.natW} × ${im.natH} px</span>
          </div>
          <button type="button" class="image-item-remove" data-remove-img="${im.id}" title="Quitar">✕</button>
        </div>
      `
      )
      .join('');
  }

  function render() {
    const processedText = getProcessedText();
    const { chars, counts } = getCharFrequencies(processedText);
    if (state.mode === 'images') {
      els.statCharsLabel.textContent = 'Imágenes';
      els.statChars.textContent = String(state.images.length);
    } else {
      els.statCharsLabel.textContent = 'Letras';
      updateCharStats(chars, counts);
    }

    const paper = getPaperDimensions();
    const safePrintW = (paper.w - 0.5).toFixed(2);
    const safePrintH = (paper.h - 0.5).toFixed(2);
    els.dynamicPrintStyle.textContent = `@page { size: ${paper.w}mm ${paper.h}mm; margin: 0; }\n:root { --print-w: ${safePrintW}mm; --print-h: ${safePrintH}mm; }`;

    const { blocks, pages, totalSkipped, effectiveHeightCm } = buildLayout(processedText, paper, counts);

    if (state.fitPerPage === 4 && state.mode !== 'banner' && !state.fitOnePage) {
      els.optHeightCm.value = String(effectiveHeightCm);
    }

    els.statPages.textContent = String(pages.length);
    els.tabPagesCount.textContent = String(pages.length);

    if (blocks.length > 0) {
      const totalW = blocks.reduce((acc, b) => Math.max(acc, b.width), 0);
      const totalH = blocks[0].height;
      if (state.mode === 'banner') {
        els.statSize.textContent = `${(totalW / 10).toFixed(0)}×${(totalH / 10).toFixed(0)} cm`;
      } else if (state.fitOnePage) {
        els.statSize.textContent = 'Máx. 1 hoja';
      } else if (state.fitPerPage === 4) {
        els.statSize.textContent = `~${effectiveHeightCm} cm (4/hoja)`;
      } else {
        els.statSize.textContent = `~${state.heightCm} cm alto`;
      }
    } else {
      els.statSize.textContent = '0×0 cm';
    }

    if (totalSkipped > 0) {
      els.blankInfo.hidden = false;
      els.blankInfo.textContent = `${totalSkipped} hoja(s) en blanco omitidas`;
    } else {
      els.blankInfo.hidden = true;
    }

    if (pages.length === 0) {
      const emptyMsg =
        state.mode === 'images'
          ? 'Sube una o varias imágenes en el panel izquierdo para generar las hojas.'
          : 'Escribe un texto en el panel izquierdo para generar tus moldes.';
      const emptyHtml = `<div class="empty-state">${emptyMsg}</div>`;
      els.viewSheets.innerHTML = emptyHtml;
      els.viewAssembled.innerHTML = emptyHtml;
      return;
    }

    const pagePxW = paper.w * MM_TO_PX;
    const pagePxH = paper.h * MM_TO_PX;
    const scaledW = Math.round(pagePxW * state.zoom);
    const scaledH = Math.round(pagePxH * state.zoom);

    els.viewSheets.innerHTML = pages
      .map((page, idx) => {
        const num = idx + 1;
        const svg = renderPageSvg(page, num, pages.length, paper);
        return `
          <div class="sheet-wrapper">
            <div class="sheet-caption">Hoja ${num} de ${pages.length} · ${escapeXml(page.blockTitle)}</div>
            <div class="sheet-frame" style="width:${scaledW}px;height:${scaledH}px;">
              <div class="print-page" style="width:${paper.w}mm;height:${paper.h}mm;transform:scale(${state.zoom});">
                ${svg}
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    els.viewAssembled.innerHTML = blocks.map((b) => renderAssembledBlock(b, paper)).join('');
  }

  function applyZoomOnly() {
    const paper = getPaperDimensions();
    const scaledW = Math.round(paper.w * MM_TO_PX * state.zoom);
    const scaledH = Math.round(paper.h * MM_TO_PX * state.zoom);

    document.querySelectorAll('.sheet-frame').forEach((frame) => {
      frame.style.width = `${scaledW}px`;
      frame.style.height = `${scaledH}px`;
    });
    document.querySelectorAll('.print-page').forEach((page) => {
      page.style.transform = `scale(${state.zoom})`;
    });
  }

  function bindEvents() {
    els.inputText.addEventListener('input', (e) => {
      state.text = e.target.value;
      render();
    });

    els.btnSample.addEventListener('click', () => {
      const samples = [
        'BIENVENIDOS\nCAMPAÑA 2026',
        'DIOS ES AMOR',
        'NOCHE DE MILAGROS',
        'JÓVENES CON PROPÓSITO',
      ];
      const next = samples[(samples.indexOf(state.text) + 1) % samples.length];
      state.text = next;
      els.inputText.value = next;
      render();
    });

    els.optUppercase.addEventListener('change', (e) => {
      state.uppercase = e.target.checked;
      render();
    });

    els.optUniqueLetters.addEventListener('change', (e) => {
      state.uniqueLetters = e.target.checked;
      render();
    });

    els.optStripAccents.addEventListener('change', (e) => {
      state.stripAccents = e.target.checked;
      render();
    });

    els.btnUploadImages.addEventListener('click', () => {
      els.inputImages.click();
    });

    els.inputImages.addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;

      Promise.all(
        files.map(
          (file) =>
            new Promise((resolve) => {
              const reader = new FileReader();
              reader.onload = () => {
                const src = String(reader.result || '');
                const img = new Image();
                img.onload = () => {
                  const natW = img.naturalWidth || 100;
                  const natH = img.naturalHeight || 100;
                  resolve({
                    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                    name: file.name,
                    src,
                    natW,
                    natH,
                    aspect: natW / Math.max(1, natH),
                  });
                };
                img.onerror = () => resolve(null);
                img.src = src;
              };
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(file);
            })
        )
      ).then((loaded) => {
        const valid = loaded.filter(Boolean);
        if (valid.length > 0) {
          state.images.push(...valid);
          renderImagesList();
          render();
        }
      });

      e.target.value = '';
    });

    els.imagesList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-img]');
      if (!btn) return;
      const id = btn.dataset.removeImg;
      state.images = state.images.filter((im) => im.id !== id);
      renderImagesList();
      render();
    });

    els.btnClearImages.addEventListener('click', () => {
      state.images = [];
      renderImagesList();
      render();
    });

    els.optImgOpacity.addEventListener('change', (e) => {
      state.imageOpacity = parseFloat(e.target.value) || 1;
      render();
    });

    els.optImgGrayscale.addEventListener('change', (e) => {
      state.imageGrayscale = e.target.checked;
      render();
    });

    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.mode = btn.dataset.mode;
        const isLetters = state.mode === 'letters';
        const isImages = state.mode === 'images';
        const isPagedItems = isLetters || isImages;

        els.contentCardTitle.textContent = isImages ? '1. Tus imágenes' : '1. Tu texto';
        els.btnSample.hidden = isImages;
        els.textPanel.hidden = isImages;
        els.imagesPanel.hidden = !isImages;
        els.charBreakdown.hidden = isImages;
        els.cardStyle.hidden = isImages;

        els.rowPackLetters.hidden = !isPagedItems;
        els.rowCopies.hidden = !isPagedItems;
        els.rowUniqueLetters.hidden = !isLetters;
        els.rowStripAccents.hidden = !isLetters;
        els.labelHeightCm.textContent = isImages ? 'Altura real de imagen (cm)' : 'Altura real de letra (cm)';

        if (!isPagedItems && state.fitPerPage > 0) {
          state.fitPerPage = 0;
          els.optHeightCm.disabled = state.fitOnePage;
          els.optHeightCm.value = String(state.heightCm);
          document.querySelectorAll('.chip').forEach((c) => {
            c.classList.toggle('active', parseFloat(c.dataset.cm) === state.heightCm);
          });
        }
        els.modeHint.textContent = isImages
          ? 'Cada imagen se escala en cm reales: si es grande se divide en varias hojas, y si es pequeña puedes agrupar varias por hoja.'
          : isLetters
            ? 'Cada letra se prepara como molde independiente (y si es muy grande, se divide en varias hojas).'
            : 'Toda la frase se arma como una pancarta continua dividida en una cuadrícula de hojas.';
        render();
      });
    });

    els.optHeightCm.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val) && val >= 3) {
        state.fitOnePage = false;
        state.fitPerPage = 0;
        state.heightCm = Math.min(200, val);
        if (state.heightCm <= 12 && !state.packLetters) {
          state.packLetters = true;
          els.optPackLetters.checked = true;
        }
        document.querySelectorAll('.chip').forEach((c) => {
          c.classList.toggle('active', parseFloat(c.dataset.cm) === state.heightCm);
        });
        render();
      }
    });

    document.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        if (chip.dataset.cm === 'fit') {
          state.fitOnePage = true;
          state.fitPerPage = 0;
          els.optHeightCm.disabled = true;
        } else if (chip.dataset.cm === 'fit4') {
          state.fitOnePage = false;
          state.fitPerPage = 4;
          state.packLetters = true;
          els.optPackLetters.checked = true;
          els.optHeightCm.disabled = true;
          if (state.mode === 'banner') {
            document.querySelector('[data-mode="letters"]').click();
            return;
          }
        } else {
          state.fitOnePage = false;
          state.fitPerPage = 0;
          els.optHeightCm.disabled = false;
          const cm = parseFloat(chip.dataset.cm);
          state.heightCm = cm;
          els.optHeightCm.value = String(cm);
          if (cm <= 12 && !state.packLetters) {
            state.packLetters = true;
            els.optPackLetters.checked = true;
          }
        }
        render();
      });
    });

    els.optSpacing.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val)) {
        state.spacingPct = val;
        render();
      }
    });

    els.optPackLetters.addEventListener('change', (e) => {
      state.packLetters = e.target.checked;
      render();
    });

    els.optCopies.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      if (!Number.isNaN(val) && val >= 1) {
        state.copiesPerLetter = Math.min(50, val);
        if (state.copiesPerLetter > 1 && !state.packLetters) {
          state.packLetters = true;
          els.optPackLetters.checked = true;
        }
        render();
      }
    });

    els.optFont.addEventListener('change', (e) => {
      state.font = e.target.value;
      render();
    });

    els.optWeight.addEventListener('change', (e) => {
      state.weight = e.target.value;
      render();
    });

    els.optItalic.addEventListener('change', (e) => {
      state.italic = e.target.value;
      render();
    });

    document.querySelectorAll('[data-fill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-fill]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.fillMode = btn.dataset.fill;
        els.optStrokeMm.disabled = state.fillMode === 'solid';
        render();
      });
    });

    els.optStrokeMm.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val) && val > 0) {
        state.strokeMm = val;
        render();
      }
    });

    els.optColor.addEventListener('input', (e) => {
      state.color = e.target.value;
      render();
    });

    els.optPaper.addEventListener('change', (e) => {
      state.paper = e.target.value;
      render();
    });

    els.optOrientation.addEventListener('change', (e) => {
      state.orientation = e.target.value;
      render();
    });

    els.optMarginMm.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val) && val >= 0) {
        state.marginMm = val;
        render();
      }
    });

    els.optOverlapMm.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (!Number.isNaN(val) && val >= 0) {
        state.overlapMm = val;
        render();
      }
    });

    els.optGuides.addEventListener('change', (e) => {
      state.guides = e.target.checked;
      render();
    });

    els.optLabels.addEventListener('change', (e) => {
      state.labels = e.target.checked;
      render();
    });

    els.optSkipBlank.addEventListener('change', (e) => {
      state.skipBlank = e.target.checked;
      render();
    });

    document.querySelectorAll('[data-view]').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('[data-view]').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        state.view = tab.dataset.view;
        els.viewSheets.hidden = state.view !== 'sheets';
        els.viewAssembled.hidden = state.view !== 'assembled';
      });
    });

    els.optZoom.addEventListener('input', (e) => {
      const pct = parseInt(e.target.value, 10);
      state.zoom = pct / 100;
      els.zoomVal.textContent = `${pct}%`;
      applyZoomOnly();
    });

    els.btnPrint.addEventListener('click', () => {
      if (state.view !== 'sheets') {
        document.querySelector('[data-view="sheets"]').click();
      }
      window.print();
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        glyphCache.clear();
        render();
      });
    }
  }

  bindEvents();
  render();
})();
