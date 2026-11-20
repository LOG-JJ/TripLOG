(() => {
  'use strict';
  const { text:t,icon }=window.TripLog.ui.markup;
  const M=()=>window.TripLog.features.travelCompanion.toolsModel;
  const C=()=>window.TripLog.features.travelCompanion.model;
  const V=()=>window.TripLog.features.travelCompanion.toolsView;
  const $=selector=>document.querySelector(selector);
  const titles={packing:'준비물',timezone:'여행지 시간대',calendar:'캘린더 파일',sun:'일출·일몰',time:'한국 ↔ 현지 시간',wifi:'Wi-Fi 공유 QR',units:'단위 변환'};
  const source=new URL(document.currentScript.src);
  const vendorUrl=new URL('../../../../vendor/travel-tools.min.js',source); vendorUrl.search=source.search;
  let dialog,context,options,vendors,packingFilter='all',category='temperature',zoneSaving=false;
  const account=()=>window.TripLog.sync.controller.getAccount()?.id||'device';
  const sameScope=()=>context && context.trip===state.id && context.account===account();
  const editable=()=>window.TripLog.features.redesign.workspace.canEditTripSettings();
  function libraries() {
    if (window.TripLogToolsVendor) return Promise.resolve(window.TripLogToolsVendor);
    if (!vendors) vendors=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=vendorUrl.href;
      script.onload=()=>{if(window.TripLogToolsVendor)resolve(window.TripLogToolsVendor);else{script.remove();vendors=null;reject(new Error('도구를 초기화하지 못했어요. 다시 열어 주세요.'));}};
      script.onerror=()=>{script.remove();vendors=null;reject(new Error('도구를 불러오지 못했어요. 연결 후 다시 열어 주세요.'));};
      document.head.appendChild(script);
    });
    return vendors;
  }
  function controls(root=dialog) {
    root.querySelectorAll('select').forEach(select=>{ setupCustomSelect(select);syncCustomSelect(select,{rebuild:true}); });
    root.querySelectorAll('input[type=date]').forEach(input=>{setupCustomDatePicker(input);syncCustomDatePicker(input);});
    root.querySelectorAll('input[type=time]').forEach(input=>{setupCustomTimePicker(input);syncCustomTimePicker(input);});
  }
  function error(message='') { $('#ctToolError').textContent=message; }
  function footer(tool) {
    const hasAction = ['timezone', 'wifi', 'calendar'].includes(tool);
    const close = V().action('닫기', 'close', hasAction ? 'ex-secondary' : 'ex-primary');
    if(tool==='timezone') return close+`<button type="submit" form="ctZoneForm" class="ex-button ex-primary" id="ctZoneSave"${editable()?'':' disabled'}>적용</button>`;
    if(tool==='wifi') return close+'<button type="submit" form="ctWifiForm" class="ex-button ex-primary">QR 만들기</button>';
    if(tool==='calendar') return close+V().action(icon('download-simple')+' 캘린더 파일 저장','calendar-save','ex-primary');
    return close;
  }
  function refresh() {
    if (!dialog?.open) return;
    if (!sameScope()) {dialog.close();return;}
    if(context.tool==='packing') {
      $('#ctToolBody').innerHTML=V().packing(state,packingFilter);
      if(!editable()) $('#ctToolBody').querySelectorAll('input,button').forEach(control=>{control.disabled=true;});
    }
  }
  function open(tool) {
    if(!titles[tool]) return;
    if(dialog.open) dialog.close();
    context={tool,trip:state.id,account:account()};dialog.tripId=state.id;dialog.dataset.tool=tool;category='temperature';packingFilter='all';
    $('#ctToolTitle').textContent=titles[tool];$('#ctToolBody').innerHTML=V()[tool](state,packingFilter);$('#ctToolFooter').innerHTML=footer(tool);error();controls();
    window.TripLog.ui.dialog.open(dialog);
    if(tool==='packing') refresh();
    if(tool==='timezone') updateZone();
    if(tool==='calendar') updateCalendar();
    if(tool==='sun') updateSun();
    if(tool==='time') updateTime();
    if(tool==='units') updateUnitOptions();
  }
  function updateZone() {
    const select = $('#ctZone'), timeZone = select.value, preview = $('#ctZonePreview');
    try {
      const now = new Date();
      const { date, time } = M().parts(now, timeZone);
      const offset = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' })
        .formatToParts(now).find(part => part.type === 'timeZoneName').value.replace('GMT', 'UTC');
      const destination = M().destination(state);
      const scene = destination?.zone === timeZone ? window.TripLog.shared.destinationScenes.resolve(state) : null;
      const artwork = scene?.dedicated && `<img class="ct-zone-art" src="${t(scene.src)}" data-trip-scene data-scene-fallback="${t(scene.fallbackSrc)}" data-scene-universal="${t(scene.universalSrc)}" width="64" height="48" alt="">`;
      preview.innerHTML = `<div class="ct-zone-city">
          ${artwork || '<i class="ph ph-globe ct-zone-symbol" aria-hidden="true"></i>'}
          <span><strong>${t(zoneName(select))}</strong><small>${t(timeZone)}</small></span>
        </div>
        <div class="ct-zone-offset"><span class="ct-badge">${t(offset)}</span></div>
        <span class="ct-result-label">현재 현지 시간</span>
        <time class="ct-zone-clock" datetime="${now.toISOString()}">${time}</time>
        <span class="ct-zone-date">${V().dateLabel(date)}</span>`;
      error();
    } catch (_) { preview.textContent = '시간대를 선택해 주세요'; }
  }
  function zoneName(select) {
    return select.selectedOptions[0]?.textContent.split(' · ')[0] || '';
  }
  function calendarItems() {
    const all = $('[name=ctCalendarRange]:checked').value === 'all';
    return sortItineraryItems(state.itineraryItems.filter(item => all || item.date === $('#ctCalendarDate').value));
  }
  function updateCalendar() {
    const rows = calendarItems(), groups = new Map(), previewLimit = 5;
    $('#ctCalendarDateField').hidden = $('[name=ctCalendarRange]:checked').value === 'all';
    for (const row of rows.slice(0, previewLimit)) {
      if (!groups.has(row.date)) groups.set(row.date, []);
      groups.get(row.date).push(row);
    }
    const dates = Array.from(groups, ([date, items]) => `<div class="ct-calendar-day">
      <h3>${C().validDate(date) ? `<time datetime="${t(date)}">${V().dateLabel(date)}</time>` : V().dateLabel(date)}</h3>
      <ul>${items.map(row => `<li><span class="ct-calendar-time">${t(row.time || '종일')}${row.endTime ? `<small>– ${t(row.endTime)}</small>` : ''}</span><span>${t(row.place)}</span></li>`).join('')}</ul>
    </div>`).join('');
    $('#ctCalendarPreview').innerHTML = `<h2>일정 미리보기 <small>${rows.length}개</small></h2>
      <div class="ct-calendar-list">${dates || '<p class="ct-muted">내보낼 일정이 없어요</p>'}</div>
      ${rows.length > previewLimit ? `<p class="ct-muted">외 ${rows.length - previewLimit}개 일정</p>` : ''}`;
    $('[data-tool-action=calendar-save]').disabled = !rows.length || !C().defaultZone(state);
  }
  async function updateSun() {
    const current=context,city=M().cityList(state).find(row=>row.id===$('#ctSunCity').value),date=$('#ctSunDate').value;
    if(!city) {$('#ctSunResult').innerHTML='<p class="ct-muted">도시를 선택해 주세요.</p>';error();return;}
    try {
      const library=await libraries();if(context!==current||!dialog.open||city.id!==$('#ctSunCity')?.value||date!==$('#ctSunDate')?.value)return;
      const now = new Date(), sun = M().solar(city, date, library.sunCalc, now);
      const duration = minutes => `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
      if (sun.polar) {
        $('#ctSunResult').innerHTML = `<div class="ct-polar ct-tinted ct-tinted--blue">${icon('sun')}<strong>${sun.polar}</strong><span>이 날짜에는 해가 ${sun.polar === '백야' ? '지지' : '뜨지'} 않아요.</span></div>`;
        error();
        return;
      }
      const visibleSun = sun.today && sun.progress > 0 && sun.progress < 1;
      const localTime = visibleSun ? M().parts(now, city.zone).time : '';
      $('#ctSunResult').innerHTML = `<div class="ct-panel ct-sun-panel">
        <div class="ct-sun-zone"><span class="ct-sr-only">기준 시간대 </span><span>${t(city.zone)}</span></div>
        ${V().sunChart(sun, date, localTime)}
      </div>
      <dl class="ct-sun-lengths ct-tinted">
        <div><dt>${icon('sun')}낮 길이</dt><dd>${duration(sun.minutes)}</dd></div>
        <div><dt>${icon('moon')}밤 길이</dt><dd>${duration(24 * 60 - sun.minutes)}</dd></div>
      </dl>`;
      error();
    } catch (problem) {
      if (context !== current || !dialog.open || city.id !== $('#ctSunCity')?.value || date !== $('#ctSunDate')?.value) return;
      $('#ctSunResult').replaceChildren();
      error(problem.message);
    }
  }
  function updateTime() {
    try {
      const from = $('#ctTimeFrom'), to = $('#ctTimeTo'), date = $('#ctTimeDate').value, time = $('#ctTimeClock').value;
      if (!from.value || !to.value) throw new Error('시간대를 선택해 주세요.');
      const result = M().convertTime(date, time, from.value, to.value);
      const rollover = result.dayDiff < 0 ? '전날' : result.dayDiff > 0 ? '다음 날' : '같은 날';
      const change = result.delta === 0 ? '시차 없음' : `${result.delta > 0 ? '+' : '−'}${Math.abs(result.delta)}시간`;
      const row = (select, value, day) => `<div><span>${t(zoneName(select))}</span>
        <time datetime="${t(day)}T${t(value)}"><strong>${t(value)}</strong><small>${V().dateLabel(day)}</small></time></div>`;
      $('#ctTimeResult').innerHTML = `<div class="ct-time-comparison ct-panel">
        ${row(from, time, date)}
        ${row(to, result.time, result.date)}
        <div class="ct-time-difference"><span class="ct-badge"${result.dayDiff ? ' data-rollover' : ''}>${rollover}</span><b>${change}</b></div>
      </div>`;
      error();
    }catch(problem){$('#ctTimeResult').replaceChildren();error(problem.message);}
  }
  function updateUnitOptions(from) {
    const values=M().units[category],selected=from||M().defaults($('#ctUnitCountry').value,category);
    $('#ctUnitFrom').innerHTML=values.map(([unit,label])=>`<option value="${t(unit)}"${unit===selected?' selected':''}>${t(unit)} · ${label}</option>`).join('');
    syncCustomSelect($('#ctUnitFrom'),{rebuild:true});updateUnit();
  }
  function updateUnit() {
    const from=$('#ctUnitFrom').value,to=M().units[category].find(([unit])=>unit!==from)[0],result=M().convertUnit($('#ctUnitValue').value,category,from);
    const formatted = result === null ? '—' : new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 4 }).format(result);
    $('#ctUnitResult').innerHTML = `<span>변환 결과</span><output><strong>${formatted}</strong><small>${t(to)}</small></output>`;
    const [[base], [alternate]] = M().units[category];
    const reference = category === 'temperature' ? `0 ${base} = ${M().convertUnit('0', category, base)} ${alternate}`
      : `1 ${alternate} = ${M().convertUnit('1', category, alternate)} ${base}`;
    $('#ctUnitReference').textContent = reference;
    error(result===null?'변환할 숫자를 확인해 주세요.':'');
  }
  async function submit(event) {
    if(!event.target.matches('#ctZoneForm,#ctWifiForm'))return;event.preventDefault();if(!sameScope())return;
    const current=context;
    try {
      if(event.target.id==='ctZoneForm') {
        if(zoneSaving||!editable())return;
        const zone=$('#ctZone').value;if(!zone)throw new Error('시간대를 선택해 주세요.');
        zoneSaving=true;$('#ctZoneSave').disabled=true;
        const next=normalizeTravelCompanion(state.travelCompanion,state.itineraryItems);next.timeZone=zone;
        await options.commit({travelCompanion:next});if(context===current&&sameScope())dialog.close();showToast('여행지 시간대를 적용했어요.');
      }else{
        const form=event.target,payload=M().wifiPayload(form.elements.ssid.value,form.elements.password.value,form.elements.security.value);
        const library=await libraries();if(context!==current||!sameScope()||!dialog.open)return;
        // A newer input invalidates the pending render and clears a stale QR.
        if(payload!==M().wifiPayload(form.elements.ssid.value,form.elements.password.value,form.elements.security.value))return;
        const qr=library.qrcode(0,'M');qr.addData(payload,'Byte');qr.make();
        $('#ctWifiQr').innerHTML = qr.createSvgTag({cellSize:4,margin:16,scalable:true}) + `<strong>${icon('wifi-high')}${t(form.elements.ssid.value)}</strong>`;
        $('#ctWifiQr').dataset.ready = 'true';
        $('#ctWifiQr svg').setAttribute('role','img');$('#ctWifiQr svg').setAttribute('aria-label','Wi-Fi 연결 QR 코드');error();
      }
    }catch(problem){if(context===current)error(problem.message||'QR을 만들지 못했어요. 입력 길이를 확인해 주세요.');}
    finally{zoneSaving=false;if($('#ctZoneSave'))$('#ctZoneSave').disabled=!editable();}
  }
  function clearWifiQr() {
    const qr = $('#ctWifiQr'), noPassword = $('#ctWifiSecurity').value === 'nopass';
    delete qr.dataset.ready;
    qr.innerHTML = icon('qr-code') + '<span>QR 만들기를 눌러 주세요</span>';
    $('#ctWifiPassword').disabled = noPassword;
    $('[data-tool-action=wifi-reveal]').disabled = noPassword;
    error();
  }
  function setup(callbacks) {
    if(dialog)return;options=callbacks;
    dialog=window.TripLog.ui.dialog.create({id:'ctToolDialog',labelledBy:'ctToolTitle',className:'rd-dialog tt-dialog ct-dialog',
      markup:`<header class="tt-header"><h1 id="ctToolTitle" tabindex="-1"></h1>${V().action(icon('x'),'close','ct-close','aria-label="닫기"')}</header><div class="tt-scroll ct-body"><div id="ctToolBody"></div><p id="ctToolError" role="alert"></p></div><footer id="ctToolFooter" class="ct-footer"></footer>`,
      fallbackFocus: () => $(`.ct-tool[data-tool-action="${dialog.dataset.tool}"]`),
      onClose:()=>{if(!dialog.open){context=null;$('#ctToolBody').replaceChildren();error();}}});
    document.addEventListener('click',event=>{
      const target=event.target.closest('[data-tool-action]');if(!target)return;
      const action=target.dataset.toolAction;if(titles[action]){open(action);return;}if(!sameScope())return;
      if(action==='close')dialog.close();
      if(action==='packing-filter'){packingFilter=target.dataset.filter;refresh();}
      if(action==='wifi-reveal'){const field=$('#ctWifiPassword'),show=field.type==='password';field.type=show?'text':'password';target.setAttribute('aria-pressed',String(show));target.setAttribute('aria-label',show?'비밀번호 숨기기':'비밀번호 표시');}
      if(action==='time-swap'){const from=$('#ctTimeFrom').value;$('#ctTimeFrom').value=$('#ctTimeTo').value;$('#ctTimeTo').value=from;controls();updateTime();}
      if(action==='unit-category'){category=target.dataset.category;dialog.querySelectorAll('[data-category]').forEach(button=>button.setAttribute('aria-pressed',String(button===target)));updateUnitOptions();}
      if(action==='unit-swap')updateUnitOptions(M().units[category].find(([unit])=>unit!==$('#ctUnitFrom').value)[0]);
      if(action==='calendar-save') {
        try{const trip={...state,itineraryItems:calendarItems()},content=C().createCalendar(trip,C().defaultZone(state));
          const url=URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=V().calendarFilename(state);link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);error();showToast('캘린더 파일을 저장했어요.');
        }catch(problem){error(problem.message);}
      }
    });
    dialog.addEventListener('submit',submit);
    dialog.addEventListener('change',event=>{
      if(!sameScope())return;const id=event.target.id;
      if(id==='ctZone')updateZone();
      if(id.startsWith('ctSun'))updateSun();
      if(id.startsWith('ctTime'))updateTime();
      if(id==='ctUnitCountry')updateUnitOptions();
      if(id==='ctUnitFrom')updateUnit();
      if(event.target.name==='ctCalendarRange'||id==='ctCalendarDate')updateCalendar();
      if(id==='ctWifiSecurity')clearWifiQr();
    });
    dialog.addEventListener('input',event=>{
      if(event.target.id==='ctUnitValue')updateUnit();
      if(event.target.matches('#ctWifiSsid,#ctWifiPassword'))clearWifiQr();
    });
    const refreshClock=()=>{if(document.hidden||!dialog.open||!sameScope())return;if(context.tool==='sun')updateSun();if(context.tool==='timezone')updateZone();};
    setInterval(refreshClock,60000);
    document.addEventListener('visibilitychange',refreshClock);
  }
  window.TripLog.register('features.travelCompanion.tools',{setup,refresh,open,libraries});
})();
