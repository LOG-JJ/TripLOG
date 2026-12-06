(() => {
  'use strict';
  const { text, icon, money } = window.TripLog.ui.markup;
  function shortDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return '날짜 미지정';
    const parsed = new Date(`${date}T12:00:00`);
    return `${parsed.getMonth() + 1}. ${parsed.getDate()}. (${'일월화수목금토'[parsed.getDay()]})`;
  }
  function table({ body = '', bodyId = '', caption = '지출 기록', manageHeader = '', className = '', settlement = false } = {}) {
    return `<table class="ex-table ${text(className)}"><caption class="ex-sr-only">${text(caption)}</caption><thead><tr><th scope="col">날짜</th><th scope="col">내용</th><th scope="col">카테고리</th><th scope="col">결제 수단</th>${settlement ? '<th scope="col" class="ex-payer-heading">결제자</th>' : ''}<th scope="col" class="ex-amount-heading">금액</th><th scope="col">${manageHeader ? text(manageHeader) : '<span class="ex-sr-only">관리</span>'}</th></tr></thead><tbody${bodyId ? ` id="${text(bodyId)}"` : ''}>${body}</tbody></table>`;
  }
  function categoryFor(entry) {
    const catalog = window.TripLog.data.expenseCategories;
    return catalog.get(catalog.ledgerOrder.includes(entry.category) ? entry.category : '기타', 'ledger');
  }
  function row(entry, { actions = '', extra = '', amountExtra = '', attributes = '', action = 'expense-edit', settlement = false, payerName = '', readOnly = false } = {}) {
    const category = categoryFor(entry);
    const date = window.TripLog.shared.travelCosts.paymentDate(entry), payment = getPaymentMethodLabel(entry.paymentMethod);
    const dayIndex = getTripDays().findIndex(day => day.date === entry.date);
    let period = '';
    if (isPreTripExpenseDate(entry.date)) period = '사전구매';
    else if (dayIndex >= 0) period = `Day ${dayIndex + 1}`;
    else if (entry.date && entry.date !== date) period = shortDate(entry.date);
    const event = readOnly ? '' : `${settlement ? 'data-settle-action' : 'data-rd-action'}="${text(action)}" data-id="${text(entry.id)}"`;
    const dateGroup = `<span class="ex-date-group">${period ? `<span class="ex-day-badge" title="여행 일정 ${text(period)}">${text(period)}</span>` : ''}<time datetime="${text(date)}" title="결제일">${text(shortDate(date))}</time></span>`;
    const paymentIcon = icon(entry.paymentMethod === 'cash' ? 'money' : 'credit-card');
    const payer = text(payerName);
    const mobilePayer = settlement ? `<span class="ex-mobile-payer" title="결제자 ${payer}"><span class="ex-sr-only">결제자 </span>${payer}</span>` : '';
    const mobileMeta = `<span class="ex-row-mobile-meta"><span class="ex-meta-chip">${paymentIcon}${text(payment || '미지정')}</span>${mobilePayer}</span>`;
    const payerCell = settlement ? `<td class="ex-row-payer"><span title="${payer}">${payer}</span></td>` : '';
    const note = entry.note ? `<small class="ex-note" title="${text(entry.note)}">${icon('note-blank')}<span>${text(entry.note)}</span></small>` : '';
    const foreign = entry.currency && entry.currency !== 'KRW' && Number(entry.foreignAmount) > 0 ? `${text(entry.currency)} ${Number(entry.foreignAmount).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}` : '';
    const title = readOnly ? `<span class="ex-entry-title">${text(entry.description)}</span>` : `<button type="button" class="ex-entry-title" ${event} aria-label="${text(entry.description)} ${settlement ? '분담 수정' : '수정'}">${text(entry.description)}</button>`;
    return `<tr ${event} ${attributes}><td class="ex-row-date">${dateGroup}${mobileMeta}</td><td class="ex-row-copy">${title}${note}${extra}</td><td class="ex-row-category"><span style="--ex-category:${category.color}" title="${text(category.name)}">${icon(category.icon)}<span>${text(category.name)}</span></span></td><td class="ex-row-payment">${payment ? `${paymentIcon}<span>${text(payment)}</span>` : '<span>미지정</span>'}</td>${payerCell}<td class="ex-row-amount"><strong>${money(entry.amount)}</strong>${foreign ? `<small>${foreign}</small>` : ''}${amountExtra}</td><td class="ex-row-edit"><span class="ex-row-actions">${actions}</span></td></tr>`;
  }
  window.TripLog.register('ui.expenseLedger', { table, row, categoryFor });
})();
