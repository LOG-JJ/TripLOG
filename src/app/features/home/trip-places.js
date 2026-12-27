(() => {
  'use strict';
  const { text } = window.TripLog.ui.markup;
  const K = window.TripLog.ui.kit, { ic } = K;
  const scenes = () => window.TripLog.shared.destinationScenes;
  const countries = () => window.TripLog.data.countries;
  const KOREA = { country: '대한민국', countryCode: 'KR' };
  let index = null, serial = 0;

  function rows() {
    if (index) return index;
    const { normalize, catalog } = scenes(), traveller = window.TripLog.data.destinationScenes.travellerNames || {};
    return index = catalog.map(item => {
      const country = countries().findCountryByCode(item.countryCodes[0]);
      return { item, domestic: item.countryCodes.includes('KR'), country: country?.name || '', name: normalize(item.name),
        names: [item.canonicalInput, ...item.aliases, ...(traveller[item.id]?.split('|') || [])].map(normalize), nation: [country?.name, country?.englishName].filter(Boolean).map(normalize) };
    });
  }
  // City names first, then other spellings, then every city of a country.
  function find(query, mode) {
    const key = scenes().normalize(query);
    if (!key) return [];
    const score = row => row.name === key ? 0 : row.name.startsWith(key) ? 1 : row.names.includes(key) ? 2 : row.names.some(name => name.startsWith(key)) ? 3 : row.nation.some(name => name.startsWith(key)) ? 4 : row.name.includes(key) ? 5 : 9;
    return rows().filter(row => row.domestic === (mode === 'domestic')).map(row => ({ row, rank: score(row) })).filter(hit => hit.rank < 9)
      .sort((a, b) => a.rank - b.rank || a.row.name.length - b.row.name.length || a.row.item.name.localeCompare(b.row.item.name, 'ko-KR'))
      .map(({ row }) => ({ city: row.item.canonicalInput, title: row.item.name, country: row.country, countryCode: row.item.countryCodes[0], id: row.item.id }));
  }
  const same = (a, b) => Boolean(a && b && a.city === b.city && a.countryCode === b.countryCode);

  // Search box, up to three pictures, and a way to write in any other city.
  function create(host, { onChange }) {
    const id = `tripPlace${++serial}`;
    let mode = 'domestic', value = null, open = false;
    host.classList.add('tp-places');
    host.innerHTML = `<label class="tp-search">${ic('search', 22)}<input id="${id}" type="search" maxlength="40" placeholder="도시 이름" aria-label="도시 검색" autocomplete="off" enterkeyhint="search"><button type="button" class="tk-btn" data-place="clear" aria-label="지우기" hidden>${ic('x', 18)}</button></label><div class="tp-results" role="group" aria-label="도시 검색 결과"></div><div class="tp-country" hidden><label for="${id}Country">나라</label><span class="tk-box"><input id="${id}Country" type="text" maxlength="40" placeholder="나라 이름" autocomplete="off"></span><div></div></div>`;
    const input = host.querySelector('.tp-search input'), results = host.querySelector('.tp-results'), nation = host.querySelector('.tp-country input'), nations = host.querySelector('.tp-country div');
    const emit = (typing = false) => onChange(value && value.countryCode ? { city: value.city, country: value.country, countryCode: value.countryCode } : null, typing);
    const picture = row => { const scene = scenes().resolve(row), tone = K.tone(row); return `<span class="tp-picture" style="--book:${K.C[tone]}">${K.picture(scene, 'loading="lazy"')}</span>`; };
    function render() {
      const query = input.value.trim(), all = find(query, mode), limit = open ? all.length : 3;
      let shown = all.slice(0, limit);
      if (value && !value.custom && !shown.some(row => same(row, value))) shown = [value, ...shown.slice(0, limit - 1)];
      // Once a listed city is picked, writing the same letters in is noise.
      const written = query && !(value && !value.custom) && !all.some(row => scenes().normalize(row.title) === scenes().normalize(query) || scenes().normalize(row.city) === scenes().normalize(query));
      host.querySelector('[data-place="clear"]').hidden = !input.value;
      results.innerHTML = shown.map(row => { const on = same(row, value); return `<button type="button" class="tk-btn tp-place" data-place="pick" data-city="${text(row.city)}" data-code="${text(row.countryCode)}" aria-pressed="${on}">${picture(row)}<span class="tp-copy"><b>${text(row.title || row.city)}</b><small>${text(row.country)}</small></span>${on ? K.check(true, 28) : ''}</button>`; }).join('')
        + (all.length > shown.length && !open ? `<button type="button" class="tk-btn tp-more" data-place="more">${all.length - shown.length}곳 더 보기${ic('down', 15, '', 'sub')}</button>` : '')
        + (written ? `<button type="button" class="tk-btn tp-write" data-place="write" aria-pressed="${Boolean(value?.custom)}">${value?.custom ? ic('check', 20) : ic('plus', 20)}<b>${text(query)}</b><small>직접 입력</small></button>` : '');
      host.querySelector('.tp-country').hidden = !(value?.custom && mode === 'overseas');
    }
    function renderNations() {
      const query = nation.value.trim(), exact = countries().findCountryByName(query), list = query && !(exact && value?.countryCode === exact.code) ? countries().searchCountries(query).slice(0, 4) : [];
      nations.innerHTML = list.map(country => `<button type="button" class="tk-btn tk-chip" data-place="nation" data-code="${text(country.code)}">${text(country.name)}</button>`).join('');
    }
    const setNation = country => { value = { ...value, country: country?.name || '', countryCode: country?.code || '' }; emit(); };
    input.addEventListener('input', () => {
      open = false;
      if (value) {
        const query = input.value.trim(), keep = !value.custom && (!query || find(query, mode).some(row => same(row, value)));
        if (!keep) { value = null; emit(true); }
      }
      render();
    });
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
      event.preventDefault(); results.querySelector('.tp-place, .tp-write')?.click();
    });
    nation.addEventListener('input', () => { setNation(countries().findCountryByName(nation.value.trim())); renderNations(); });
    nation.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) { event.preventDefault(); nations.querySelector('button')?.click(); } });
    host.addEventListener('click', event => {
      const button = event.target.closest('[data-place]'), action = button?.dataset.place;
      if (!action) return;
      if (action === 'clear') { input.value = ''; if (value?.custom) { value = null; emit(); } render(); input.focus(); return; }
      if (action === 'more') { const at = results.querySelectorAll('.tp-place').length; open = true; render(); results.querySelectorAll('.tp-place')[at]?.focus({ preventScroll: true }); return; }
      if (action === 'nation') { const country = countries().findCountryByCode(button.dataset.code); nation.value = country.name; setNation(country); renderNations(); nation.focus({ preventScroll: true }); return; }
      if (action === 'write') { value = { city: input.value.trim(), custom: true, ...(mode === 'domestic' ? KOREA : { country: '', countryCode: '' }) }; nation.value = ''; renderNations(); }
      if (action === 'pick') { const row = [...find(input.value, mode), value].find(item => item && item.city === button.dataset.city && item.countryCode === button.dataset.code); if (row) value = row; }
      emit(); render();
      if (action === 'write' && mode === 'overseas') nation.focus({ preventScroll: true });
      else results.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
    render();
    return {
      input,
      set(next) {
        mode = next.mode === 'overseas' ? 'overseas' : 'domestic'; open = false; input.value = ''; nation.value = '';
        value = next.city ? { city: next.city, title: next.city, country: next.country || '', countryCode: next.countryCode || '' } : null;
        nations.innerHTML = ''; render();
      },
      setMode(next) { if (next === mode) return; mode = next; open = false; if (value) { value = null; emit(); } nation.value = ''; nations.innerHTML = ''; render(); },
    };
  }
  window.TripLog.register('features.home.tripPlaces', { find, create });
})();
