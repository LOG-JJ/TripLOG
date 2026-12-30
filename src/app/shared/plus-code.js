(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('open-location-code') : root.TripLogOLC,
    node ? require('./destination-scenes') : root.TripLog.shared.destinationScenes,
    node ? require('../data/destination-coordinates') : root.TripLog.data.destinationCoordinates);
  if (node) module.exports = api;
  root.TripLog?.register('shared.plusCode', api);
})(typeof window === 'undefined' ? globalThis : window, function (vendor, scenes, coordinates) {
  'use strict';
  const olc = vendor && new vendor.OpenLocationCode();

  // Only the destination of a directions URL can be a pin. Ignore camera
  // positions, origins, arbitrary metadata and URLs pasted into other sites.
  function target(text) {
    const link = text.match(/https?:\/\/[^\s<>"']+/i);
    if (!link) return text;
    try {
      // Google encodes the separator as %2B. Also accept a literal separator
      // in a manually copied code, while keeping other '+' signs as spaces.
      const raw = link[0].replace(/[.,;!)\]]+$/, '').replace(
        /((?:\/maps\/(?:search|place)\/|[?&](?:destination|daddr|q|query)=)[23456789CFGHJMPQRVWX]{4,8})\+(?=[23456789CFGHJMPQRVWX]{2,7}(?:[+/?&#]|%20|$))/gi,
        '$1%2B');
      const url = new URL(raw);
      if (!/^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/i.test(url.hostname)
        || (!url.hostname.startsWith('maps.') && !/^\/maps(?:\/|$)/i.test(url.pathname))) return '';
      const destination = url.searchParams.get('destination') || url.searchParams.get('daddr');
      if (destination || /^\/maps\/dir(?:\/|$)/i.test(url.pathname)) return destination || '';
      const path = url.pathname.match(/^\/maps\/(?:search|place)\/([^/]+)/i)?.[1];
      if (path && !path.startsWith('@')) return decodeURIComponent(path.replace(/\+/g, ' '));
      return url.searchParams.get('query') || url.searchParams.get('q') || '';
    } catch (_) { return ''; }
  }

  function decode(code, near) {
    if (!olc) return null;
    const short = code.indexOf('+') < 8;
    // A city centre cannot disambiguate the very short forms (XX+YY).
    if (short && (code.indexOf('+') < 4 || !Number.isFinite(near?.lat) || !Number.isFinite(near?.lon)
      || Math.abs(near.lat) > 90 || Math.abs(near.lon) > 180)) return null;
    try {
      const full = short ? olc.recoverNearest(code, near.lat, near.lon) : code;
      if (!olc.isFull(full) || !full.endsWith(code)) return null;
      const area = olc.decode(full);
      if (area.codeLength < 10) return null;
      const lat = Number(area.latitudeCenter.toFixed(12)), lon = Number(area.longitudeCenter.toFixed(12));
      // Do not resolve close to a repeating cell's halfway boundary or far
      // from the named city, even if the library can generate a valid code.
      if (short && Math.max(Math.abs(lat - near.lat), Math.abs(lon - near.lon)) > .3) return null;
      return { lat, lon };
    } catch (_) { return null; }
  }

  function read(value) {
    const text = String(value || '').trim();
    if (!/\+|%2b/i.test(text)) return null;
    const label = target(text).trim().normalize('NFKC');
    const match = /^([23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,7})(?:[\s,，]+([^\n]{1,120}))?$/i.exec(label);
    if (!match || match[1].indexOf('+') % 2) return null;
    const code = match[1].toUpperCase(), locality = match[2]?.trim() || '';
    const city = code.indexOf('+') < 8 && locality && scenes.cityForLocality(locality);
    return { code, locality, label, point: decode(code, city && coordinates.get(city)) };
  }
  return Object.freeze({ read, decode });
});
