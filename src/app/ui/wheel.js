(() => {
  'use strict';
  // A rolling number column. The browser scrolls and snaps; keys work too.
  const S = window.TripLog.ui.sketch, { C, esc } = S, STEP = 40;
  function markup(name, values, value, { label = '', unit = '', w = 96 } = {}) {
    return `<div data-hold data-key="wheel-${name}-${values.length}" data-wheel="${name}" data-value="${value}" role="spinbutton" tabindex="0" aria-label="${esc(label)}" aria-valuemin="${values[0]}" aria-valuemax="${values.at(-1)}" aria-valuenow="${value}" aria-valuetext="${value}${esc(unit)}" class="rel" style="width:${w}px;height:200px;overflow:hidden auto;scroll-snap-type:y mandatory;scrollbar-width:none;touch-action:pan-y;border-radius:14px;overscroll-behavior:contain"><div style="height:80px" aria-hidden="true"></div>${values.map(row => `<div data-row="${row}" aria-hidden="true" class="row ctr disp" style="height:${STEP}px;scroll-snap-align:center;font-size:23px;color:${C.sub};cursor:pointer">${String(row).padStart(2, '0')}</div>`).join('')}<div style="height:80px" aria-hidden="true"></div></div>`;
  }
  const rowsOf = node => [...node.querySelectorAll('[data-row]')];
  function shade(node) {
    const center = node.scrollTop / STEP;
    rowsOf(node).forEach((row, i) => { const d = Math.abs(i - center); if (d > 4) return; row.style.fontSize = `${d < .5 ? 31 : d < 1.5 ? 23 : 18}px`; row.style.color = d < .5 ? C.ink : d < 1.5 ? C.sub : C.faint; });
  }
  // Take a turn that is still coasting before its value is used.
  const flush = root => root.querySelectorAll('[data-wheel]').forEach(node => node.skWheel?.settle?.());
  function bind(root, onChange) {
    root.querySelectorAll('[data-wheel]').forEach(node => {
      const values = rowsOf(node).map(row => Number(row.dataset.row)), want = values.indexOf(Number(node.dataset.value));
      if (!node.skWheel) {
        node.skWheel = { at: want, timer: 0 }; node.scrollTop = Math.max(0, want) * STEP; shade(node);
        const settle = () => { clearTimeout(node.skWheel.timer); if (!node.isConnected || !node.offsetParent) return; const at = Math.max(0, Math.min(values.length - 1, Math.round(node.scrollTop / STEP))); if (at === node.skWheel.at) return; node.skWheel.at = at; onChange(node.dataset.wheel, values[at]); };
        node.skWheel.settle = settle;
        node.addEventListener('scroll', () => { shade(node); clearTimeout(node.skWheel.timer); node.skWheel.timer = setTimeout(settle, 90); }, { passive: true });
        node.addEventListener('click', event => { const row = event.target.closest('[data-row]'); if (row) node.scrollTo({ top: values.indexOf(Number(row.dataset.row)) * STEP, behavior: 'smooth' }); });
        node.addEventListener('keydown', event => {
          const move = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[event.key], to = event.key === 'Home' ? 0 : event.key === 'End' ? values.length - 1 : move ? (node.skWheel.at + move + values.length) % values.length : -1;
          if (to < 0) return; event.preventDefault(); node.scrollTop = to * STEP; clearTimeout(node.skWheel.timer); settle();
        });
      } else if (want >= 0 && want !== node.skWheel.at) { node.skWheel.at = want; node.scrollTop = want * STEP; shade(node); }
    });
  }
  window.TripLog.register('ui.wheel', { markup, bind, flush });
})();
