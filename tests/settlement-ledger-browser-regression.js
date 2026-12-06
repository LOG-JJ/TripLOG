// Browser plugin not available. AGENTS.md permits isolated Edge/Playwright fixtures.
// Flow: shared expense table -> inline shared allocation editor -> save/cancel -> same row.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { launchBrowser, waitForApp, stopServer } = require('./helpers/browser-fixture');
const { artifactDirectory } = require('../scripts/helpers/artifact-output');
const { createSettlementPreview } = require('../scripts/preview-settlement-ledger');
async function main() {
  const output = artifactDirectory('settlement-ledger');
  const server = createSettlementPreview(); await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const browser = await launchBrowser(), errors = [];
  let page;
  try {
    const context = await browser.newContext({ serviceWorkers:'block', viewport:{width:390,height:844}, timezoneId:'Asia/Seoul', reducedMotion:'reduce' });
    page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message));
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/Travel?page=settlement&trip=settlement-ledger-fixture`); await waitForApp(page);
    await page.waitForFunction(()=>Boolean(state.collaboration?.ownerId));
    const model = () => page.evaluate(()=>buildSettlementModel({id:'current',state}));
    const snapshot = () => page.evaluate(()=>JSON.stringify([state.entries,state.settlement.itemSplits,state.companions]));
    const tab = name => page.locator('#rdSettlement').getByRole('tab',{name,exact:true}).click();
    const editor = page.locator('#rdExpenseEditor'), panel = page.locator('#stAllocation');
    const open = async()=>{await page.locator('.st-split-toggle[data-id="taxi"]').click();await panel.waitFor({state:'visible'});assert.equal(await editor.isVisible(),false);};
    const close = async()=>{await page.locator('[data-settle-action="inline-cancel"]').click();await panel.waitFor({state:'hidden'});};
    const fill = async values=>{for(let i=0;i<values.length;i++)await panel.locator('[data-split-key]').nth(i).fill(values[i]);};
    const commit = async()=>{await page.locator('#stAllocationSave').click();await panel.waitFor({state:'hidden'});await page.evaluate(()=>window.TripLog.persistence.stateStorage.whenSaved());};
    assert.equal((await model()).transactions[0].amount,45000);
    assert.equal(await page.locator('#rdSettlementSummary .cost-summary-amount').first().innerText(),'180,000원');
    assert.equal(await page.locator('.st-back').innerText(),'지출');
    assert(await page.locator('.st-back.ex-button.ex-secondary').isVisible());
    assert.deepEqual(await page.locator('.st-summary-grid > section').evaluateAll(nodes=>nodes.map(node=>node.classList.contains('st-members')?'members':'transfers')),['members','transfers']);
    assert.equal(await page.locator('.st-member-identity .rd-avatar').count(),2);
    assert.equal(await page.locator('.st-member-identity .rd-settlement-name b').count(),0);
    const original = await snapshot();
    const originalEntries = await page.evaluate(()=>JSON.stringify(state.entries));
    await page.evaluate(()=>window.TripLog.features.settlement.workspace.render());assert.equal(await snapshot(),original);
    for(const width of [320,390,760,851,1440]) {
      await page.setViewportSize({width,height:width<760?950:1000}); await page.evaluate(()=>document.fonts.ready);
      assert(await page.locator('#settlementPage').evaluate(node=>node.scrollWidth<=node.clientWidth+1),`No horizontal overflow at ${width}`);
      const panels=await page.locator('.st-summary-grid > section').evaluateAll(nodes=>nodes.map(node=>{const box=node.getBoundingClientRect();return {x:box.x,y:box.y,width:box.width,bottom:box.bottom};}));
      assert(Math.abs(panels[0].x-panels[1].x)<1&&Math.abs(panels[0].width-panels[1].width)<1&&panels[1].y>panels[0].bottom,'Members are above transfers, both full width');
      await page.screenshot({path:path.join(output,`summary-${width}.png`),fullPage:true,animations:'disabled'});
    }
    await page.setViewportSize({width:390,height:844});await tab('항목별 분담');
    assert.equal(await page.locator('[data-settlement-entry]').count(),3);
    assert.match(await page.locator('[data-settlement-entry="taxi"]').innerText(),/윤디/);
    await page.screenshot({path:path.join(output,'items-390.png'),fullPage:true,animations:'disabled'});
    const row = id => page.locator(`[data-settlement-entry="${id}"]`);
    const rowIds = () => page.locator('[data-settlement-entry]').evaluateAll(rows => rows.map(row => row.dataset.settlementEntry));
    const ledgerWidths = [320,390,760,761,851,1440];
    const dayBeforeDate = row => row.locator('.ex-date-group').evaluate(group => {
      const badge = group.querySelector('.ex-day-badge');
      const date = group.querySelector('time');
      const badgeBox = badge.getBoundingClientRect(), dateBox = date.getBoundingClientRect();
      return badge.textContent === 'Day 2' && badgeBox.width > 0 && badge.scrollWidth <= badge.clientWidth + 1 && badgeBox.right <= dateBox.left &&
        badgeBox.top < dateBox.bottom && dateBox.top < badgeBox.bottom;
    });
    assert.deepEqual(await page.locator('#rdSettlement .ex-table th').allTextContents(),['날짜','내용','카테고리','결제 수단','결제자','금액','분담']);
    const chooseFilter = async (field, label) => {
      await page.locator(`#stFilter${field}Button`).click();
      await page.locator(`#stFilter${field}Menu`).getByRole('option',{name:label,exact:true}).click();
    };
    await page.evaluate(()=>{findEntry('dinner').paymentDate='2026-10-31';window.TripLog.features.settlement.workspace.render();});
    const count = page.locator('.st-filter-count');
    assert.match(await row('dinner').innerText(),/균등/);
    assert.match(await row('taxi').innerText(),/75% · 25%/);
    assert.doesNotMatch(await row('taxi').innerText(),/직접 분담/);
    for (const width of ledgerWidths) {
      await page.setViewportSize({width,height:844});
      const controls = await page.locator('.st-filter-fields .custom-select-button').evaluateAll(buttons => buttons.map(button => {
        const value = button.querySelector('.custom-select-value');
        return { top:button.getBoundingClientRect().top, fits:value.scrollWidth<=value.clientWidth+1 };
      }));
      assert(controls.length===3 && controls.every(control => control.top===controls[0].top && control.fits),`Three legible filters on one line at ${width}`);
      assert(await page.locator('#settlementPage').evaluate(node=>node.scrollWidth<=node.clientWidth+1),`Filter and previews fit at ${width}`);
      assert(await dayBeforeDate(row('taxi')),`Settlement Day badge is left of the payment date at ${width}`);
      const desktopPayer = row('taxi').locator('.ex-row-payer');
      const mobilePayer = row('taxi').locator('.ex-mobile-payer');
      if (width > 760) {
        assert.equal(await desktopPayer.innerText(),'윤디');
        assert(await desktopPayer.evaluate(cell => {
          const payer = cell.getBoundingClientRect();
          const payment = cell.previousElementSibling.getBoundingClientRect();
          const amount = cell.nextElementSibling.getBoundingClientRect();
          return payer.width > 0 && getComputedStyle(cell).fontSize === '12px' && payment.right <= payer.left && payer.right <= amount.left;
        }),`Compact payer column is between payment and amount at ${width}`);
        assert.equal(await mobilePayer.isVisible(),false);
      } else {
        assert.equal(await desktopPayer.isVisible(),false);
        assert.equal(await mobilePayer.getAttribute('title'),'결제자 윤디');
        assert(await mobilePayer.evaluate(payer => {
          const method = payer.previousElementSibling.getBoundingClientRect();
          const name = payer.getBoundingClientRect();
          return name.width > 0 && method.right <= name.left && method.top < name.bottom && name.top < method.bottom;
        }),`Payer is next to the payment method at ${width}`);
      }
      if (width === 390 || width === 1440) {
        if (width === 390) await page.locator('#stPanel').evaluate(panel=>panel.scrollIntoView({block:'center'}));
        await page.mouse.move(0,0);
        await page.screenshot({path:path.join(output,`payer-settlement-${width}.png`),animations:'disabled'});
      }
    }
    await page.screenshot({path:path.join(output,'filters-desktop.png'),fullPage:true,animations:'disabled'});
    await page.setViewportSize({width:390,height:844});
    await page.locator('#stFilterDateButton').press('ArrowDown');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    assert.deepEqual(await rowIds(),['dinner'],'Date filter uses payment date instead of itinerary date');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'stFilterDateButton');
    await chooseFilter('Date','11.01');
    assert.equal(await count.innerText(),'2건');
    await chooseFilter('Category','교통');
    await chooseFilter('Payment','현금');
    assert.deepEqual(await rowIds(),['taxi']);
    await open();await fill(['25000','15000']);
    await page.locator('#stAllocationForm').evaluate(form=>form.scrollIntoView({block:'center'}));
    await page.mouse.move(0,0);
    await page.screenshot({path:path.join(output,'filters-mobile-edit.png'),animations:'disabled'});
    await chooseFilter('Payment','카드');
    assert.equal(await count.innerText(),'0건');
    assert.match(await page.locator('.st-filter-empty').innerText(),/조건에 맞는 지출이 없어요/);
    assert.equal(await panel.isVisible(),false);
    await page.screenshot({path:path.join(output,'filters-mobile-empty.png'),fullPage:true,animations:'disabled'});
    await page.getByRole('button',{name:'필터 초기화',exact:true}).click();
    assert.equal(await count.innerText(),'3건');
    assert.equal(await panel.locator('[data-split-key]').first().inputValue(),'25,000','Changing filters preserves the open draft');
    await close();
    await page.evaluate(()=>{findEntry('dinner').paymentDate='2026-11-01';window.TripLog.features.settlement.workspace.render();});
    await open();
    assert.equal(await page.locator('.st-allocation-row > td').getAttribute('colspan'),'7');
    assert.equal(await row('taxi').locator('.ex-mobile-payer').getAttribute('title'),'결제자 윤디');
    assert.equal(await panel.locator('#amountInput,#rdPayer,#descriptionInput').count(),0);
    assert.equal(await panel.locator('[data-allocation-mode="amount"]').getAttribute('aria-pressed'),'true');
    await fill(['25000','15000']);await close();assert.equal(await snapshot(),original);
    assert.equal(await page.locator('#stTab-items').getAttribute('aria-selected'),'true');assert.match(page.url(),/page=settlement/);
    await open();await fill(['25000','15000']);
    await page.evaluate(()=>{window.__settlementSave=window.TripLog.ui.expenseAllocationEditor.persist;window.TripLog.ui.expenseAllocationEditor.persist=async()=>false;});
    await page.locator('#stAllocationSave').click();await page.waitForFunction(()=>document.querySelector('#stAllocationForm').getAttribute('aria-busy')==='false');
    assert(await panel.isVisible());assert.equal(await snapshot(),original);
    await page.evaluate(()=>{window.TripLog.ui.expenseAllocationEditor.persist=window.__settlementSave;});await close();
    await open();await panel.getByRole('button',{name:'비율',exact:true}).click();await fill(['50','50']);
    await fill(['50','40']);assert(await page.locator('#stAllocationSave').isDisabled());
    await fill(['50','50']);
    for(const width of [320,390,760,851,1440]) {
      await page.setViewportSize({width,height:1000});
      assert(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth+1),`Inline allocation fits at ${width}`);
      assert(await panel.locator('input').first().evaluate(node=>getComputedStyle(node).fontSize==='16px'));
      await panel.scrollIntoViewIfNeeded();await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:path.join(output,`inline-percent-${width}.png`),fullPage:true,animations:'disabled'});
    }
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'inline-editor-390.png'),animations:'disabled'});
    await commit();assert.match(page.url(),/page=settlement/);assert.equal(await page.locator('#stTab-items').getAttribute('aria-selected'),'true');
    assert.equal((await model()).transactions[0].amount,55000);
    assert.equal(await page.evaluate(()=>JSON.stringify(state.entries)),originalEntries,'Only allocation changes; expense data and payer remain byte-for-byte unchanged');
    await open();await panel.getByRole('button',{name:'금액',exact:true}).click();await fill(['23000','17000']);
    await panel.locator('[data-split-key]').first().focus();
    await page.evaluate(()=>{render();});await page.evaluate(()=>new Promise(requestAnimationFrame));
    assert.equal(await panel.locator('[data-split-key]').first().inputValue(),'23,000','Background renders preserve the draft');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'stSplitInput-0','Background render restores input focus');
    await page.evaluate(()=>{window.TripLog.ui.expenseAllocationEditor.persist=async()=>{throw new Error('inline fixture failure');};});
    await page.locator('#stAllocationSave').click();await page.waitForFunction(()=>document.querySelector('#stAllocationError')?.textContent.includes('inline fixture failure'));
    assert.equal((await model()).transactions[0].amount,55000);assert(await panel.isVisible());
    await page.evaluate(()=>{window.TripLog.ui.expenseAllocationEditor.persist=window.__settlementSave;});await close();
    await open();await fill(['23000','17000']);
    const beforePending=await snapshot();
    await page.evaluate(()=>{window.__inlineSaveCount=0;window.TripLog.ui.expenseAllocationEditor.persist=async()=>{window.__inlineSaveCount++;await new Promise(resolve=>window.__releaseInlineSave=resolve);return false;};});
    await page.locator('#stAllocationSave').click();await page.waitForFunction(()=>document.querySelector('#stAllocationForm').getAttribute('aria-busy')==='true');
    await page.evaluate(()=>{document.querySelector('#stAllocationForm').requestSubmit();document.querySelector('.st-split-toggle[data-id="dinner"]').click();});
    assert.equal(await page.evaluate(()=>window.__inlineSaveCount),1,'Pending persistence cannot be submitted twice');
    assert.match(await page.locator('#stAllocationForm').getAttribute('aria-label'),/택시/);
    await page.evaluate(()=>window.__releaseInlineSave());
    await page.waitForFunction(()=>document.querySelector('#stAllocationForm').getAttribute('aria-busy')==='false');
    assert.equal(await snapshot(),beforePending);assert.equal(await panel.locator('[data-split-key]').first().inputValue(),'23,000');
    await page.evaluate(()=>{window.TripLog.ui.expenseAllocationEditor.persist=window.__settlementSave;});await close();
    await open();await page.evaluate(()=>{findEntry('taxi').amount=41000;render();});
    assert(await page.locator('#stAllocationSave').isDisabled());assert.match(await panel.innerText(),/다른 곳에서 변경/);
    await page.evaluate(()=>{findEntry('taxi').amount=40000;});await close();
    await open();await page.evaluate(()=>{window.__members=state.companions;state.companions=[];render();});
    assert(await page.locator('#stAllocationSave').isDisabled());assert.match(await panel.innerText(),/동행 정보가 변경/);
    await page.evaluate(()=>{state.companions=window.__members;});await close();
    await open();await page.evaluate(()=>{window.__record=window.TripLogSyncRepository.cached;window.TripLogSyncRepository.cached=(...args)=>({...window.__record(...args),role:'viewer'});render();});
    assert(await page.locator('#stAllocationSave').isEnabled(),'All accepted members can edit splits');
    await page.evaluate(()=>{window.TripLogSyncRepository.cached=window.__record;render();});await close();
    const columns=selector=>page.locator(selector).evaluateAll(rows=>rows.map(row=>[row.dataset.id,row.querySelector('time').dateTime,row.querySelector('.ex-entry-title').textContent,row.querySelector('.ex-row-category').textContent,row.querySelector('.ex-row-payment').textContent,row.querySelector('.ex-row-amount strong').textContent]));
    const settlementColumns=await columns('#rdSettlement .st-ledger-row');
    await tab('정산 요약');assert.match(await page.locator('.rd-transfers').innerText(),/55,000원/);
    await page.locator('.st-back').click();assert.match(page.url(),/page=budget/);
    assert.equal(await page.locator('#rdBudgetSummary .cost-summary-amount').first().innerText(),'180,000원');
    assert.deepEqual(await columns('#rdExpenseList > tr[data-id]'),settlementColumns,'Both screens render the same common expense row data');
    assert.equal(await page.locator('#budgetPage .ex-table th').count(),6);
    const budgetTaxi = page.locator('#rdExpenseList tr[data-id="taxi"]');
    assert.equal(await budgetTaxi.locator('.ex-row-payer,.ex-mobile-payer').count(),0);
    for (const width of ledgerWidths) {
      await page.setViewportSize({width,height:844});
      assert(await dayBeforeDate(budgetTaxi),`Expense Day badge is left of the payment date at ${width}`);
      assert(await page.locator('#budgetPage').evaluate(node=>node.scrollWidth<=node.clientWidth+1),`Expense table fits at ${width}`);
      if (width === 390 || width === 1440) {
        await page.waitForFunction(()=>!document.querySelector('.toss-toast.show'));
        if (width === 390) await page.locator('#rdExpenseList').evaluate(list=>list.scrollIntoView({block:'center'}));
        await page.mouse.move(0,0);
        await page.screenshot({path:path.join(output,`payer-budget-${width}.png`),animations:'disabled'});
      }
    }
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>startEdit(findEntry('taxi')));await editor.waitFor({state:'visible'});
    assert.deepEqual(await page.locator('#exAllocation [data-split-key]').evaluateAll(nodes=>nodes.map(node=>node.value)),['20,000','20,000'],'The expense editor reads the same saved allocation');
    await editor.locator('.rd-dialog-head [data-rd-action="close"]').click();
    await page.evaluate(()=>window.TripLog.features.redesign.workspace.navigate('settlement'));
    await page.evaluate(async()=>{state.companions[0].individualSpent=9000;await saveAndRender();});
    assert(await page.locator('.st-notice').isVisible());assert.equal((await model()).transactions.length,0);
    const legacy = await snapshot();
    await page.locator('[data-settle-action="migrate"]').click();await page.locator('#rdConfirmCancel').click();assert.equal(await snapshot(),legacy);
    await page.locator('[data-settle-action="migrate"]').click();
    assert.match(await page.locator('#rdConfirmDescription').innerText(),/2026-10-31/);
    await page.evaluate(()=>{state.companions[0].individualSpent=10000;});await page.locator('#rdConfirmAccept').click();
    await page.waitForFunction(()=>document.querySelector('.st-message')?.textContent.includes('내용이 바뀌었어요'));
    assert.equal(await page.evaluate(()=>state.entries.length),3);
    await page.evaluate(()=>{window.__settlementSave=saveAndRender;saveAndRender=async()=>false;});
    await page.locator('[data-settle-action="migrate"]').click();await page.locator('#rdConfirmAccept').click();
    await page.waitForFunction(()=>document.querySelector('.st-message')?.textContent.includes('저장하지 못했어요'));
    assert.equal(await page.evaluate(()=>state.companions[0].individualSpent),10000);assert.equal(await page.evaluate(()=>state.entries.length),3);
    await page.evaluate(()=>{saveAndRender=async()=>{throw new Error('fixture storage failure');};});
    await page.locator('[data-settle-action="migrate"]').click();await page.locator('#rdConfirmAccept').click();
    await page.waitForFunction(()=>document.querySelector('.st-message')?.textContent.includes('fixture storage failure'));
    assert.equal(await page.evaluate(()=>state.entries.length),3);
    await page.evaluate(()=>{saveAndRender=window.__settlementSave;});
    await page.locator('[data-settle-action="migrate"]').click();
    assert.equal(await page.evaluate(()=>window.TripLog.features.settlement.workspace.migrateLegacy()),false,'In-flight migration cannot duplicate entries');
    await page.locator('#rdConfirmAccept').click();await page.locator('.st-notice').waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>state.entries.length),4);assert.equal(await page.evaluate(()=>state.companions[0].individualSpent),0);
    assert.equal((await model()).totalTripSpent,190000);assert.equal((await model()).transactions[0].amount,50000);
    await tab('항목별 분담');await open();await fill(['23000','17000']);
    const statusButton = name => panel.getByRole('group',{name:'분담 진행 상태'}).getByRole('button',{name,exact:true});
    const savedSplit = () => page.evaluate(()=>state.settlement.itemSplits['current:taxi']);
    const beforeStatus = await savedSplit();
    assert.equal(await statusButton('완료').getAttribute('aria-pressed'),'true');
    await page.evaluate(()=>{window.__statusPersist=window.TripLog.ui.expenseAllocationEditor.persistStatus;window.TripLog.ui.expenseAllocationEditor.persistStatus=async()=>false;});
    await statusButton('진행 중').click();
    await page.locator('.toss-toast.show').filter({hasText:'진행 상태를 저장하지 못했어요.'}).waitFor();
    assert.deepEqual(await savedSplit(),beforeStatus,'Failed status write keeps the previous status and split');
    assert.equal(await statusButton('완료').getAttribute('aria-pressed'),'true');
    await page.evaluate(()=>{window.TripLog.ui.expenseAllocationEditor.persistStatus=window.__statusPersist;});
    await statusButton('진행 중').click();
    await page.waitForFunction(()=>state.settlement.itemSplits['current:taxi'].status==='in-progress' && document.querySelector('#stAllocationForm').getAttribute('aria-busy')==='false');
    assert.equal(await statusButton('진행 중').evaluate(button=>getComputedStyle(button).backgroundColor),'rgb(225, 239, 255)');
    assert.deepEqual(await savedSplit(),{...beforeStatus,status:'in-progress'},'Changing status saves only the status');
    assert.equal((await model()).transactions[0].amount,50000,'Status and draft do not affect the settlement calculation');
    assert.equal(await panel.locator('[data-split-key]').first().inputValue(),'23,000');
    await page.setViewportSize({width:320,height:844});
    assert(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth+1),'Status toggle fits at 320px');
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>!document.querySelector('.toss-toast.show'));
    await page.locator('#stAllocationForm').evaluate(form=>form.scrollIntoView({block:'center'}));
    await page.mouse.move(0,0);
    await page.screenshot({path:path.join(output,'status-mobile-edit.png'),animations:'disabled'});
    await commit();
    assert.equal((await savedSplit()).status,'in-progress','Saving allocation keeps the selected status');
    assert.match(await row('taxi').innerText(),/57\.5% · 42\.5%/);
    assert.match(await row('taxi').innerText(),/진행 중/);
    await page.waitForFunction(()=>!document.querySelector('.toss-toast.show'));
    await page.locator('.st-filter-fields').scrollIntoViewIfNeeded();
    await page.mouse.move(0,0);
    await page.screenshot({path:path.join(output,'status-mobile-list.png'),animations:'disabled'});
    const transactions = (await model()).transactions;
    await tab('정산 요약');
    await page.reload();await waitForApp(page);assert.equal(await page.evaluate(()=>state.entries.length),4);
    await tab('항목별 분담');
    assert.match(await row('taxi').innerText(),/진행 중/);
    await open();await statusButton('완료').click();
    await page.waitForFunction(()=>state.settlement.itemSplits['current:taxi'].status==='complete' && document.querySelector('#stAllocationForm').getAttribute('aria-busy')==='false');
    assert.deepEqual((await model()).transactions,transactions);
    await close();assert.match(await row('taxi').innerText(),/완료/);
    await tab('정산 요약');
    assert.equal(await page.evaluate(()=>window.TripLog.features.settlement.workspace.migrateLegacy()),false);
    await page.evaluate(async()=>{state.settlement.itemSplits['current:taxi'].shares.removed=100;await saveAndRender();});
    assert.equal((await model()).transactions.length,0);assert.match(await page.locator('.rd-transfers').innerText(),/분담/);
    await tab('항목별 분담');assert.match(await page.locator('[data-settlement-entry="taxi"]').innerText(),/삭제된 멤버/);
    await page.evaluate(()=>{state.entries=[{id:'refund-only',date:state.startDate,amount:-101,category:'교통',description:'환불',payerKey:'leader'}];state.settlement.itemSplits={};window.TripLog.features.settlement.workspace.render();});
    assert.equal(await page.locator('.st-refund').innerText(),'환불');assert.equal(await page.locator('[data-settle-action="edit"]').count(),0);
    assert.equal((await model()).totalTripSpent,-101);assert.equal((await model()).memberSummaries.reduce((n,m)=>n+m.balance,0),0);
    await page.evaluate(()=>{state.entries=[{id:'large',date:state.startDate,amount:12345678,category:'기타',description:'긴 이름의 여행 지출 내역',payerKey:'companion:yundi'}];state.companions[0].name='이름이 길어도 읽을 수 있는 동행';window.TripLog.features.settlement.workspace.setTab('summary',false);});
    for(const width of [320,390,850,1440]) {
      await page.setViewportSize({width,height:1000});
      assert(await page.locator('#settlementPage').evaluate(node=>node.scrollWidth<=node.clientWidth+1),'Long names and large amounts fit');
    }
    await tab('항목별 분담');
    for(const width of [320,390,761,1440]) {
      await page.setViewportSize({width,height:844});
      const payer = width > 760 ? row('large').locator('.ex-row-payer > span') : row('large').locator('.ex-mobile-payer');
      assert.match(await payer.getAttribute('title'),/이름이 길어도 읽을 수 있는 동행/);
      assert(await page.locator('#settlementPage').evaluate(node=>node.scrollWidth<=node.clientWidth+1),`Long payer name fits at ${width}`);
    }
    await tab('정산 요약');
    await page.evaluate(()=>{state.entries=[];window.TripLog.features.settlement.workspace.render();});
    assert.match(await page.locator('.rd-transfers').innerText(),/기록한 지출이 없어요/);
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({ok:true,widths:ledgerWidths,flows:['shared expense table parity, payer column, and day/date order','payment date/category/payment filtering, keyboard, reset and empty results','inline amount/percent/cancel/failure','allocation-only persistence','status toggle, ratio previews, reload and calculation isolation','pending duplicate prevention','background draft/focus','stale amount/member/permission guards','expense editor parity','migration cancel/stale/failure/throw/retry/reload','invalid shares'],errors},null,2));
    console.log('PASS: settlement payer placement, shared date badges, filters, status persistence, allocation isolation, legacy migration and responsive layouts.');
  } catch(error) { if(page)await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});throw error; }
  finally {await browser.close();await stopServer(server);}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
