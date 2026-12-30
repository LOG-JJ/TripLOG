// Where a place opens in the traveler's map app.
function buildPlaceMapUrl(item = {}) {
  if (isDomesticMapTrip()) {
    const explicit = (item.source || item.coordinateSource) === 'coordinate-text';
    const coords = getBestRouteCoordinates(item, { requireSignature: item.source !== 'coordinate-text' });
    if ((explicit || !item.place || item.place === '지도 좌표') && getNaverRouteCoordinates(coords || {})) {
      return buildNaverDirectionsLink([{ place: explicit && item.place || '선택한 위치', ...coords }]).external;
    }
    return buildNaverSearchUrl(buildNaverMapsSearchQuery(item));
  }
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', buildGoogleMapPreviewQuery(item, item.location || item.place));
  const placeId = getRouteGooglePlaceId(item);
  if (placeId) url.searchParams.set('query_place_id', placeId);
  return url.toString();
}

const buildPlaceEmbedUrl = item => `https://www.google.com/maps?q=${encodeURIComponent(buildGoogleMapPreviewQuery(item))}&output=embed&hl=ko`;

function buildTripMapRouteUrls(items, options = {}) {
  if (!isDomesticMapTrip()) return { ...buildGoogleMapsRouteUrls(items, options), provider: 'google' };
  const stops = items.map(item => getDomesticRouteStop(item));
  return { ...buildNaverDirectionsLink(stops, options), provider: 'naver',
    attribution: stops.some(stop => stop.source === 'nominatim') };
}

function buildGoogleMapPreviewQuery(item = {}, fallback = '') {
  const coords = getBestRouteCoordinates(item, { requireSignature: !item.source });
  if (coords) return formatLatLngForQuery(coords);
  if (item.coordinateSignature && !hasMatchingCoordinateSignature(item)) return buildCleanRouteQuery(item);
  const mapQuery = String(item.mapQuery || fallback || '').trim();
  if (/^https?:\/\//i.test(mapQuery)) {
    try {
      const url = new URL(mapQuery);
      const search = url.searchParams.get('query') || url.searchParams.get('q');
      if (search) return buildGoogleMapsSearchQuery(appendTripDestinationContext(search));
    } catch (_) { /* Use the saved place/address below. */ }
    const place = extractGoogleMapsPlaceName(mapQuery) || item.place;
    return buildGoogleMapsSearchQuery(buildMapQuery({ ...item, place }));
  }
  return buildGoogleMapsSearchQuery(mapQuery || buildMapQuery(item));
}

function buildNaverMapsSearchUrl(query = "") {
  return buildNaverSearchUrl(buildNaverMapsSearchQuery(query));
}

function buildNaverMapsSearchQuery(query = "") {
  if (query && typeof query === "object") {
    const itemQuery = buildNaverMapsItemSearchQuery(query);
    return itemQuery || buildTripDestinationQuery() || '대한민국';
  }

  const cleanQuery = cleanNaverMapsSearchText(query);
  const extractedNaverPlace = extractNaverMapsPlaceName(cleanQuery);
  const extractedPlace = typeof extractGoogleMapsPlaceName === "function"
    ? extractGoogleMapsPlaceName(cleanQuery)
    : "";
  return extractedNaverPlace
    || extractedPlace
    || stripNaverMapsTripContext(cleanQuery)
    || buildTripDestinationQuery()
    || "대한민국";
}

function buildNaverMapsRouteSearchQuery(items = []) {
  const routeQueries = items
    .map(buildNaverMapsItemSearchQuery)
    .filter(Boolean);
  return routeQueries.join(" ");
}

function buildNaverMapsItemSearchQuery(item = {}) {
  const placeFromNaverUrl = extractNaverMapsPlaceName(item.mapQuery);
  const placeFromGoogleUrl = typeof extractGoogleMapsPlaceName === "function"
    ? extractGoogleMapsPlaceName(item.mapQuery)
    : "";
  const place = cleanNaverMapsSearchText(placeFromNaverUrl || placeFromGoogleUrl || item.place);
  const address = cleanNaverMapsSearchText(item.location);
  if (place) {
    if (address && address !== place && !/^https?:|^위도 /i.test(address)) {
      return address.includes(place) ? address : `${place} ${address}`;
    }
    const city = cleanNaverMapsSearchText(state.city);
    return city && !place.includes(city) ? `${place} ${city}` : place;
  }

  return address
    || cleanNaverMapsSearchText(item.mapQuery)
    || "";
}

function extractNaverMapsPlaceName(value = "") {
  const decoded = decodeCoordinateText(String(value || ""));
  const placeMatch = decoded.match(/map\.naver\.com\/p\/search\/([^?#]+)/i);
  if (!placeMatch?.[1]) return "";
  return cleanNaverMapsSearchText(decodeCoordinateText(placeMatch[1]));
}

function cleanNaverMapsSearchText(value = "") {
  return decodeCoordinateText(String(value || ""))
    .replace(/\+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripNaverMapsTripContext(value = "") {
  let cleanQuery = cleanNaverMapsSearchText(value);
  const context = typeof buildTripDestinationQuery === "function"
    ? cleanNaverMapsSearchText(buildTripDestinationQuery())
    : "";
  if (!cleanQuery || !context) return cleanQuery;

  cleanQuery = cleanQuery.replace(new RegExp(`\\s+${escapeRegExp(context)}$`, "i"), "").trim();
  context.split(" ").filter(Boolean).reverse().forEach((part) => {
    cleanQuery = cleanQuery.replace(new RegExp(`\\s+${escapeRegExp(part)}$`, "i"), "").trim();
  });

  return cleanQuery;
}

function escapeRegExp(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildGoogleMapsRouteUrls(items, { travelMode } = {}) {
  const queries = items.map(buildGoogleMapsRouteStopQuery).filter(Boolean);
  const origin = queries[0] || "대한민국";
  const destination = queries[queries.length - 1] || origin;
  const waypoints = queries.slice(1, -1);

  const external = new URL("https://www.google.com/maps/dir/");
  external.searchParams.set("api", "1");
  external.searchParams.set("origin", origin);
  external.searchParams.set("destination", destination);
  const ids = items.map(getRouteGooglePlaceId);
  if (ids[0]) external.searchParams.set('origin_place_id', ids[0]);
  if (ids.at(-1)) external.searchParams.set('destination_place_id', ids.at(-1));
  const mode = ['transit', 'walking', 'driving', 'bicycling'].includes(travelMode) ? travelMode : '';
  if (mode) external.searchParams.set('travelmode', mode);
  if (waypoints.length > 0) {
    external.searchParams.set("waypoints", waypoints.join("|"));
    if (ids.length === queries.length && ids.slice(1, -1).every(Boolean)) external.searchParams.set('waypoint_place_ids', ids.slice(1, -1).join('|'));
  }

  const embed = new URL("https://www.google.com/maps");
  embed.searchParams.set("f", "d");
  embed.searchParams.set("source", "s_d");
  embed.searchParams.set("saddr", origin);
  embed.searchParams.set("daddr", [...waypoints, destination].join(" to:"));
  embed.searchParams.set("hl", "ko");
  embed.searchParams.set("output", "embed");
  // Key-free directions embed, with an official Maps URL as the fallback.
  if (mode) embed.searchParams.set('dirflg', { walking: 'w', transit: 'r', driving: 'd', bicycling: 'b' }[mode]);

  return {
    embed: embed.toString(),
    external: external.toString(),
  };
}

function buildGoogleMapsRouteStopQuery(item) {
  if (isGoogleSearchOnlyItem(item)) return buildGoogleMapPreviewQuery(item);
  const coords = getBestRouteCoordinates(item, { requireSignature: true });
  return formatLatLngForQuery(coords) || buildCleanRouteQuery(item);
}

function buildGoogleMapsSearchQuery(query) {
  const coords = extractLatLngFromText(query);
  if (coords) return formatLatLngForQuery(coords);

  const cleanQuery = (query || "").replace(/\s+/g, " ").trim();
  if (!cleanQuery) return "대한민국";
  return cleanQuery;
}

function buildGoogleMapsSearchContext() {
  return buildTripDestinationQuery()
    || extractGeocodeContext(state.tripName)
    || extractGeocodeContext(state.itineraryItems.find((item) => item.location)?.location)
    || "";
}

function buildGoogleCandidateId(query) {
  return `google-query:${query}`;
}

function buildMapQuery(item) {
  const query = Array.from(new Set([item.place, item.location].filter(Boolean))).join(" ").trim();
  return appendTripDestinationContext(query) || "대한민국";
}

window.TripLog.register("features.itinerary.mapPreview", {
  buildPlaceMapUrl,
  buildPlaceEmbedUrl,
  buildTripMapRouteUrls,
  buildGoogleMapPreviewQuery,
  buildGoogleMapsRouteUrls,
  buildGoogleMapsRouteStopQuery,
  buildGoogleMapsSearchQuery,
  buildGoogleMapsSearchContext,
  buildGoogleCandidateId,
  buildNaverMapsSearchUrl,
  buildNaverMapsSearchQuery,
  buildNaverMapsRouteSearchQuery,
  buildMapQuery,
});
