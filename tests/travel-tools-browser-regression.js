'use strict';
// Browser plugin is not available; use the project's isolated Playwright fixture.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {launchBrowser,waitForApp,stopServer,blockExternalRequests}=require('./helpers/browser-fixture');
const {artifactDirectory}=require('../scripts/helpers/artifact-output');
const {createExperiencePreview}=require('../scripts/preview-companion-experience');
async function main(){
  const out=artifactDirectory('travel-tools'),server=createExperiencePreview({now:'2026-11-03T04:05:00Z'});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`,browser=await launchBrowser(),errors=[];
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true,reducedMotion:'reduce'});await blockExternalRequests(context,origin);
    const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${origin}/Travel?page=travel&travelTab=tools&trip=companion-experience-fixture`);await waitForApp(page);await page.locator('.ct-tools-grid').waitFor();
    const dialog=page.locator('#ctToolDialog'),open=async tool=>{await page.locator(`.ct-tools-grid [data-tool-action="${tool}"]`).click();await dialog.waitFor({state:'visible'});},close=async()=>{await dialog.locator('.ct-close').click();await dialog.waitFor({state:'hidden'});};
    const set=async(id,value)=>page.evaluate(({id,value})=>{const field=document.getElementById(id);field.value=value;field.dispatchEvent(new Event('change',{bubbles:true}));},{id,value});
    const fits=async()=> {
      const result=await dialog.evaluate(node=>{
        const {left,right,top,bottom}=node.getBoundingClientRect();
        const body=node.querySelector('.ct-body');
        return {inViewport:left>=0&&right<=innerWidth&&top>=0&&bottom<=innerHeight,
          noOverflow:[node,body].every(element=>element.scrollWidth<=element.clientWidth+1)};
      });
      assert.deepEqual(result,{inViewport:true,noOverflow:true});
    };
    const capture=async tool=>{
      await fits();
      await page.locator('.toss-toast.show').waitFor({state:'hidden'});
      await dialog.screenshot({path:path.join(out,tool+'-390.png')});
    };
    const checkSunLengths=async()=>{
      const halves=dialog.locator('.ct-sun-lengths > div');
      await halves.first().waitFor();
      assert.deepEqual(await halves.locator('dt').allTextContents(),['낮 길이','밤 길이']);
      assert.equal(await halves.locator('dt > .ph-sun').count(),1);
      assert.equal(await halves.locator('dt > .ph-moon').count(),1);
      const lengths=await halves.locator('dd').allTextContents();
      const total=lengths.reduce((sum,value)=>{
        const [,hours,minutes]=/^(\d+)시간 (\d+)분$/.exec(value);
        return sum+Number(hours)*60+Number(minutes);
      },0);
      assert.equal(total,24*60);
      const geometry=await halves.evaluateAll(cells=>cells.map((cell,index)=>{
        const frame=cell.getBoundingClientRect();
        const label=cell.querySelector('dt').getBoundingClientRect();
        const duration=cell.querySelector('dd').getBoundingClientRect();
        const style=getComputedStyle(cell);
        const palette=document.createElement('span').style;
        palette.color=style.getPropertyValue(index===0?'--rd-pink':'--rd-blue');
        return {width:frame.width,fits:label.right<=duration.left&&duration.right<=frame.right,
          oneLine:label.top===duration.top,colorMatches:style.backgroundColor===palette.color};
      }));
      assert(Math.abs(geometry[0].width-geometry[1].width)<1);
      assert(geometry.every(half=>half.fits&&half.oneLine&&half.colorMatches));
    };
    const checkSunChart=async()=>{
      const chart=dialog.locator('.ct-sun-arc');
      await chart.waitFor();
      const fits=await chart.evaluate(node=>{
        const events=[...node.querySelectorAll('.ct-arc-event')];
        const labels=events.map(event=>event.querySelector('.ct-arc-event-label').getBBox());
        const boxes=events.map(event=>event.querySelector('.ct-arc-callout').getBBox());
        return boxes[0].x+boxes[0].width<boxes[1].x&&labels.every((label,index)=>
          label.x>=boxes[index].x&&label.x+label.width<=boxes[index].x+boxes[index].width);
      });
      assert(fits);
    };
    const appYellow=async selector=>{
      const style=await dialog.locator(selector).evaluate(node=>{
        const panel=getComputedStyle(node);
        const button=getComputedStyle(node.closest('dialog').querySelector('.ct-footer .ex-primary'));
        return {appFill:panel.backgroundColor===button.backgroundColor,appBorder:panel.borderTopColor===button.borderTopColor,
          appShadow:panel.boxShadow===button.boxShadow,backgroundImage:panel.backgroundImage};
      });
      assert.deepEqual(style,{appFill:true,appBorder:true,appShadow:true,backgroundImage:'none'});
    };
    assert.equal(await page.locator('.ct-tool').count(),7);
    assert.deepEqual(await page.locator('.ct-tool-group h2').allTextContents(),['여행 준비','현지에서']);
    await page.screenshot({path:path.join(out,'main-390.png')});

    await open('packing');
    await capture('packing');
    const unfinished=dialog.getByRole('button',{name:'남은 항목'});
    await unfinished.click();
    assert.equal(await dialog.locator('.ct-packing-list input:checked').count(),0);
    await appYellow('[data-filter=remaining]');
    await dialog.getByRole('button',{name:'전체',exact:true}).click();
    await page.locator('[data-tt-packing="pack-3"]').check();await page.waitForFunction(()=>state.packingList.find(row=>row.id==='pack-3').checked);
    await page.locator('#ttPackingAdd input').fill('교통패스');await page.locator('#ttPackingAdd button').click();await page.waitForFunction(()=>state.packingList.some(row=>row.name==='교통패스'));await close();

    await open('timezone');
    assert.equal(await dialog.locator('.ct-zone-clock').innerText(),'13:05');
    assert.equal(await dialog.locator('.ct-zone-offset .ct-badge').innerText(),'UTC+09:00');
    await appYellow('.ct-note');
    await capture('timezone');
    await set('ctZone','Europe/London');await page.locator('#ctZoneSave').click();await dialog.waitFor({state:'hidden'});await page.waitForFunction(()=>state.travelCompanion.timeZone==='Europe/London');

    await open('calendar');
    assert.equal(await dialog.locator('#ctCalendarDateField').isVisible(),false);
    assert(await dialog.locator('.ct-calendar-day').count()>1);
    await capture('calendar');
    await dialog.locator('[name=ctCalendarRange][value=day]').check();await set('ctCalendarDate','2026-11-03');
    assert(await dialog.locator('#ctCalendarDateField').isVisible());
    assert.equal(await dialog.locator('.ct-calendar-day h3 time').getAttribute('datetime'),'2026-11-03');
    const pending=page.waitForEvent('download');await page.locator('[data-tool-action=calendar-save]').click();const file=await pending,ics=fs.readFileSync(await file.path(),'utf8');assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,4);assert.match(ics,/BEGIN:VCALENDAR/);
    assert.equal(await dialog.locator('.ct-file span').innerText(),file.suggestedFilename());await close();

    await open('sun');await set('ctSunDate','2026-11-03');
    await dialog.locator('.ct-arc-label').waitFor();
    assert.equal(await dialog.locator('.ct-arc-label').textContent(),'13:05');
    const sunZone=dialog.locator('.ct-sun-panel .ct-sun-zone span:last-child');
    assert.equal(await sunZone.textContent(),'Asia/Tokyo');
    await checkSunLengths();
    const suncheon=await dialog.locator('#ctSunCity option').filter({hasText:'순천'}).getAttribute('value');
    await set('ctSunCity',suncheon);
    await dialog.locator('.ct-sun-panel').getByText('Asia/Seoul',{exact:true}).waitFor();
    const chart=dialog.locator('.ct-sun-arc');
    assert.deepEqual(await chart.locator('.ct-arc-event-label').allTextContents(),['일출 06:53','일몰 17:36']);
    assert.deepEqual(await chart.locator('.ct-arc-tick').allTextContents(),['06:00','09:00','12:00','15:00','18:00']);
    const markerX=Number(await chart.locator('.ct-arc-marker').getAttribute('cx'));
    const noon=Number(await chart.getByText('12:00',{exact:true}).getAttribute('x'));
    const three=Number(await chart.getByText('15:00',{exact:true}).getAttribute('x'));
    assert(Math.abs(markerX-(noon+(three-noon)*65/180))<.01);
    assert(await sunZone.evaluate(node=>{
      const zone=node.getBoundingClientRect();
      const panel=node.closest('.ct-sun-panel');
      const {left,right,top}=panel.getBoundingClientRect();
      return zone.top>=top&&zone.bottom<=panel.querySelector('.ct-sun-arc').getBoundingClientRect().top
        &&zone.left>=(left+right)/2&&zone.right<=right&&getComputedStyle(node).color===getComputedStyle(panel).color;
    }));
    await checkSunChart();
    await capture('sun');
    await chart.screenshot({path:path.join(out,'sun-chart-390.png')});
    await set('ctSunDate','2026-11-04');
    await chart.locator('.ct-arc-label').waitFor({state:'detached'});
    await checkSunChart();
    await close();

    await open('time');await set('ctTimeFrom','Asia/Seoul');await set('ctTimeTo','America/New_York');await set('ctTimeDate','2026-11-03');await set('ctTimeClock','09:00');
    assert.match(await page.locator('#ctTimeResult').innerText(),/11\.2.*\(월\)/s);assert.match(await page.locator('#ctTimeResult').innerText(),/19:00/);
    assert.equal(await dialog.locator('[data-rollover]').innerText(),'전날');
    await appYellow('[data-rollover]');
    await capture('time');await close();

    await open('wifi');await page.locator('#ctWifiSsid').fill('한글 카페');await page.locator('#ctWifiPassword').fill('password1');await page.locator('[form=ctWifiForm]').click();await page.locator('#ctWifiQr svg').waitFor();
    assert.equal(await dialog.locator('#ctWifiQr strong').innerText(),'한글 카페');
    await capture('wifi');
    await dialog.locator('#ctWifiSsid').fill('다른 네트워크');
    assert.equal(await dialog.locator('#ctWifiQr svg').count(),0);
    await set('ctWifiSecurity','nopass');
    assert(await dialog.locator('#ctWifiPassword').isDisabled());
    await close();
    await open('wifi');assert.equal(await page.locator('#ctWifiPassword').inputValue(),'');assert.equal(await page.locator('#ctWifiQr svg').count(),0);await close();
    await open('units');await set('ctUnitCountry','US');await page.locator('#ctUnitValue').fill('68');assert.match(await page.locator('#ctUnitResult').innerText(),/20.*°C/s);await page.locator('[data-tool-action=unit-swap]').click();await page.locator('#ctUnitValue').fill('-40');assert.match(await page.locator('#ctUnitResult').innerText(),/-40.*°F/s);
    await dialog.getByRole('button',{name:'거리'}).click();
    await dialog.locator('#ctUnitValue').fill('10');
    assert.match(await dialog.locator('#ctUnitResult').innerText(),/16\.0934.*km/s);
    await appYellow('#ctUnitResult');
    await capture('units');await close();
    // Model/controller changes must also work on a viewer's expense-edit allocation.
    await page.evaluate(async()=>{await window.TripLogSyncRepository.update(state.id,record=>({...record,role:'viewer'}));window.TripLog.features.redesign.workspace.navigate('budget');startEdit(findEntry('food'));});
    await page.locator('#rdExpenseEditor').waitFor({state:'visible'});if(!await page.locator('#exAllocation').isVisible())await page.locator('#rdExpenseMemo>summary').click();
    await page.locator('#exAllocation [data-allocation-mode=amount]').click();const split=page.locator('#exAllocation [data-split-key]');await split.nth(0).fill('20000');await split.nth(1).fill('19000');
    assert(await page.locator('#rdExpenseSubmit').isEnabled());await page.locator('#rdExpenseSubmit').click();await page.locator('#rdExpenseEditor').waitFor({state:'hidden'});
    await page.waitForFunction(()=>state.settlement.itemSplits['current:food']?.shares.leader===20000);
    await page.evaluate(async()=>{await window.TripLogSyncRepository.update(state.id,record=>({...record,role:'owner'}));window.TripLog.features.redesign.workspace.navigate('overview');});
    for(const count of [3,4,5,6]){
      await page.evaluate(count=>{state.entries=['교통','식비','숙소','관광','쇼핑','기타'].slice(0,count).map((category,index)=>({id:'grid-'+index,category,amount:1000,date:state.startDate,description:category}));render();},count);
      const rows=await page.locator('.tc-category-list li').evaluateAll(nodes=>Object.values(nodes.reduce((groups,node)=>{const y=Math.round(node.getBoundingClientRect().top);groups[y]=(groups[y]||0)+1;return groups;},{})));
      assert.deepEqual(rows,count===3?[3]:count===4?[2,2]:count===5?[3,2]:[3,3]);
    }
    await page.locator('.toss-toast.show').waitFor({state:'hidden'});
    for(const width of [320,640,641,1440]){
      await page.setViewportSize({width,height:900});await page.evaluate(()=>window.TripLog.features.travelCompanion.workspace.open('tools'));
      assert(await page.locator('.ct-tools-grid').evaluate(node=>node.scrollWidth<=node.clientWidth+1));
      const top=await page.locator('.ct-tool-group').evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect().top));
      assert.equal(top[0]===top[1],width>640);
      await page.screenshot({path:path.join(out,`main-${width}.png`)});
      for(const tool of ['packing','timezone','calendar','sun','time','wifi','units']){
        await open(tool);await fits();
        if(tool==='sun'){
          await checkSunLengths();
          await checkSunChart();
          if(width===320||width===1440)await dialog.screenshot({path:path.join(out,`sun-${width}.png`)});
        }
        await close();
      }
    }
    assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({ok:true,origin,viewports:[320,390,640,641,1440],checks:['seven tools','TripLOG yellow palette','packing filter and save','timezone clock and save','grouped and filtered ICS','solar marker and day/night lengths','date/time rollover','Wi-Fi QR and clear on edit and close','unit direction','viewer split save','category count 3/4/5/6'],errors},null,2));
    console.log(`PASS tools browser + member allocation + category grids: ${out}`);await context.close();
  }finally{await browser.close();await stopServer(server);}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
