(() => {
  'use strict';
  // Turns the app's own markup into a picture or a PDF on this device. Nothing
  // is uploaded: fonts and drawings are read from the app and packed together.
  const files = new Map();
  const dataUrl = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
  function pack(url) {
    const key = new URL(url, document.baseURI).href;
    if (!files.has(key)) { const job = fetch(key).then(response => { if (!response.ok) throw new Error('Missing drawing'); return response.blob(); }).then(dataUrl); files.set(key, job); job.catch(() => files.delete(key)); }
    return files.get(key);
  }
  const own = value => { const url = new URL(value, document.baseURI); return url.origin === location.origin || url.protocol === 'data:' || url.protocol === 'blob:'; };
  // The rules the drawings need, taken from the sheets already on the page.
  const wanted = /(^|[\s,(])\.(gl|tk-svg|tk-faces|tk-face|tk-word|tk-ic|tk-case|tk-case-share)\b/;
  let styles = null;
  function css() {
    styles ||= (async () => {
      const rules = [], fonts = [];
      for (const sheet of document.styleSheets) {
        let list; try { list = sheet.cssRules; } catch (_) { continue; }
        for (const rule of list) {
          if (rule instanceof CSSFontFaceRule) { if (/TripLOG (Jua|Collaboration)/.test(rule.style.getPropertyValue('font-family'))) fonts.push([rule, sheet.href || document.baseURI]); }
          else if (rule instanceof CSSStyleRule && wanted.test(rule.selectorText)) rules.push(rule.cssText.replaceAll('body.rd-app ', ''));
        }
      }
      const faces = await Promise.all(fonts.map(async ([rule, base]) => { const source = rule.style.getPropertyValue('src').match(/url\(["']?([^"')]+)/)?.[1], range = rule.style.getPropertyValue('unicode-range'); return `@font-face{font-family:${rule.style.getPropertyValue('font-family')};font-weight:${rule.style.getPropertyValue('font-weight') || 400};src:url(${await pack(new URL(source, base).href)}) format('woff2');${range ? `unicode-range:${range};` : ''}}`; }));
      return `${faces.join('')}*{margin:0;box-sizing:border-box;animation:none!important;transition:none!important}${rules.join('')}`;
    })();
    styles.catch(() => { styles = null; });
    return styles;
  }
  const load = source => new Promise((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('Drawing failed')); image.src = source; });

  // sheet: { W, H, html }. ratio is lowered for very tall pictures.
  async function canvas(sheet, ratio = 3) {
    const scale = Math.min(ratio, 16000 / sheet.H, Math.sqrt(16000000 / (sheet.W * sheet.H))), box = document.createElement('div');
    box.className = 'gl'; box.style.cssText = `--tk-display:'TripLOG Jua','TripLOG Collaboration',sans-serif;--sk-disp:'TripLOG Jua','TripLOG Collaboration',sans-serif;--tk-font:'TripLOG Collaboration',sans-serif;width:${sheet.W}px;height:${sheet.H}px;overflow:hidden;background:#fff`; box.innerHTML = sheet.html;
    await Promise.all([...box.querySelectorAll('img')].map(async image => {
      const choices = [image.getAttribute('src'), image.dataset.artFallback, image.dataset.sceneFallback, image.dataset.sceneUniversal].filter(value => value && own(value));
      for (const choice of choices) { try { image.setAttribute('src', await pack(choice)); return; } catch (_) { /* Try the next drawing. */ } }
      image.remove();
    }));
    box.querySelectorAll('img').forEach(image => { for (const name of [...image.getAttributeNames()]) if (name.startsWith('data-') || name === 'decoding') image.removeAttribute(name); });
    const markup = new XMLSerializer().serializeToString(box), style = await css();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.W * scale}" height="${sheet.H * scale}" viewBox="0 0 ${sheet.W} ${sheet.H}"><foreignObject width="${sheet.W}" height="${sheet.H}"><div xmlns="http://www.w3.org/1999/xhtml"><style>${style.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style>${markup}</div></foreignObject></svg>`;
    const source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, target = document.createElement('canvas');
    target.width = Math.round(sheet.W * scale); target.height = Math.round(sheet.H * scale);
    const g = target.getContext('2d'); let image = await load(source); await image.decode?.().catch(() => {});
    // WebKit paints packed fonts and drawings only from the second time on.
    if (/AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent)) for (let i = 0; i < 2; i++) { g.drawImage(image, 0, 0); await new Promise(resolve => setTimeout(resolve, 180)); image = await load(source); }
    g.fillStyle = '#fff'; g.fillRect(0, 0, target.width, target.height); g.drawImage(image, 0, 0, target.width, target.height);
    return target;
  }
  const blobOf = (target, type, quality) => new Promise((resolve, reject) => target.toBlob(blob => blob ? resolve(blob) : reject(new Error('Picture failed')), type, quality));
  const png = async (sheet, ratio) => blobOf(await canvas(sheet, ratio), 'image/png');

  // One full-page picture per A4 page.
  async function pdf(sheets, title) {
    const encode = new TextEncoder(), parts = [], offsets = []; let size = 0;
    const add = value => { const bytes = typeof value === 'string' ? encode.encode(value) : value; parts.push(bytes); size += bytes.length; };
    const object = (id, body) => { offsets[id] = size; add(`${id} 0 obj\n`); body.forEach(add); add('\nendobj\n'); };
    const utf16 = value => `<FEFF${[...Array(value.length).keys()].map(i => value.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase()}>`;
    add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
    object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    object(2, [`<< /Type /Pages /Count ${sheets.length} /Kids [${sheets.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`]);
    object(3, [`<< /Title ${utf16(title)} /Producer (TripLOG) >>`]);
    for (const [i, sheet] of sheets.entries()) {
      const target = await canvas(sheet, 4), bytes = new Uint8Array(await (await blobOf(target, 'image/jpeg', .92)).arrayBuffer()), id = 4 + i * 3, [width, height] = sheet.W > sheet.H ? [841.89, 595.28] : [595.28, 841.89], draw = `q ${width} 0 0 ${height} 0 0 cm /P Do Q`;
      object(id, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /P ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`]);
      object(id + 1, [`<< /Type /XObject /Subtype /Image /Width ${target.width} /Height ${target.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`, bytes, '\nendstream']);
      object(id + 2, [`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`]);
    }
    const start = size, count = offsets.length;
    add(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map(at => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  const name = value => String(value).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'TripLOG';
  function save(blob, file) {
    const link = document.createElement('a'), url = URL.createObjectURL(blob);
    link.href = url; link.download = file; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  // The phone's own share sheet when there is one, otherwise a saved file.
  async function share(list, title) {
    const parcel = list.map(({ blob, file }) => new File([blob], file, { type: blob.type }));
    if (navigator.canShare?.({ files: parcel })) {
      try { await navigator.share({ files: parcel, title }); return 'shared'; }
      catch (error) { if (error?.name === 'AbortError') return 'canceled'; }
    }
    for (const { blob, file } of list) { save(blob, file); if (list.length > 1) await new Promise(resolve => setTimeout(resolve, 250)); }
    return 'saved';
  }
  // Paper keeps sharp text: the markup itself is printed, not a picture of it.
  async function print(sheets, title) {
    const report = els.printReport, before = document.title;
    report.dataset.reportType = 'glance';
    report.innerHTML = sheets.map(sheet => `<div class="ex-paper gl-paper${sheet.W > sheet.H ? ' is-wide' : ''}"><div class="gl" style="width:${sheet.W}px;height:${sheet.H}px;transform:scale(${((sheet.W > sheet.H ? 1122.5 : 793.7) / sheet.W).toFixed(5)});transform-origin:0 0">${sheet.html}</div></div>`).join('');
    await Promise.all([document.fonts.ready, ...[...report.querySelectorAll('img')].map(image => Promise.race([image.decode().catch(() => { image.hidden = true; }), new Promise(resolve => setTimeout(resolve, 5000))]))]);
    await new Promise(resolve => requestAnimationFrame(resolve));
    window.addEventListener('afterprint', () => { document.title = before; report.replaceChildren(); }, { once: true });
    document.title = name(title); window.print();
  }
  document.addEventListener('error', event => {
    const image = event.target; if (!(image instanceof HTMLImageElement) || !image.closest('#printReport')) return;
    for (const key of ['artFallback', 'sceneFallback', 'sceneUniversal']) { const next = image.dataset[key]; delete image.dataset[key]; if (next && next !== image.getAttribute('src')) { image.src = next; return; } }
  }, true);
  window.TripLog.register('features.glance.image', { canvas, png, pdf, save, share, print, name });
})();
