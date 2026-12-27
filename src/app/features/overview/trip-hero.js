(() => {
  'use strict';
  const text = value => escapeHtml(String(value ?? ''));
  const scenes = () => window.TripLog.shared.destinationScenes;
  // `when` is prepared by the overview: a headline (DAY 2, D-5) with an optional
  // date, the travel period and nights, and today's sunset when it is known.
  // `live` marks a trip under way, whose city also shows its weather now.
  function render({ trip, when, memberCount, layout }) {
    const K = window.TripLog.ui.kit, scene = scenes().resolve(trip), wide = layout.wide, title = String(trip.tripName || '').trim() || '새로운 여행';
    const weather = when.live ? window.TripLog.services.weather.chip(trip, wide ? 25 : 22) : '';
    const members = Math.max(0, Math.floor(Number(memberCount) || 0));
    return `<section class="th-trip-hero" aria-label="여행 정보" style="--th-tone:${K.C[K.tone(trip)]}" data-destination-id="${text(scene.destinationId)}" data-destination-match="${text(scene.match)}" data-scene="${text(scene.artworkId)}">
      <div class="th-hero-scene" aria-hidden="true"><picture>${scene.mobileSrc ? `<source media="(max-width: 767px)" srcset="${text(scene.mobileSrc)}" data-trip-scene-mobile>` : ''}<img src="${text(scene.src)}" data-trip-scene data-scene-fallback="${text(scene.fallbackSrc)}" data-scene-universal="${text(scene.universalSrc)}" width="800" height="480" alt="" decoding="async"></picture></div>
      <div class="th-hero-copy">
        <h1 class="th-countdown${when.plain ? ' is-plain' : ''}" aria-label="${text(when.label)}">${text(when.headline)}${when.date ? `<span>${text(when.date)}</span>` : ''}</h1>
        <p class="th-full-name">${text(title)}</p>
        <div class="th-trip-facts" role="img" aria-label="${text(when.periodLabel)}">${K.ic('cal', wide ? 28 : 22, 'yellow')}<span class="th-trip-dates">${text(when.period)}</span>${when.nights ? `<span class="th-trip-duration">${K.ic('moon', wide ? 27 : 21, 'yellow')}${when.nights}</span>` : ''}</div>
        <button type="button" class="tk-btn rd-team th-trip-members" data-rd-action="invite" aria-label="여행 멤버 ${members}명 보기">${K.faces(members, wide ? 38 : 32)}<span>${members}명</span></button>
        ${weather || when.sunset ? `<p class="th-sunset">${weather}${when.sunset ? `<span>${K.ic('sunset', wide ? 25 : 22, 'orange')}${wide ? '일몰 ' : '<span class="tk-sr">일몰 </span>'}${text(when.sunset)}</span>` : ''}</p>` : ''}
      </div>
    </section>`;
  }
  // Missing artwork must never leave a broken-image icon over the trip controls.
  function fallbackScene(image) {
    if (!(image instanceof HTMLImageElement) || !image.hasAttribute('data-trip-scene')) return;
    const mobile = image.parentElement?.querySelector('source[data-trip-scene-mobile]');
    if (mobile) {
      const selected = window.matchMedia(mobile.media).matches;
      mobile.remove();
      if (selected) {
        // Let an unavailable optional mobile crop try the desktop painting
        // before the existing bundled-theme/universal fallback chain.
        image.src = image.getAttribute('src');
        return;
      }
    }
    const current = image.getAttribute('src');
    const next = [image.dataset.sceneFallback, image.dataset.sceneUniversal]
      .find(source => source && source !== current && source !== image.dataset.sceneFailed);
    image.dataset.sceneFailed = current;
    if (next) image.src = next;
    else image.hidden = true;
  }
  // One delegated listener also covers new markup after trip changes or sync.
  document.addEventListener('error', event => fallbackScene(event.target), true);
  // A failed <picture> candidate can become complete without another error
  // event after a media change. Decode the explicitly requested candidate:
  // decoding the displayed element can still resolve its previous picture.
  const mobileViewport = window.matchMedia('(max-width: 767px)');
  mobileViewport.addEventListener('change', ({ matches }) => {
    const image = document.querySelector('.th-hero-scene img[data-trip-scene]');
    if (!image || image.hidden) return;
    const source = image.getAttribute('src');
    const mobileSource = () => image.parentElement?.querySelector('source[data-trip-scene-mobile]')?.getAttribute('srcset') || '';
    const mobile = mobileSource();
    if (!mobile) return;
    const candidate = new Image();
    candidate.src = matches ? mobile : source;
    candidate.decode().catch(() => {
      if (image.isConnected && mobileViewport.matches === matches && image.getAttribute('src') === source && mobileSource() === mobile) fallbackScene(image);
    });
  });
  // On a first visit the visible image can finish before the worker activates.
  // Warm only that same public city asset once control becomes available, so
  // the illustration the user just saw remains available on an offline reload.
  navigator.serviceWorker?.addEventListener('controllerchange', () => {
    const image = document.querySelector('.th-hero-scene img[data-trip-scene]');
    const source = image?.currentSrc || image?.getAttribute('src') || '';
    if (!source) return;
    const url = new URL(source, document.baseURI);
    if (url.origin !== location.origin || !/^\/src\/assets\/trip-scenes\/cities\/v\d+\/[a-z0-9-]+\.webp$/.test(url.pathname)) return;
    fetch(url.pathname).catch(() => {});
  });
  window.TripLog.register('features.overview.tripHero', { render });
})();
