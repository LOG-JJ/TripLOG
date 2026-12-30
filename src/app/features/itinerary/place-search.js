const placeSearchResultCache = new Map();
const PLACE_LOOKUP_BUDGET_MS = 24000;

// Looks a place up within the time a person waits. An empty list still lets
// the words themselves be searched on the map.
async function lookUpPlaces(query, controller, { allowGoogle = false } = {}) {
  const key = [allowGoogle, state.id, state.countryCode, buildGoogleMapsSearchContext(), query].join('|');
  if (placeSearchResultCache.has(key)) return placeSearchResultCache.get(key);
  let timer;
  try {
    const results = await Promise.race([
      fetchPlaceSearchResults(query, controller, { allowGoogle }),
      new Promise(resolve => { timer = setTimeout(() => { resolve([]); controller.abort(); }, PLACE_LOOKUP_BUDGET_MS); }),
    ]);
    if (results.length) {
      placeSearchResultCache.set(key, results);
      if (placeSearchResultCache.size > 40) placeSearchResultCache.delete(placeSearchResultCache.keys().next().value);
    }
    return results;
  } catch (_) {
    return [];
  } finally { clearTimeout(timer); }
}

async function fetchPlaceSearchResults(query, controller, { allowGoogle = false } = {}) {
  const direct = createCoordinateTextPlaceCandidate(query);
  if (direct) return [direct];

  // A link shared from a map app says exactly where it is, or at least a name.
  const finder = window.TripLog.services.maps.placeFinder; let linkAddress = "";
  if (/https?:\/\//i.test(query)) {
    const link = await finder.openLink(query, controller.signal);
    if (!link || controller.signal.aborted) return [];
    if (link.plus) return Number.isFinite(link.lat) ? [coordinateCandidate(link, link.plus.label)] : [];
    if (Number.isFinite(link.lat)) return [{ id: `coordinate-text:${link.lat},${link.lon}`, place: link.name || "지도 좌표", location: link.address || link.name || `위도 ${link.lat}, 경도 ${link.lon}`,
      mapQuery: link.url, placeId: getRouteGooglePlaceId({ mapQuery: link.url }), lat: link.lat, lon: link.lon, type: "직접 좌표", source: "coordinate-text", precision: "exact" }];
    if (!link.name) return [];
    query = link.name; linkAddress = link.address;
  } else {
    const plus = window.TripLog.shared.plusCode.read(query);
    if (plus) {
      const point = await finder.resolveCode(plus, controller.signal);
      return point ? [coordinateCandidate(point, plus.label)] : [];
    }
  }

  const googleResults = allowGoogle && hasGoogleGeocodingApiKey() ? await fetchGooglePlacesPlaceSearchResults(query, controller) : [];
  if (controller.signal.aborted) return [];
  if (googleResults.some(hasPlaceSearchCoordinates)) return googleResults;

  // Both kinds of map search at once: one knows the Korean name, the other the
  // sign on the door. Whichever fits first is enough.
  const sign = finder.list(query, controller.signal).then(rows => rows.map(row => ({ id: `osm:${row.lat},${row.lon}`, place: query, location: [row.title, row.address].filter(Boolean).join(", "),
    lat: row.lat, lon: row.lon, rough: row.rough || !row.exact, type: "지도 검색", source: "nominatim-search" }))).catch(() => []);
  const named = (async () => {
    for (const searchQuery of [...new Set([query, ...(linkAddress ? [linkAddress] : buildPlaceSearchQueries(query))])].slice(0, 2)) {
      if (controller.signal.aborted) return [];
      const results = (await fetchNominatimPlaceSearchResults(searchQuery, controller).catch(() => []))
        .filter(row => hasPlaceSearchCoordinates(row) && window.TripLog.services.maps.placeMatch.compatibleResult(query, row.type));
      if (results.length) return results;
    }
    return [];
  })();
  const quick = await Promise.race([named, sign.then(rows => rows.length ? rows : named)]);
  if (controller.signal.aborted) return [];
  const results = quick.length ? quick : await sign;
  if (results.length) return results;

  return controller.signal.aborted || window.TripLog.services.maps.placeMatch.facility(query) ? [] : fetchKnowledgePlaceSearchResults(query, controller);
}

// Pin registration is stricter than place search. A name, search preview,
// place ID or viewport alone cannot certify a coordinate.
async function resolveSharedPin(value, signal) {
  const text = window.TripLog.shared.placeText;
  const links = text.links(value);
  if (links.length !== 1 || links[0].kind !== 'map') return null;
  const url = new URL(links[0].url);
  const maps = /^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/i.test(url.hostname)
    && (url.hostname.startsWith('maps.') || /^\/maps(?:\/|$)/i.test(url.pathname));
  const finder = window.TripLog.services.maps.placeFinder;
  const short = url.hostname === 'maps.app.goo.gl' || (url.hostname === 'goo.gl' && url.pathname.startsWith('/maps/'));
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !(maps || short)) return null;
  const pin = await finder.openLink(url.href, signal);
  if (!pin || signal.aborted || !isValidLatLng(pin.lat, pin.lon)) return null;
  const candidate = coordinateCandidate(pin);
  // Keep the numeric destination independent of any tracking/query parameters.
  if (pin.name) candidate.location = pin.address || pin.name;
  return candidate;
}

function createCoordinateTextPlaceCandidate(query) {
  const coords = extractLatLngFromText(query);
  if (!coords) return null;
  return coordinateCandidate(coords, coords.label, query);
}

function coordinateCandidate(coords, label, query = "") {
  return {
    id: `coordinate-text:${coords.lat},${coords.lon}`,
    place: label || extractGoogleMapsPlaceName(query) || "지도 좌표",
    placeId: label ? "" : getRouteGooglePlaceId({ mapQuery: query }),
    location: label || `위도 ${coords.lat}, 경도 ${coords.lon}`,
    ...(label ? { plusCode: true } : {}),
    mapQuery: `${coords.lat},${coords.lon}`,
    lat: coords.lat,
    lon: coords.lon,
    type: "직접 좌표",
    source: "coordinate-text",
    precision: "exact",
  };
}

function extractGoogleMapsPlaceName(value) {
  const decoded = decodeCoordinateText(value);
  const placeMatch = decoded.match(/\/maps\/place\/([^/@?]+)/i);
  if (!placeMatch?.[1]) return "";
  return placeMatch[1]
    .replace(/\+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchGooglePlacesPlaceSearchResults(query, controller) {
  if (typeof fetchGooglePlacesTextSearchCandidates !== "function") return [];
  const candidates = await fetchGooglePlacesTextSearchCandidates(query, {
    context: buildGoogleMapsSearchContext(),
    signal: controller.signal,
  });

  const country = getExpectedTripCountryCode(), city = normalizePlaceAlias(state.city);
  const normalized = normalizePlaceAlias(query), terms = query.trim().split(/\s+/).map(normalizePlaceAlias).filter(t => t.length > 1);
  const score = row => {
    const name = normalizePlaceAlias(row.name), address = normalizePlaceAlias(row.location);
    return (name === normalized ? 40 : 0) + (city && address.includes(city) ? 10 : 0)
      + terms.filter(term => name.includes(term) || address.includes(term)).length * 18;
  };
  return candidates.filter(row => !country || !row.countrycode || row.countrycode === country)
    .sort((a, b) => score(b) - score(a)).map((candidate) => ({
    id: `google-places:${candidate.placeId || candidate.location || `${candidate.lat},${candidate.lon}`}`,
    place: candidate.name || query,
    location: candidate.location || query,
    mapQuery: candidate.googleMapsUri || [candidate.name, candidate.location].filter(Boolean).join(" "),
    lat: candidate.lat,
    lon: candidate.lon,
    type: "Google 지도",
    source: "google-places",
    precision: candidate.precision,
    placeId: candidate.placeId,
  }));
}

async function fetchNominatimPlaceSearchResults(query, controller, near = null) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "6");
  url.searchParams.set("accept-language", "ko");
  url.searchParams.set("dedupe", "1");
  const expectedCountryCode = typeof getExpectedTripCountryCode === "function" ? getExpectedTripCountryCode() : "";
  if (expectedCountryCode) {
    url.searchParams.set("countrycodes", expectedCountryCode.toLowerCase());
  } else if (state.travelMode === "domestic") {
    url.searchParams.set("countrycodes", "kr");
  }
  url.searchParams.set("q", query);
  if (near) {
    const { lat, lon } = near;
    url.searchParams.set('viewbox', [lon - .4, lat + .4, lon + .4, lat - .4].join(','));
  }

  await waitForNominatimSlot();
  const response = await fetchWithTimeout(url.toString(), {
    signal: controller.signal,
    headers: { Accept: "application/json" },
  }, GEOCODE_TIMEOUT_MS);
  if (!response.ok) throw new Error(`place search ${response.status}`);

  const rawData = await response.json();
  return rawData.map(normalizePlaceSearchResult).filter(Boolean);
}

async function fetchKnowledgePlaceSearchResults(query, controller) {
  const candidates = await fetchWikipediaCoordinateCandidates(query, controller);
  const rankedCandidates = candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const results = [];

  for (const candidate of rankedCandidates) {
    const reverseLocation = await fetchReversePlaceLocation(candidate, controller);
    results.push({
      id: `knowledge:${candidate.pageId}`,
      place: candidate.title,
      location: reverseLocation || buildKnowledgePlaceLocation(candidate),
      lat: candidate.lat,
      lon: candidate.lon,
      type: candidate.description || "좌표 검색",
      source: "knowledge-search",
    });
  }

  return results;
}

async function fetchWikipediaCoordinateCandidates(query, controller) {
  const url = new URL("https://ko.wikipedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");
  url.searchParams.set("prop", "coordinates|description|pageprops");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", query);
  url.searchParams.set("gsrlimit", "6");
  url.searchParams.set("colimit", "12");
  url.searchParams.set("coprimary", "all");

  const response = await fetchWithTimeout(url.toString(), {
    signal: controller.signal,
    headers: { Accept: "application/json" },
  }, GEOCODE_TIMEOUT_MS);
  if (!response.ok) return [];

  const data = await response.json();
  return Object.values(data?.query?.pages || {})
    .map((page) => normalizeWikipediaCoordinateCandidate(page, query))
    .filter(Boolean);
}

function normalizeWikipediaCoordinateCandidate(page, query) {
  const coordinate = (page?.coordinates || []).find((entry) => entry.primary !== undefined)
    || page?.coordinates?.[0];
  const lat = parseFloat(coordinate?.lat);
  const lon = parseFloat(coordinate?.lon);
  if (!isValidLatLng(lat, lon)) return null;

  const title = String(page.title || "").trim();
  if (!title) return null;

  return {
    pageId: page.pageid,
    title,
    description: String(page.description || "").trim(),
    lat,
    lon,
    score: scoreKnowledgeCandidate(page, query),
  };
}

function scoreKnowledgeCandidate(page, query) {
  const queryKey = normalizePlaceAlias(query);
  const titleKey = normalizePlaceAlias(page.title);
  const descriptionKey = normalizePlaceAlias(page.description);
  let score = 0;

  if (titleKey === queryKey) score += 120;
  else if (titleKey.includes(queryKey) || queryKey.includes(titleKey)) score += 55;
  score += Math.max(0, 30 - Number(page.index || 0) * 3);

  if (queryKey.endsWith(normalizePlaceAlias("역"))) {
    if (titleKey.endsWith(normalizePlaceAlias("역"))) score += 25;
    if (descriptionKey.includes(normalizePlaceAlias("철도역"))) score += 20;
  }

  const destinationKey = normalizePlaceAlias(buildTripDestinationQuery());
  if (destinationKey && descriptionKey.includes(destinationKey)) score += 15;
  return score;
}

async function fetchReversePlaceLocation(candidate, controller) {
  await waitForNominatimSlot();
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("accept-language", "ko");
  url.searchParams.set("lat", String(candidate.lat));
  url.searchParams.set("lon", String(candidate.lon));

  const response = await fetchWithTimeout(url.toString(), {
    signal: controller.signal,
    headers: { Accept: "application/json" },
  }, GEOCODE_TIMEOUT_MS);
  if (!response.ok) return "";

  const data = await response.json();
  return formatReversePlaceAddress(data?.address, candidate.title) || data?.display_name || "";
}

function formatReversePlaceAddress(address = {}, title = "") {
  const parts = [
    title,
    address.railway,
    address.road,
    address.neighbourhood,
    address.quarter,
    address.suburb,
    address.city,
    address.state,
    address.postcode,
    address.country,
  ];

  const seen = new Set();
  return parts
    .map((part) => String(part || "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .filter((part) => {
      const key = normalizePlaceAlias(part);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(", ");
}

function buildKnowledgePlaceLocation(candidate) {
  return [candidate.title, candidate.description].filter(Boolean).join(", ");
}

function buildPlaceSearchQueries(query) {
  const normalized = (query || "").replace(/\s+/g, " ").trim();
  return normalized ? [normalized] : [];
}

function normalizePlaceSearchResult(result) {
  if (!result?.display_name) return null;
  const address = result.address || {};
  const place =
    result.name ||
    address.attraction ||
    address.tourism ||
    address.amenity ||
    address.building ||
    address.shop ||
    address.road ||
    result.display_name.split(",")[0];

  return {
    id: String(result.place_id || result.osm_id || result.display_name),
    place: place.trim(),
    location: result.display_name,
    lat: parseFloat(result.lat),
    lon: parseFloat(result.lon),
    type: result.type || result.class || "장소",
    source: "nominatim-search",
  };
}

function createGoogleMapSearchCandidate(query, googleMapQuery) {
  if (window.TripLog.shared?.plusCode?.read(query) || window.TripLog.services?.maps?.placeFinder?.isShort(query)) return null;
  const cleanQuery = googleMapQuery || buildGoogleMapsSearchQuery(query);
  if (!cleanQuery) return null;
  return {
    id: buildGoogleCandidateId(cleanQuery),
    place: query,
    location: cleanQuery,
    mapQuery: cleanQuery,
    source: "google-query-preview",
    type: "지도 검색",
  };
}

function hasPlaceSearchCoordinates(result) {
  return isValidLatLng(parseFloat(result?.lat), parseFloat(result?.lon));
}

window.TripLog.register("features.itinerary.placeSearch", {
  resolveSharedPin,
  coordinateCandidate,
  lookUpPlaces,
  fetchPlaceSearchResults,
  createCoordinateTextPlaceCandidate,
  createGoogleMapSearchCandidate,
  hasPlaceSearchCoordinates,
  extractGoogleMapsPlaceName,
});
