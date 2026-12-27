(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const M = () => window.TripLog.features.redesign.model;
  const { icon, text, button, row, avatar } = window.TripLog.ui.markup;
  const logo = '<img class="rd-logo" src="src/assets/triplog-wordmark.png" alt="TripLOG">';
  let ready = false, lastTrip = '';
  const canEditTripSettings = () => {
    const record = window.TripLogSyncRepository.cached(state.id);
    return record?.role !== 'viewer' && !record?.archivedAt;
  };
  const canEditExpenseSplits = () => {
    const record = window.TripLogSyncRepository.cached(state.id);
    return !record?.archivedAt && !record?.removal;
  };
  const tripForm = () => window.TripLog.features.home.tripForm;
  const isTripEditing = () => tripForm().isEditing();
  const cancelTripEdit = () => tripForm().cancelEdit();
  function members() { const list = window.TripLog.features.collaboration.tripCollaboration.getTripMembers(); return list.length ? list : [{name:'나'}, ...(state.companions || [])]; }
  function addView(page, markup) {
    const view = document.createElement('div');
    view.className = `rd-content rd-${page}`;
    view.innerHTML = markup;
    $(`#${page}Page`).replaceChildren(view);
  }
  function open(id) {
    const el = $(`#${id}`); if (!el || el.open) return;
    const returnFocus = document.activeElement;
    window.TripLog.ui.dialog.open(el, { returnFocus });
  }
  function closeAll() { $$('.rd-dialog[open], .tl-dialog[open]').forEach(el => el.close()); window.TripLog.ui.sketch.closeAll(); }
  function navigate(page, { replace = false, date } = {}) {
    const samePage = page === activePage;
    if (page === 'itinerary') {
      state.selectedItineraryDate = date === 'all' || getTripDays().some(day => day.date === date) ? date : getDefaultItineraryDate();
      if (state.selectedItineraryDate !== 'all') state.lastActiveItineraryDate = state.selectedItineraryDate;
    }
    closeAll(); window.TripLog.features.itinerary.workspace?.close?.();
    const url = window.TripLog.navigation.pageRouter.pageUrl(page);
    if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState']({ page }, '', url);
    setActivePage(page);
    if (samePage && ['itinerary', 'travel'].includes(page)) window.TripLog.features.render.main.render({ pageOnly: true });
  }
  function selectNavigationItem(key) {
    const companionTabs = { today: 'today', review: 'review', wallet: 'wallet', tools: 'tools' };
    if (companionTabs[key]) {
      window.TripLog.features.travelCompanion.workspace.open(companionTabs[key]); return;
    }
    if (['expenses', 'expense-new', 'receipt', 'settlement'].includes(key)) {
      navigate(key === 'settlement' ? 'settlement' : 'budget');
      if (key === 'expense-new') window.TripLog.features.expenses.sheet.open();
      if (key === 'receipt') window.TripLog.features.expenses.receipt.open();
      return;
    }
    if (key === 'itinerary') { navigate('itinerary'); return; }
    navigate('report');
    if (key === 'pdf') window.TripLog.features.reports.pdf.open('full');
    else window.TripLog.features.reports.workspace.setTab(key === 'report-itinerary' ? 'itinerary' : key === 'report-recap' ? 'recap' : 'expenses');
  }
  function confirmAction(message) {
    return window.TripLog.ui.confirmation.ask(message);
  }
  function setup() {
    if(ready)return;ready=true;lastTrip=state.id;document.body.classList.add('rd-app');
    const header = window.TripLog.navigation.appHeader;
    $('#appShell').insertAdjacentHTML('afterbegin', header.markup());
    const sync = els.itineraryPageButton;
    sync.className = 'rd-button rd-sync';
    sync.replaceChildren();
    sync.setAttribute('aria-label', '저장 상태 자세히 보기');
    $('.rd-header-actions').prepend(sync);
    $('#appShell').insertAdjacentHTML('beforeend',`${header.quickAdd()}<nav class="rd-nav" aria-label="주 메뉴"></nav>`);
    addView('overview','<div id="rdOverview"></div>');
    addView('start', window.TripLog.features.home.tripLibrary.markup());
    tripForm().setup();
    window.TripLog.features.settings.workspace.setup(); window.TripLog.features.home.tripChooser.setup();
    $$('.custom-date-button').forEach(el=>{el.insertAdjacentHTML('afterbegin',icon('calendar-blank'));$('.custom-date-icon',el).innerHTML=icon('caret-down');});
    window.TripLog.ui.confirmation.setup();
    window.TripLog.navigation.tripNavigation.setup({ navigate, select: selectNavigationItem });
    document.addEventListener('click',handleClick);
    window.addEventListener('popstate', async () => {
      const url = new URL(location.href), tripId = url.searchParams.get('trip');
      let page = url.searchParams.get('page') || 'start';
      if (tripId && tripId !== state.id) {
        if (window.TripLog.persistence.stateStorage.getTrips().some(trip => trip.id === tripId)) {
          if (await window.TripLog.persistence.stateStorage.switchTrip(tripId) === false) return;
          if (location.href !== url.href) return;
        } else page = 'start';
      }
      navigate(page, { replace: true });
    });
    window.TripLog.features.home.tripLibrary.setup();
    window.TripLog.features.overview.workspace.setup();
    window.TripLog.features.quickAdd.workspace.setup();
    window.TripLog.features.search.workspace.setup();
    $('#triplogFormSources').remove();
    render();
  }
  function render({ pageOnly = false } = {}) {
    if(!ready)return;
    if(lastTrip!==state.id){closeAll();lastTrip=state.id;}
    $$('[data-rd-trip]').forEach(el=>el.textContent=state.tripName||'새로운 여행');
    window.TripLog.ui.tripContext.update(state);
    window.TripLog.navigation.tripNavigation.sync();
    window.TripLog.navigation.appHeader.render(state, members());
    if (!window.TripLog.features.home.tripLibrary.reconcileInitialTrip()) {
      if (activePage === 'overview') window.TripLog.features.overview.arrival.draw();
      return;
    }
    window.TripLog.features.overview.arrival.done();
    if(activePage==='overview')window.TripLog.features.overview.workspace.render();
    if(activePage==='start')window.TripLog.features.home.tripLibrary.render();
    window.TripLog.features.expenses.ledger.render();
    window.TripLog.features.settlement.board.render();
    if(activePage==='report')window.TripLog.features.reports.workspace.render();
    window.TripLog.features.settings.workspace.render();
    if (pageOnly) return;
    renderMembers();
    window.TripLog.features.home.tripChooser.refresh();
  }
  function renderMembers() {
    window.TripLog.navigation.appHeader.render(state, members());
    if (!ready) return;
    const team = members();
    $$('.rd-team').forEach(button => {
      button.setAttribute('aria-label', `여행 멤버 ${team.length}명 보기`);
      $('span', button).textContent = `${team.length}명`;
    });
  }
  async function handleClick(event) {
    const nav=event.target.closest('[data-rd-nav]');if(nav){event.preventDefault();navigate(nav.dataset.rdNav);return;}
    const el=event.target.closest('[data-rd-action]');if(!el)return;const action=el.dataset.rdAction;
    if(action.startsWith('nav-')){navigate(action.slice(4));return;}
    const settings = window.TripLog.features.settings;
    switch(action){
      case 'split':navigate('settlement');window.TripLog.features.settlement.board.setTab('items');break;
      case 'pdf':closeAll();window.TripLog.features.reports.pdf.open(activePage === 'itinerary' ? 'itinerary' : 'expense');break;
      case 'profile':settings.sheets.openProfile(el);break;
      case 'companions':case 'invite':settings.workspace.openMembers(el);break;
      case 'settlement-name':settings.sheets.openName('leader',el);break;
      case 'close':el.closest('dialog')?.close();break;
      case 'companion':window.TripLog.features.travelCompanion.workspace.open('today');break;
      case 'companion-transport':window.TripLog.features.travelCompanion.workspace.open('wallet','transport');break;
      case 'companion-stay':window.TripLog.features.travelCompanion.workspace.open('wallet','stay');break;
      case 'companion-transport-new':window.TripLog.features.travelCompanion.workspace.addReservation('transport');break;
      case 'companion-stay-new':window.TripLog.features.travelCompanion.workspace.addReservation('stay');break;
      case 'companion-wallet':window.TripLog.features.travelCompanion.workspace.open('wallet');break;
      case 'companion-tools':window.TripLog.features.travelCompanion.workspace.open('tools');break;
      case 'expense-new':window.TripLog.features.expenses.sheet.open({ from: el });break;
      case 'expense-edit':window.TripLog.features.expenses.sheet.open({ id: el.dataset.id, from: el });break;
      case 'cost-category':
      case 'report-category':window.TripLog.features.expenses.ledger.only(el.dataset.category);break;
      case 'report-expenses':window.TripLog.features.reports.workspace.setTab('expenses');break;
      case 'report-itinerary':window.TripLog.features.reports.workspace.setTab('itinerary');break;
      case 'trip-choose':window.TripLog.features.home.tripChooser.open();break;
      case 'quick-add':window.TripLog.features.quickAdd.workspace.open();break;
      case 'search':window.TripLog.features.search.workspace.open();break;
      case 'reservation-open':window.TripLog.features.travelCompanion.workspace.showReservation(el.dataset.id,true,el.dataset.occurrence);break;
      case 'trip-search-clear':window.TripLog.features.home.tripChooser.clear();break;
      case 'trip-select':{
        const target=window.TripLog.persistence.stateStorage.getTrips().find(trip=>trip.id===el.dataset.id);
        if(!target){window.TripLog.features.home.tripChooser.refresh();showToast('여행 목록 변경됨. 다시 선택');break;}
        if(target.id===state.id){$('#rdTripChooser').close();break;}
        saveStateSilently();window.TripLog.persistence.stateStorage.switchTrip(target.id);navigate('overview');
        showToast({ title: '여행 변경', note: target.tripName || '새 여행', icon: 'book', tone: 'pink' });break;
      }
      case 'trip-open':window.TripLog.persistence.stateStorage.switchTrip(el.dataset.id);navigate('overview');break;
      case 'trip-edit':await tripForm().edit(el.dataset.id);break;
      case 'trip-edit-current':await tripForm().edit(state.id);break;
      case 'new-trip':cancelTripEdit();closeAll();tripForm().create();break;
      case 'packing':closeAll();window.TripLog.features.travelCompanion.tools.open('packing');break;
      case 'history':settings.history.open(el);break;
      case 'pdf-expenses':window.TripLog.features.reports.pdf.open('expense');break;
      case 'pdf-itinerary':window.TripLog.features.reports.pdf.open('itinerary');break;
      case 'pdf-full':window.TripLog.features.reports.pdf.open('full');break;
      case 'sync-status':window.TripLog.sync.statusUi.open();break;
      case 'overview-add-plan':
      case 'overview-itinerary':{
        state.selectedItineraryDate=el.dataset.date||state.startDate;
        state.lastActiveItineraryDate=state.selectedItineraryDate;
        clearItineraryEditMode(false);navigate('itinerary', { date: state.selectedItineraryDate });saveAndRender();
        if(action==='overview-add-plan')window.TripLog.features.itinerary.workspace.show();
        break;
      }
      case 'itinerary-summary':navigate('itinerary', { date: 'all' });window.TripLog.features.itinerary.summary.setMode('summary');saveAndRender();break;
      case 'all-itinerary':navigate('itinerary', { date: 'all' });saveAndRender();break;
      case 'plan':{const item=findItineraryItem(el.dataset.id);if(item){navigate('itinerary', { date: item.date });startItineraryEdit(item);}break;}
    }
  }
  window.TripLog.register('features.redesign.workspace',{setup,render,renderMembers,navigate,open,confirmAction,canEditTripSettings,canEditExpenseSplits,isTripEditing,cancelTripEdit});
})();
