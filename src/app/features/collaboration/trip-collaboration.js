(function createTripCollaborationModule() {
  const ACCOUNT_STORAGE_KEY = "domesticTravelExpensePlanner.account.v1";
  const SUPABASE_CONFIG_STORAGE_KEY = "domesticTravelExpensePlanner.supabaseConfig.v1";
  const AUTH_PENDING_EMAIL_KEY = "domesticTravelExpensePlanner.authPendingEmail.v1";
  const SUPABASE_SCRIPT_URL = "/vendor/supabase-js-2.107.0.min.js";
  const DEFAULT_SUPABASE_CONFIG = window.TripLog.data.serviceConfig;
  const INVITE_PARAM = "invite";
  const AUTH_PASSWORD_MIN_LENGTH = 8;
  const MEMBER_SYNC_INTERVAL_MS = 15000;

  let setupComplete = false;
  let supabaseClient = null;
  let supabaseClientSignature = "";
  let supabaseScriptPromise = null;
  let authSubscription = null;
  let authRevision = 0;
  let clientGeneration = 0;
  let sessionSyncPromise = null;
  let sessionEffectsTimer = null;
  let sessionRetryTimer = null;
  let intentionalSignOut = false;
  let currentSession = null;
  let pendingInviteRecord = null;
  let supabaseStatusOverride = null;
  let authGateMode = "login";
  let authGateBusy = false;
  let authGateWasVisible = false;
  let passwordRecoveryRequested = false;
  let authStatusOverride = null;
  // The letter on its way: { kind: "signup" | "reset", email, sentAt }.
  let authMail = null;
  let inviteBusy = false;
  let memberSyncIntervalId = null;
  let memberSyncInFlight = false;
  let initialTripListSyncComplete = false;
  let initialSessionCheckComplete = false;

  const signIn = () => window.TripLog.features.collaboration.signIn;

  function readJsonStorage(key, fallback) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key));
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeJsonStorage(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getCollaboration() {
    state.collaboration = window.TripLog.persistence.stateStorage.normalizeCollaborationSettings(state.collaboration);
    return state.collaboration;
  }

  function getSupabaseConfig() {
    const saved = readJsonStorage(SUPABASE_CONFIG_STORAGE_KEY, {});
    const savedUrl = typeof saved.url === "string" ? saved.url.trim() : "";
    const savedKey = typeof saved.publishableKey === "string" ? saved.publishableKey.trim() : "";
    if (savedUrl && savedKey) {
      return {
        url: savedUrl,
        publishableKey: savedKey,
        source: "saved",
      };
    }

    return {
      ...DEFAULT_SUPABASE_CONFIG,
      source: "default",
    };
  }

  function hasSupabaseConfig(config = getSupabaseConfig()) {
    return /^https?:\/\//.test(config.url) && config.publishableKey.length > 20;
  }

  function isInvalidSupabaseSessionError(error) {
    const message = String(error?.message || "").toLowerCase();
    const code = String(error?.code || "").toLowerCase();
    return code === "invalid_refresh_token"
      || code === "refresh_token_not_found"
      || code === "session_not_found"
      || message.includes("invalid refresh token")
      || message.includes("refresh token not found")
      || message.includes("refresh_token_not_found")
      || message.includes("session not found");
  }

  function resetSupabaseClient() {
    clientGeneration++;
    authRevision++;
    authSubscription?.unsubscribe();
    authSubscription = null;
    // Retired clients must not keep refreshing or publishing auth events.
    supabaseClient?.auth.stopAutoRefresh?.().catch(() => {});
    supabaseClient = null;
    supabaseClientSignature = "";
    sessionSyncPromise = null;
    window.clearTimeout(sessionEffectsTimer);
    window.clearTimeout(sessionRetryTimer);
    sessionEffectsTimer = sessionRetryTimer = null;
    currentSession = null;
    initialTripListSyncComplete = false;
    stopSupabaseMembersSync();
    stopSupabaseTripStateSync();
  }

  function scheduleSessionRetry(generation = clientGeneration, wait = 30000) {
    if (generation !== clientGeneration || sessionRetryTimer || intentionalSignOut) return;
    sessionRetryTimer = window.setTimeout(() => {
      sessionRetryTimer = null;
      if (generation === clientGeneration && navigator.onLine !== false) syncSupabaseSession();
    }, wait);
  }

  function createSupabaseFetch(config, generation) {
    const tokenUrl = new URL(`${config.url.replace(/\/$/, "")}/auth/v1/token`);
    let retryAt = 0;
    const retryable = status => new window.supabase.AuthRetryableFetchError("로그인 연결을 잠시 후 다시 확인합니다.", status);
    return async (input, options) => {
      const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
      const isRefresh = url.origin === tokenUrl.origin && url.pathname === tokenUrl.pathname
        && url.searchParams.get("grant_type") === "refresh_token";
      if (!isRefresh) return window.fetch(input, options);
      // auth-js 2.107.0 deletes its stored session for HTTP 429 (and some 5xx).
      // Surface temporary refresh failures as the SDK's retryable fetch error;
      // leave real 400/401 revocations to the SDK. Never save a second token copy.
      if (Date.now() < retryAt) throw retryable(429);
      try {
        const response = await window.fetch(input, options);
        if (response.status === 429 || response.status >= 500) {
          const header = response.headers.get("Retry-After");
          const seconds = header && /^\d+(\.\d+)?$/.test(header) ? Number(header) * 1000 : Date.parse(header || "") - Date.now();
          const wait = Number.isFinite(seconds) ? Math.max(1000, seconds) : 30000;
          retryAt = Date.now() + wait;
          scheduleSessionRetry(generation, wait);
          throw retryable(response.status);
        }
        retryAt = 0;
        return response;
      } catch (error) {
        if (generation === clientGeneration) {
          supabaseStatusOverride = {
            message: "연결 재시도 중",
            tone: "warning",
          };
          window.setTimeout(() => { if (generation === clientGeneration) renderAuthGate(); }, 0);
        }
        scheduleSessionRetry(generation);
        throw error;
      }
    };
  }

  function saveSupabaseConfig(url, publishableKey) {
    const next = { url: url.trim(), publishableKey: publishableKey.trim() };
    writeJsonStorage(SUPABASE_CONFIG_STORAGE_KEY, next);
    resetSupabaseClient();
    supabaseStatusOverride = null;
    return next;
  }

  function clearSupabaseConfig() {
    localStorage.removeItem(SUPABASE_CONFIG_STORAGE_KEY);
    resetSupabaseClient();
    supabaseStatusOverride = null;
  }

  function loadSupabaseScript() {
    if (window.supabase?.createClient) return Promise.resolve();
    if (supabaseScriptPromise) return supabaseScriptPromise;

    supabaseScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timeoutId = window.setTimeout(() => reject(new Error("Supabase 클라이언트 로딩 시간이 초과되었습니다.")), 8000);
      script.src = SUPABASE_SCRIPT_URL;
      script.async = true;
      script.onload = () => {
        window.clearTimeout(timeoutId);
        resolve();
      };
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        reject(new Error("Supabase 클라이언트를 불러오지 못했습니다."));
      };
      document.head.appendChild(script);
    }).catch((error) => {
      supabaseScriptPromise = null;
      throw error;
    });

    return supabaseScriptPromise;
  }

  async function getSupabaseClient() {
    const config = getSupabaseConfig();
    if (!hasSupabaseConfig(config)) throw new Error("서버 연결 정보 없음");
    const signature = `${config.url}|${config.publishableKey}`;
    if (supabaseClient && supabaseClientSignature === signature) return supabaseClient;
    const generation = clientGeneration;
    await loadSupabaseScript();
    if (generation !== clientGeneration) return getSupabaseClient();
    // Startup, login and reconnect can all arrive while the SDK script loads.
    if (supabaseClient && supabaseClientSignature === signature) return supabaseClient;
    supabaseClient = window.supabase.createClient(config.url, config.publishableKey, {
      global: { fetch: createSupabaseFetch(config, generation) },
      auth: {
        autoRefreshToken: true,
        // Auth callback URLs are consumed explicitly below. Disabling the
        // second automatic consumer avoids races with expired/one-time links.
        detectSessionInUrl: false,
        flowType: "implicit",
        persistSession: true,
      },
    });
    supabaseClientSignature = signature;
    attachAuthListener(supabaseClient);
    return supabaseClient;
  }

  function getStoredAccount() {
    const account = readJsonStorage(ACCOUNT_STORAGE_KEY, null);
    if (!account || typeof account !== "object") return null;
    return {
      id: typeof account.id === "string" ? account.id : "",
      email: typeof account.email === "string" ? account.email : "",
      displayName: typeof account.displayName === "string" ? account.displayName : "",
      provider: typeof account.provider === "string" ? account.provider : "local",
    };
  }

  function getEmailDisplayFallback(email) {
    return String(email || "").split("@")[0] || "나";
  }

  function isCustomDisplayName(name, email) {
    const normalizedName = String(name || "").trim();
    if (!normalizedName) return false;
    return normalizedName.toLowerCase() !== getEmailDisplayFallback(email).toLowerCase();
  }

  function getSessionAccount() {
    const user = currentSession?.user;
    if (!user) return null;
    const metadata = user.user_metadata || {};
    const email = user.email || "";
    const storedAccount = getStoredAccount();
    const storedName = storedAccount?.email === email && isCustomDisplayName(storedAccount.displayName, email)
      ? storedAccount.displayName
      : "";
    const metadataName = metadata.full_name || metadata.display_name || metadata.name || "";
    return {
      id: user.id,
      email,
      displayName: storedName || metadataName || getEmailDisplayFallback(email),
      tone: String(metadata.traveler_color || ""),
      provider: "supabase",
    };
  }

  function getCurrentAccount() {
    return getSessionAccount() || getStoredAccount();
  }

  function saveStoredAccount(account) {
    const normalizedEmail = String(account?.email || "").trim();
    const normalizedName = String(account?.displayName || "").trim() || getEmailDisplayFallback(normalizedEmail);
    const previous = getStoredAccount();
    const savedAccount = {
      id: account?.id || previous?.id || `local_${Date.now()}`,
      email: normalizedEmail,
      displayName: normalizedName,
      provider: account?.provider || "local",
    };
    writeJsonStorage(ACCOUNT_STORAGE_KEY, savedAccount);
    return savedAccount;
  }

  function saveLocalAccount({ email, displayName }) {
    const normalizedEmail = String(email || "").trim();
    const normalizedName = String(displayName || "").trim() || getEmailDisplayFallback(normalizedEmail);
    const account = saveStoredAccount({
      email: normalizedEmail,
      displayName: normalizedName,
      provider: "local",
    });
    applyOwnerAccount(account);
    return account;
  }

  function clearLocalAccount() {
    localStorage.removeItem(ACCOUNT_STORAGE_KEY);
  }

  function getPendingAuthEmail() {
    return String(localStorage.getItem(AUTH_PENDING_EMAIL_KEY) || "").trim();
  }

  function setPendingAuthEmail(email) {
    const normalizedEmail = String(email || "").trim();
    if (normalizedEmail) localStorage.setItem(AUTH_PENDING_EMAIL_KEY, normalizedEmail);
  }

  function clearPendingAuthEmail() {
    localStorage.removeItem(AUTH_PENDING_EMAIL_KEY);
  }

  function applyOwnerAccount(account) {
    if (!account) return;
    const bound = window.TripLogSyncRepository?.cached(state.id);
    if (bound?.serverId && bound.role !== "owner") return;
    const collaboration = getCollaboration();
    const canClaimOwner = !collaboration.ownerId
      || collaboration.ownerId.startsWith("local_")
      || collaboration.ownerEmail === account.email;
    if (!canClaimOwner) return;
    collaboration.ownerId = account.id || collaboration.ownerId;
    collaboration.ownerName = account.displayName || collaboration.ownerName || "나";
    collaboration.ownerEmail = account.email || collaboration.ownerEmail || "";
    saveStateSilently();
  }

  async function syncSessionData(client, revision) {
    const isCurrent = () => client === supabaseClient && revision === authRevision;
    if (!isCurrent()) return;
    const account = getSessionAccount();
    if (!account) {
      initialTripListSyncComplete = false;
      stopSupabaseMembersSync();
      stopSupabaseTripStateSync();
    } else {
      const connected = await syncSupabaseTripList({ quiet: true });
      if (!isCurrent()) return;
      if (!connected) { scheduleSessionRetry(); renderTripCollaboration(); return; }
      // Claim/update the owner only after the repository has selected this
      // account, so another account's cached trip is never edited on sign-in.
      saveStoredAccount(account);
      applyOwnerAccount(account);
      await syncSupabaseTripMembers({ render: true, quiet: true });
      if (!isCurrent()) return;
      startSupabaseMembersSync();
      updateHeaderSyncButton();
      refreshInviteAfterAuth();
    }
    renderTripCollaboration();
  }

  function attachAuthListener(client) {
    const result = client.auth.onAuthStateChange((event, session) => {
      if (client !== supabaseClient) return;
      // INITIAL_SESSION may be null after a retryable network failure. It must
      // not undo a newer SIGNED_IN/TOKEN_REFRESHED event.
      if (event === "INITIAL_SESSION" && currentSession) return;
      if (session || event === "SIGNED_OUT") {
        currentSession = session || null;
        authRevision++;
        supabaseStatusOverride = null;
        window.clearTimeout(sessionRetryTimer);
        sessionRetryTimer = null;
      }
      if (event === "PASSWORD_RECOVERY") {
        passwordRecoveryRequested = true;
        authGateMode = "recovery";
        authStatusOverride = { message: "새 비밀번호를 입력하면 계정 복구가 완료됩니다.", tone: "neutral" };
      } else if (session && !passwordRecoveryRequested) {
        authStatusOverride = null;
      } else if (event === "SIGNED_OUT") {
        passwordRecoveryRequested = false;
        authGateMode = "login";
        authStatusOverride = intentionalSignOut ? null : {
          message: "로그인이 해제되었습니다. 다시 로그인해 주세요. 여행 기록과 작성 중인 내용은 보관되어 있습니다.",
          tone: "warning",
        };
      }
      // No Supabase API, repository activation or rendering under the SDK's
      // auth lock. Coalesce repeated events and discard retired-client work.
      window.clearTimeout(sessionEffectsTimer);
      const revision = authRevision;
      sessionEffectsTimer = window.setTimeout(() => {
        sessionEffectsTimer = null;
        syncSessionData(client, revision).catch(() => scheduleSessionRetry());
      }, 0);
    });
    authSubscription = result.data.subscription;
  }

  function syncSupabaseSession() {
    if (sessionSyncPromise) return sessionSyncPromise;
    const generation = clientGeneration;
    const work = checkSupabaseSession(generation).finally(() => {
      if (sessionSyncPromise === work) sessionSyncPromise = null;
    });
    sessionSyncPromise = work;
    return work;
  }

  async function checkSupabaseSession(generation) {
    if (!hasSupabaseConfig()) { initialSessionCheckComplete = true; return; }
    let client = null;
    let revision = authRevision;
    const isCurrent = () => generation === clientGeneration && client === supabaseClient && revision === authRevision;
    try {
      client = await getSupabaseClient();
      if (generation !== clientGeneration) return;
      await consumeAuthCallback(client);
      revision = authRevision;
      const { data, error } = await client.auth.getSession();
      if (!isCurrent()) return;
      if (error) throw error;
      currentSession = data.session || null;
      revision = ++authRevision;
      if (currentSession) {
        supabaseStatusOverride = null;
        if (!passwordRecoveryRequested) authStatusOverride = null;
        window.clearTimeout(sessionRetryTimer);
        sessionRetryTimer = null;
      }
      await syncSessionData(client, revision);
    } catch (error) {
      if (!isCurrent()) return;
      if (isInvalidSupabaseSessionError(error)) {
        // The SDK owns session removal. Signing out again here can erase a
        // fresh login/rotated token from another tab while this request ends.
        currentSession = null;
        authRevision++;
        authStatusOverride = {
          message: "인증 만료, 다시 로그인. 여행 기록은 보관됨",
          tone: "warning",
        };
        await syncSessionData(client, authRevision);
      } else {
        // Network errors, rate limits and lock timeouts do not revoke a user.
        // Keep the current session, repository scope and unsent changes intact.
        supabaseStatusOverride = {
          message: "로그인 연결을 다시 확인하고 있어요. 연결이 복구되면 자동으로 이어집니다.",
          tone: "warning",
        };
        if (!currentSession) authStatusOverride = supabaseStatusOverride;
        scheduleSessionRetry(generation);
      }
    } finally {
      if (generation === clientGeneration) {
        initialSessionCheckComplete = true;
        renderTripCollaboration();
      }
    }
  }

  function getMemberKey(member) {
    const id = String(member.id || "").trim().toLowerCase();
    const email = String(member.email || "").trim().toLowerCase();
    return id ? `id:${id}` : email ? `email:${email}` : `name:${String(member.name || '').trim()}`;
  }

  function addUniqueMember(members, member, { matchEmail = false } = {}) {
    const key = getMemberKey(member);
    const email = String(member.email || '').trim().toLowerCase();
    if (members.some(existing => getMemberKey(existing) === key
      || (email && (matchEmail || !member.id || !existing.id) && String(existing.email || '').trim().toLowerCase() === email))) return;
    members.push(member);
  }

  function getTripMembers(source = state) {
    const collaboration = source === state ? getCollaboration() : window.TripLog.persistence.stateStorage.normalizeCollaborationSettings(source.collaboration);
    const hasOwnerIdentity = Boolean(collaboration.ownerId || collaboration.ownerEmail);
    const owner = {
      id: collaboration.ownerId || "owner",
      name: collaboration.ownerName || "나",
      email: hasOwnerIdentity ? collaboration.ownerEmail : "",
      role: "owner",
      status: "accepted",
    };
    const members = [owner];

    (collaboration.members || [])
      .filter((member) => member.status !== "pending")
      .forEach((member) => addUniqueMember(members, member));

    (source.companions || []).forEach((companion, index) => {
      addUniqueMember(members, {
        id: companion.userId || companion.accountId || companion.id || `companion_${index}_${companion.name}`,
        name: companion.name,
        email: companion.email || "",
        role: "member",
        status: "accepted",
      }, { matchEmail: true });
    });

    return members;
  }

  function normalizeSupabaseMember(row) {
    return {
      id: row.user_id,
      name: row.display_name || getEmailDisplayFallback(row.email),
      email: row.email || "",
      role: row.role || "member",
      status: row.status || "accepted",
      joinedAt: row.joined_at || "",
      source: "supabase",
    };
  }

  function mergeSupabaseMembers(rows) {
    const collaboration = getCollaboration();
    const previousSnapshot = JSON.stringify({
      ownerId: collaboration.ownerId,
      ownerName: collaboration.ownerName,
      ownerEmail: collaboration.ownerEmail,
      members: collaboration.members || [],
    });

    const acceptedRows = (rows || []).filter((row) => row.status === "accepted");
    const ownerRow = acceptedRows.find((row) => row.role === "owner");
    if (ownerRow) {
      collaboration.ownerId = ownerRow.user_id || collaboration.ownerId;
      collaboration.ownerName = ownerRow.display_name || collaboration.ownerName || "나";
      collaboration.ownerEmail = ownerRow.email || collaboration.ownerEmail || "";
    }

    // A successful server response is the complete membership roster. Keeping
    // older email-bearing snapshots beside email-free responses creates ghosts.
    const remoteMembers = [];
    acceptedRows.filter(row => row.role !== 'owner' && row.user_id !== collaboration.ownerId)
      .forEach(row => addUniqueMember(remoteMembers, normalizeSupabaseMember(row)));
    collaboration.members = remoteMembers;

    const nextSnapshot = JSON.stringify({
      ownerId: collaboration.ownerId,
      ownerName: collaboration.ownerName,
      ownerEmail: collaboration.ownerEmail,
      members: collaboration.members || [],
    });
    return previousSnapshot !== nextSnapshot;
  }

  async function syncSupabaseTripMembers({ render: shouldRender = false, quiet = true } = {}) {
    if (!isSignedIn() || memberSyncInFlight) return false;
    const localId = state.id;
    const accountId = currentSession.user.id, client = supabaseClient;
    if (!window.TripLogSyncRepository.cached(localId)?.serverId) return false;
    memberSyncInFlight = true;
    try {
      const result = await window.TripLog.sync.controller.request("members", localId);
      if (state.id !== localId || currentSession?.user?.id !== accountId || client !== supabaseClient) return false;
      const changed = mergeSupabaseMembers(result.members || []);
      if (changed) { await saveStateSilently(); if (shouldRender) renderTripCollaboration(); }
      return changed;
    } catch (error) { if (!quiet) throw error; return false; }
    finally { memberSyncInFlight = false; }
  }

  function startSupabaseMembersSync() {
    if (memberSyncIntervalId || !isSignedIn()) return;
    memberSyncIntervalId = window.setInterval(() => {
      syncSupabaseTripMembers({ render: true, quiet: true });
    }, MEMBER_SYNC_INTERVAL_MS);
  }

  function stopSupabaseMembersSync() {
    if (!memberSyncIntervalId) return;
    window.clearInterval(memberSyncIntervalId);
    memberSyncIntervalId = null;
  }

  function getRemoteSafeSnapshot(remoteSnapshot = {}) {
    const snapshot = remoteSnapshot && typeof remoteSnapshot === "object" ? { ...remoteSnapshot } : {};
    const privacy = snapshot.collaboration?.privacy || getCollaboration().privacy || {};
    const localTrip = snapshot.id === state.id ? state : window.TripLog.persistence.stateStorage.getTrips().find(trip => trip.id === snapshot.id);
    if (privacy.shareExpenses === false) snapshot.entries = localTrip?.entries || [];
    if (privacy.shareItinerary === false) snapshot.itineraryItems = localTrip?.itineraryItems || [];
    if (privacy.shareItinerary === false || !Object.prototype.hasOwnProperty.call(snapshot, "travelCompanion")) {
      snapshot.travelCompanion = normalizeTravelCompanion(localTrip?.travelCompanion, snapshot.itineraryItems || []);
    }
    return snapshot;
  }

  async function syncSupabaseTripList({ quiet = true } = {}) {
    if (!hasSupabaseConfig() || !isSignedIn()) return false;
    const revision = authRevision;
    const account = getSessionAccount();
    try {
      const client = await getSupabaseClient();
      const isCurrent = () => revision === authRevision && client === supabaseClient;
      if (!isCurrent()) return false;
      await window.TripLog.sync.controller.connect(client, account, getSupabaseConfig().url, { isCurrent });
      if (!isCurrent()) return false;
      initialTripListSyncComplete = true;
      return true;
    } catch (error) {
      if (revision === authRevision) initialTripListSyncComplete = false;
      if (!quiet) throw error;
      return false;
    }
  }

  async function uploadSupabaseTripState() {
    return window.TripLog.sync.controller.engine.pump();
  }

  async function syncSupabaseTripState() {
    return window.TripLog.sync.controller.engine.pump();
  }

  function stopSupabaseTripStateSync() {
    window.TripLog.sync.controller.disconnect();
  }

  function updateHeaderSyncButton() {
    window.TripLog.sync.statusUi?.render();
  }

  function showSyncToast(message, tone = "success") {
    let toast = document.querySelector(".trip-sync-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "trip-sync-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.dataset.tone = tone;
    toast.classList.remove("show");
    void toast.offsetWidth;
    toast.classList.add("show");

    if (toast.timeoutId) window.clearTimeout(toast.timeoutId);
    toast.timeoutId = window.setTimeout(() => {
      toast.classList.remove("show");
    }, tone === "warning" ? 3200 : 2400);
  }

  function openSyncStatus() {
    window.TripLog.sync.statusUi?.open();
  }

  function handleTripStateSaved() {
    window.TripLog.sync.controller.engine.wake();
    updateHeaderSyncButton();
  }

  function setText(element, value) {
    if (element) element.textContent = value;
  }

  function setInputValue(input, value) {
    if (input && document.activeElement !== input) input.value = value || "";
  }

  function setStatus(element, message, tone = "neutral") {
    if (!element) return;
    element.textContent = message;
    element.dataset.tone = tone;
  }

  function setSettingsStatus(message, tone = "neutral") {
    setStatus(els.settingsSupabaseStatus, message, tone);
  }

  function getAuthCallbackParams() {
    const hashParams = new URLSearchParams(String(window.location.hash || "").replace(/^#/, ""));
    const queryParams = new URLSearchParams(window.location.search);
    const read = (name) => queryParams.get(name) || hashParams.get(name) || "";
    const params = {
      accessToken: read("access_token"),
      code: read("code"),
      error: read("error"),
      errorCode: read("error_code"),
      errorDescription: read("error_description"),
      refreshToken: read("refresh_token"),
      tokenHash: read("token_hash"),
      type: read("type"),
    };
    params.hasCallback = Boolean(
      params.accessToken
      || params.code
      || params.error
      || params.errorCode
      || params.errorDescription
      || params.tokenHash
    );
    return params;
  }

  function cleanAuthCallbackUrl(consumedParams) {
    // A second email link can arrive while the first check is in flight.
    if (consumedParams && JSON.stringify(getAuthCallbackParams()) !== JSON.stringify(consumedParams)) return;
    const url = new URL(window.location.href);
    [
      "access_token",
      "code",
      "error",
      "error_code",
      "error_description",
      "expires_at",
      "expires_in",
      "next",
      "refresh_token",
      "token_hash",
      "token_type",
      "type",
    ].forEach((key) => url.searchParams.delete(key));
    if (url.pathname.startsWith("/auth/")) url.pathname = "/Travel.html";
    if (!url.searchParams.has("page") && !url.searchParams.has(INVITE_PARAM)) {
      url.searchParams.set("page", "overview");
    }
    url.hash = "";
    window.history.replaceState({}, document.title, url.toString());
  }

  async function consumeAuthCallback(client) {
    const params = getAuthCallbackParams();
    if (!params.hasCallback) return false;
    const revision = authRevision;

    try {
      setAuthGateBusy(true);
      if (params.error || params.errorDescription || params.errorCode) {
        throw new Error(params.errorDescription || params.error || params.errorCode);
      }

      let session = null;
      if (params.accessToken && params.refreshToken) {
        const { data, error } = await client.auth.setSession({
          access_token: params.accessToken,
          refresh_token: params.refreshToken,
        });
        if (error) throw error;
        session = data.session || null;
      } else if (params.code) {
        const { data, error } = await client.auth.exchangeCodeForSession(params.code);
        if (error) throw error;
        session = data.session || null;
      } else if (params.tokenHash && params.type) {
        const { data, error } = await client.auth.verifyOtp({
          token_hash: params.tokenHash,
          type: params.type,
        });
        if (error) throw error;
        session = data.session || null;
      }

      if (client !== supabaseClient || (session && currentSession?.access_token !== session.access_token)) return false;
      if (session) currentSession = session;
      if (params.type === "recovery" || params.type === "password_recovery") {
        passwordRecoveryRequested = true;
        authGateMode = "recovery";
        authStatusOverride = {
          message: "",
          tone: "success",
        };
      } else if (session) {
        passwordRecoveryRequested = false;
        authGateMode = "login";
        authStatusOverride = null;
        clearPendingAuthEmail();
      } else {
        authGateMode = "login";
        authStatusOverride = {
          message: "이메일 확인 완료, 로그인하면 시작",
          tone: "success",
        };
      }
      return true;
    } catch (error) {
      // An old/used email link must not sign out an existing valid session.
      if (client !== supabaseClient || revision !== authRevision) return false;
      authGateMode = "login";
      authStatusOverride = {
        message: `${getFriendlyAuthError(error)}, 다시 로그인`,
        tone: "warning",
      };
      return false;
    } finally {
      if (client === supabaseClient) cleanAuthCallbackUrl(params);
      setAuthGateBusy(false);
    }
  }

  function isSignedIn() {
    return Boolean(currentSession?.user);
  }

  function getInviteTokenFromUrl() {
    const params = new URLSearchParams(window.location.search);
    return params.get(INVITE_PARAM) || params.get("tripInvite") || "";
  }

  function shouldRefreshInviteAfterAuth(token) {
    if (!token || !isSignedIn()) return false;
    if (!pendingInviteRecord) return true;
    if (pendingInviteRecord.token !== token) return true;
    return ["login_required", "missing", "error", "loading"].includes(pendingInviteRecord.source);
  }

  function refreshInviteAfterAuth() {
    const token = getInviteTokenFromUrl();
    if (shouldRefreshInviteAfterAuth(token)) openInviteAcceptModal(token);
  }


  const isWrongLogin = (error) => /invalid login credentials|invalid_credentials/i.test(`${error?.message || ""} ${error?.code || ""}`);

  function getFriendlyAuthError(error) {
    const message = String(error?.message || "인증 실패");
    const normalized = message.toLowerCase();
    if (normalized.includes("email rate limit exceeded") || normalized.includes("over_email_send_rate_limit")) return "메일 요청이 너무 잦음, 잠시 후 다시";
    if (normalized.includes("for security purposes")) return "잠시 후 다시 보내기";
    if (normalized.includes("email link is invalid or has expired") || normalized.includes("one-time token")) return "만료되었거나 이미 쓴 링크";
    if (isWrongLogin(error)) return "이메일 또는 비밀번호 불일치";
    if (isInvalidSupabaseSessionError(error)) return "인증 만료, 다시 로그인. 여행 기록은 보관됨";
    if (error?.status === 429 || normalized.includes("over_request_rate_limit")) return "요청이 너무 잦음, 잠시 후 다시";
    if (normalized.includes("email not confirmed")) return "가입 메일의 링크 먼저 열기";
    if (normalized.includes("signup is disabled") || normalized.includes("signups not allowed")) return "지금은 회원가입 불가";
    if (normalized.includes("user already registered")) return "이미 가입한 이메일, 로그인으로 시작";
    if (normalized.includes("password should be") || normalized.includes("weak_password")) return "더 길고 어려운 비밀번호 필요";
    if (normalized.includes("should be different")) return "전과 다른 비밀번호 필요";
    if (/failed to fetch|networkerror|load failed|network request/.test(normalized)) return "연결 실패, 네트워크 확인";
    return message;
  }

  function setAuthGateBusy(isBusy) {
    authGateBusy = Boolean(isBusy);
    [
      els.authGateSubmitButton,
      els.authModeLogin,
      els.authModeSignup,
      els.authGateForgotButton,
      els.authGateResetSupabaseButton,
    ].forEach((button) => {
      if (button) button.disabled = authGateBusy;
    });
  }

  function setAuthGateMode(mode, { keepStatus = false } = {}) {
    authGateMode = mode === "signup" || mode === "recovery" ? mode : "login";
    authMail = null;
    if (!keepStatus) authStatusOverride = null;
    if (authGateMode !== "recovery") passwordRecoveryRequested = false;
    renderAuthGate();
  }

  function fillAuthEmailFromAccount(account = getCurrentAccount()) {
    if (account) {
      if (!els.authGateNameInput?.value.trim()) setInputValue(els.authGateNameInput, account.displayName);
      if (!els.authGateEmailInput?.value.trim()) setInputValue(els.authGateEmailInput, account.email);
      return;
    }
    const pendingEmail = getPendingAuthEmail();
    if (pendingEmail && !els.authGateEmailInput?.value.trim()) setInputValue(els.authGateEmailInput, pendingEmail);
  }

  function renderAuthGate() {
    const shouldShowGate = passwordRecoveryRequested || !isSignedIn();
    const justSignedIn = authGateWasVisible && !shouldShowGate;
    const justLocked = !authGateWasVisible && shouldShowGate;
    authGateWasVisible = shouldShowGate;
    // Native modal dialogs make the rest of the document inert even when their
    // parent is hidden. Release them on real sign-out; persisted drafts remain
    // available in the original account after login.
    if (justLocked) document.querySelectorAll("dialog[open]").forEach(dialog => dialog.close());
    if (els.appShell) {
      els.appShell.hidden = shouldShowGate;
      els.appShell.setAttribute("aria-hidden", String(shouldShowGate));
    }
    if (els.authGate) {
      els.authGate.hidden = !shouldShowGate;
      els.authGate.setAttribute("aria-hidden", String(!shouldShowGate));
    }
    document.body?.classList.toggle("auth-required", shouldShowGate);
    document.documentElement.dataset.auth = shouldShowGate ? "locked" : "signed-in";
    if (!shouldShowGate) {
      // Run only when leaving the login/recovery screen, not on session refresh
      // or ordinary renders while the user is browsing another tab.
      // A restored session (including a background app update) must honor the
      // page already being viewed instead of routing every return to overview.
      if (justSignedIn && !getInviteTokenFromUrl() && !initialPageParams.has("itinerary") && !initialPageParams.has("page")) {
        const landingUrl = new URL(window.location.href);
        const landingPage = "start";
        landingUrl.searchParams.set("page", landingPage);
        window.history.replaceState({}, document.title, landingUrl.toString());
        setActivePage(landingPage);
      }
      return;
    }

    const isSignup = authGateMode === "signup";
    const isRecovery = authGateMode === "recovery";
    if (els.authModeLogin) {
      els.authModeLogin.classList.toggle("active", !isSignup);
      els.authModeLogin.setAttribute("aria-pressed", String(!isSignup));
    }
    if (els.authModeSignup) {
      els.authModeSignup.classList.toggle("active", isSignup);
      els.authModeSignup.setAttribute("aria-pressed", String(isSignup));
    }

    if (els.authGateNameField) els.authGateNameField.hidden = !isSignup;
    if (els.authGateEmailField) els.authGateEmailField.hidden = isRecovery;
    if (els.authGateEmailInput) els.authGateEmailInput.required = !isRecovery;
    if (els.authGateNameInput) els.authGateNameInput.required = isSignup;
    if (els.authGatePasswordInput) {
      els.authGatePasswordInput.required = true;
      els.authGatePasswordInput.autocomplete = isSignup || isRecovery ? "new-password" : "current-password";
    }
    if (els.authGatePasswordConfirmInput) {
      els.authGatePasswordConfirmInput.required = false;
      els.authGatePasswordConfirmInput.autocomplete = "new-password";
    }
    fillAuthEmailFromAccount();
    const offline = !hasSupabaseConfig();
    const status = authStatusOverride || supabaseStatusOverride || (offline ? { message: "서버 연결 정보 없음", tone: "warning" } : null);
    signIn().draw({
      mode: authGateMode,
      mail: authMail,
      status,
      busy: authGateBusy,
      invite: Boolean(getInviteTokenFromUrl()),
      account: currentSession?.user?.email || "",
      repair: offline || getSupabaseConfig().source !== "default",
      checking: !initialSessionCheckComplete && !status,
    });
    setAuthGateBusy(authGateBusy);
  }

  function getAuthFormValues() {
    return {
      displayName: String(els.authGateNameInput?.value || "").trim(),
      email: String(els.authGateEmailInput?.value || "").trim(),
      password: String(els.authGatePasswordInput?.value || ""),
      passwordConfirm: String(els.authGatePasswordConfirmInput?.value || ""),
    };
  }

  function validatePasswordFields(password, passwordConfirm, needsConfirm) {
    if (password.length < AUTH_PASSWORD_MIN_LENGTH) {
      throw new Error(`비밀번호 ${AUTH_PASSWORD_MIN_LENGTH}자 이상`);
    }
    if (needsConfirm && password !== passwordConfirm) {
      throw new Error("비밀번호 확인 불일치");
    }
  }

  function clearAuthPasswordInputs() {
    if (els.authGatePasswordInput) els.authGatePasswordInput.value = "";
    if (els.authGatePasswordConfirmInput) els.authGatePasswordConfirmInput.value = "";
  }

  async function handleAuthGateSubmit(event) {
    event?.preventDefault();
    if (authGateBusy) return;

    const { displayName, email, password, passwordConfirm } = getAuthFormValues();
    const isSignup = authGateMode === "signup";
    const isRecovery = authGateMode === "recovery";
    try {
      if (!hasSupabaseConfig()) throw new Error("서버 연결 정보 없음");
      if (!isRecovery && !email) throw new Error("이메일 입력 필요");
      if (isSignup && !displayName) throw new Error("이름 입력 필요");
      validatePasswordFields(password, passwordConfirm, isSignup || isRecovery);
      authStatusOverride = null;
      authGateBusy = true;
      renderAuthGate();

      const client = await getSupabaseClient();
      if (isRecovery) {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        passwordRecoveryRequested = false;
        authGateMode = "login";
        authStatusOverride = null;
        clearAuthPasswordInputs();
        showToast({ title: "비밀번호 변경", note: "새 비밀번호로 로그인됨", icon: "lock", tone: "mint" });
        window.history.replaceState({}, document.title, buildAuthRedirectUrl());
        await syncSupabaseSession();
        return;
      }

      if (isSignup) {
        setPendingAuthEmail(email);
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: buildAuthRedirectUrl(),
            data: {
              display_name: displayName,
              full_name: displayName,
              traveler_color: signIn().tone(),
            },
          },
        });
        if (error) throw error;
        if (data.session) {
          if (client !== supabaseClient || currentSession?.access_token !== data.session.access_token) return;
          clearPendingAuthEmail();
          authStatusOverride = null;
          await syncSessionData(client, authRevision);
          clearAuthPasswordInputs();
        } else {
          authMail = { kind: "signup", email, sentAt: Date.now() };
          clearAuthPasswordInputs();
          renderAuthGate();
        }
        return;
      }

      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (client !== supabaseClient || !data.session || currentSession?.access_token !== data.session.access_token) return;
      clearPendingAuthEmail();
      authStatusOverride = null;
      clearAuthPasswordInputs();
      await syncSessionData(client, authRevision);
    } catch (error) {
      authStatusOverride = {
        message: getFriendlyAuthError(error),
        tone: "warning",
        wrong: isWrongLogin(error),
      };
    } finally {
      setAuthGateBusy(false);
      renderAuthGate();
    }
  }

  // A letter is sent for any address, so the screen never tells whether an
  // account exists.
  async function sendAuthMail(kind, email) {
    if (authGateBusy) return;
    authStatusOverride = null;
    authGateBusy = true;
    renderAuthGate();
    try {
      if (!hasSupabaseConfig()) throw new Error("서버 연결 정보 없음");
      const client = await getSupabaseClient();
      const { error } = kind === "signup"
        ? await client.auth.resend({ type: "signup", email, options: { emailRedirectTo: buildAuthRedirectUrl() } })
        : await client.auth.resetPasswordForEmail(email, { redirectTo: buildAuthRedirectUrl() });
      if (error) throw error;
      authMail = { kind, email, sentAt: Date.now() };
    } catch (error) {
      authStatusOverride = { message: getFriendlyAuthError(error), tone: "warning" };
    } finally {
      setAuthGateBusy(false);
      renderAuthGate();
    }
  }

  function requestPasswordReset() {
    const email = String(els.authGateEmailInput?.value || "").trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      authStatusOverride = { message: "비밀번호를 찾을 이메일 입력", tone: "warning" };
      renderAuthGate();
      els.authGateEmailInput?.focus();
      return undefined;
    }
    return sendAuthMail("reset", email);
  }

  // Only the services switched on for this project are offered.
  async function listAuthProviders() {
    if (!hasSupabaseConfig()) return [];
    const { url, publishableKey } = getSupabaseConfig();
    const response = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, { headers: { apikey: publishableKey } });
    if (!response.ok) return [];
    const { external = {} } = await response.json();
    return ["google", "naver", "custom:naver", "kakao", "apple"].filter((name) => external[name] === true);
  }

  async function signInWithProvider(provider) {
    if (authGateBusy) return;
    try {
      const client = await getSupabaseClient();
      const { error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo: buildAuthRedirectUrl() } });
      if (error) throw error;
    } catch (error) {
      authStatusOverride = { message: getFriendlyAuthError(error), tone: "warning" };
      renderAuthGate();
    }
  }

  // Leaving the new password screen also leaves the session of the mail link.
  async function leaveAuthStep() {
    if (authMail) { setAuthGateMode(authMail.kind === "signup" ? "signup" : "login"); return; }
    await logoutTripAccount();
    setAuthGateMode("login");
  }

  function resetAuthSupabaseConfig() {
    clearSupabaseConfig();
    authStatusOverride = {
      message: "기본 연결로 복구됨",
      tone: "success",
    };
    syncSupabaseSession();
  }

  function renderAccountSettings() {
    const account = getCurrentAccount();
    const config = getSupabaseConfig();
    const providerLabel = account?.provider === "supabase" ? "Supabase 로그인" : "이 기기 프로필";
    const status = account
      ? `${providerLabel} · ${account.displayName || account.email || "사용자"}`
      : "로그인 전 · 초대 수락과 서버 저장은 로그인 후 사용할 수 있습니다.";

    setText(els.settingsAccountStatus, status);
    if (account) {
      setInputValue(els.settingsAccountNameInput, account.displayName);
      setInputValue(els.settingsAccountEmailInput, account.email);
    }

    setInputValue(els.settingsSupabaseUrlInput, config.url);
    if (els.settingsSupabaseKeyInput && document.activeElement !== els.settingsSupabaseKeyInput) {
      els.settingsSupabaseKeyInput.value = "";
      els.settingsSupabaseKeyInput.placeholder = config.publishableKey
        ? (config.source === "default" ? "기본 공개 키 사용 중" : "저장된 공개 키 사용 중")
        : "sb_publishable_... 또는 anon key";
    }

    const collaboration = getCollaboration();
    if (els.privacyShareItineraryInput) els.privacyShareItineraryInput.checked = collaboration.privacy.shareItinerary;
    if (els.privacyShareExpensesInput) els.privacyShareExpensesInput.checked = collaboration.privacy.shareExpenses;
    if (els.privacyShowEmailInput) els.privacyShowEmailInput.checked = collaboration.privacy.showMemberEmail;
    if (els.privacyAllowInviteInput) els.privacyAllowInviteInput.checked = collaboration.privacy.allowInviteRequests;

    if (supabaseStatusOverride) {
      setSettingsStatus(supabaseStatusOverride.message, supabaseStatusOverride.tone);
      return;
    }

    const sourceLabel = config.source === "default" ? "기본 Supabase 연결" : "저장된 Supabase 연결";
    const configStatus = hasSupabaseConfig(config)
      ? `${sourceLabel}됨 · ${currentSession ? "로그인 세션 활성" : "로그인 필요"}`
      : "Supabase 미연결 · 로컬 프로필로 화면 흐름만 확인합니다.";
    setSettingsStatus(configStatus, hasSupabaseConfig(config) ? "success" : "warning");
  }

  function renderAcceptInviteModal() {
    if (!pendingInviteRecord || !isSignedIn() || passwordRecoveryRequested) { signIn().invite(null); return; }
    const { source, message = "" } = pendingInviteRecord, account = getCurrentAccount();
    const expiresAt = pendingInviteRecord.expiresAt || pendingInviteRecord.expires_at || "";
    signIn().invite({
      state: source === "supabase" ? "open" : source === "missing" ? "expired" : source === "error" ? "error" : "loading",
      name: pendingInviteRecord.tripName || pendingInviteRecord.trip_name || "",
      until: expiresAt ? `${formatInviteDate(expiresAt)}까지` : "",
      role: pendingInviteRecord.invite_role === "viewer" ? "viewer" : "editor",
      me: account?.displayName || "나",
      email: account?.email || "",
      message,
      busy: inviteBusy,
    });
  }

  function renderTripCollaboration() {
    renderAuthGate();
    renderAccountSettings();
    renderAcceptInviteModal();
    window.TripLog.features.redesign?.workspace?.renderMembers?.();
  }

  function buildInviteUrl(token) {
    const cleanPath = window.location.pathname.endsWith(".html") ? window.location.pathname : "/Travel";
    const url = new URL(cleanPath, window.location.origin);
    url.searchParams.set(INVITE_PARAM, token);
    url.searchParams.set("trip", state.id || "");
    url.searchParams.set("page", "start");
    return url.toString();
  }

  function buildAuthRedirectUrl() {
    const url = new URL(window.location.href);
    [
      "access_token",
      "code",
      "error",
      "error_code",
      "error_description",
      "expires_at",
      "expires_in",
      "next",
      "refresh_token",
      "token_hash",
      "token_type",
      "type",
    ].forEach((key) => url.searchParams.delete(key));
    if (url.pathname.startsWith("/auth/")) url.pathname = "/Travel.html";
    if (!url.searchParams.has(INVITE_PARAM)) url.searchParams.set("page", "overview");
    url.hash = "";
    return url.toString();
  }

  function buildSharedTripSnapshot(sourceState = state) {
    const snapshot = JSON.parse(JSON.stringify(sourceState || state));
    const privacy = window.TripLog.persistence.stateStorage
      .normalizeCollaborationSettings(snapshot.collaboration)
      .privacy;
    if (!privacy.shareExpenses) snapshot.entries = [];
    if (!privacy.shareItinerary) snapshot.itineraryItems = [];
    snapshot.travelCompanion = normalizeTravelCompanion(privacy.shareItinerary ? snapshot.travelCompanion : null, snapshot.itineraryItems);
    snapshot.travelCompanion.lastAdjustment = null;
    if (!privacy.shareExpenses) for (const row of snapshot.travelCompanion.reservations) {
      for (const key of ['quotedAmount', 'quotedCurrency', 'linkedExpenseId']) delete row[key];
    }
    return snapshot;
  }

  async function syncTripInviteToSupabase() {
    return window.TripLog.sync.controller.engine.control(state.id, "invite", { role: "editor" });
  }

  async function createTripInvite({ forceNew = false } = {}) {
    const localId = state.id;
    const collaboration = getCollaboration();
    if (!isSignedIn()) { setStatus(els.tripInviteStatus, "로그인 후 초대를 만들 수 있습니다.", "warning"); return null; }
    if (!collaboration.privacy.allowInviteRequests) { setStatus(els.tripInviteStatus, "여행 초대가 꺼져 있습니다.", "warning"); return null; }
    try {
      const expired = collaboration.inviteExpiresAt && Date.parse(collaboration.inviteExpiresAt) <= Date.now();
      if (!forceNew && !expired && collaboration.inviteToken && collaboration.lastInviteUrl) {
        if (els.tripInviteLinkInput) els.tripInviteLinkInput.value = collaboration.lastInviteUrl;
        return { token: collaboration.inviteToken, source: "supabase" };
      }
      const result = await syncTripInviteToSupabase();
      if (state.id !== localId) return null;
      const current = getCollaboration();
      current.inviteToken = result.token;
      current.lastInviteUrl = buildInviteUrl(result.token);
      // The server keeps an invitation open for fourteen days.
      current.inviteExpiresAt = new Date(Date.now() + 14 * 86400000).toISOString();
      if (!await saveStateSilently()) return null;
      if (state.id !== localId) return null;
      if (els.tripInviteLinkInput) els.tripInviteLinkInput.value = current.lastInviteUrl;
      setStatus(els.tripInviteStatus, "초대 링크를 만들었습니다. 14일 동안 사용할 수 있습니다.", "success");
      return { token: result.token, source: "supabase" };
    } catch (error) { setStatus(els.tripInviteStatus, `초대 생성 실패: ${error.message}`, "warning"); return null; }
  }

  async function sendMagicLink(profile = {}) {
    const email = String(profile.email || els.settingsAccountEmailInput?.value || "").trim();
    const displayName = String(profile.displayName || els.settingsAccountNameInput?.value || "").trim();
    if (!email) {
      setText(els.settingsAccountStatus, "이메일을 입력해 주세요.");
      return;
    }
    saveLocalAccount({ email, displayName });

    if (!hasSupabaseConfig()) {
      setText(els.settingsAccountStatus, "프로필을 이 기기에 저장했습니다. Supabase 연결 후 이메일 링크를 보낼 수 있습니다.");
      renderTripCollaboration();
      return;
    }

    try {
      const client = await getSupabaseClient();
      const { error } = await client.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: buildAuthRedirectUrl(),
          data: { display_name: displayName || email.split("@")[0] },
        },
      });
      if (error) throw error;
      setText(els.settingsAccountStatus, "이메일 링크를 보냈습니다. 이메일에서 링크를 열어 주세요.");
    } catch (error) {
      setText(els.settingsAccountStatus, `이메일 링크 발송 실패: ${error.message}`);
    }
  }

  async function updateCurrentSupabaseMemberProfile(account) {
    if (!account?.id || !window.TripLogSyncRepository.cached(state.id)?.serverId) return;
    await window.TripLog.sync.controller.engine.control(state.id, "profile", { displayName: account.displayName });
  }

  async function saveProfileFromSettings({ tone = "" } = {}) {
    const email = els.settingsAccountEmailInput?.value.trim();
    const displayName = els.settingsAccountNameInput?.value.trim();
    if (!displayName && !email) {
      setText(els.settingsAccountStatus, "표시 이름 또는 이메일을 입력해 주세요.");
      return;
    }

    try {
      const sessionAccount = getSessionAccount();
      if (sessionAccount && hasSupabaseConfig()) {
        const nextName = displayName || sessionAccount.displayName || getEmailDisplayFallback(sessionAccount.email);
        const client = await getSupabaseClient();
        const { data, error } = await client.auth.updateUser({
          data: {
            display_name: nextName,
            full_name: nextName,
            name: nextName,
            ...(tone ? { traveler_color: tone } : {}),
          },
        });
        if (error) throw error;
        if (data?.user) currentSession = { ...currentSession, user: data.user };

        const nextAccount = getSessionAccount();
        saveStoredAccount(nextAccount);
        await updateCurrentSupabaseMemberProfile(nextAccount);
        await syncSupabaseTripMembers({ quiet: true });
        renderTripCollaboration();
        setText(els.settingsAccountStatus, "Supabase 프로필을 저장했습니다.");
        return true;
      }

      saveLocalAccount({ email, displayName });
      renderTripCollaboration();
      setText(els.settingsAccountStatus, "이 기기 프로필을 저장했습니다.");
      return true;
    } catch (error) {
      setText(els.settingsAccountStatus, `프로필 저장 실패: ${error.message}`);
      return false;
    }
  }

  async function logoutTripAccount() {
    intentionalSignOut = true;
    window.clearTimeout(sessionRetryTimer);
    sessionRetryTimer = null;
    try {
      if (hasSupabaseConfig()) {
        const client = await getSupabaseClient();
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) throw error;
      }
    } catch (error) {
      setText(els.settingsAccountStatus, `Supabase 로그아웃 확인 필요: ${error.message}`);
      intentionalSignOut = false;
      return;
    }
    clearLocalAccount();
    currentSession = null;
    authRevision++;
    authStatusOverride = null;
    initialTripListSyncComplete = false;
    stopSupabaseMembersSync();
    stopSupabaseTripStateSync();
    renderTripCollaboration();
    intentionalSignOut = false;
  }

  async function updatePrivacySetting(key, checked) {
    const localId = state.id;
    const collaboration = getCollaboration();
    const previous = { ...collaboration.privacy };
    const next = { ...previous, [key]: checked };
    try {
      if (window.TripLogSyncRepository.cached(localId)?.serverId) await window.TripLog.sync.controller.engine.control(localId, "privacy", { ...next, _expected: previous });
      if (state.id !== localId) return;
      state.collaboration.privacy = next;
      await saveAndRender();
      if (checked && ["shareItinerary", "shareExpenses"].includes(key)) {
        const R = window.TripLogSyncRepository, M = window.TripLogSyncModel;
        const current = await R.read(localId);
        const scope = key === "shareItinerary" ? "itinerary" : "expenses";
        if (current.base) {
          const pendingView = M.apply(current.base, current.queue.flatMap(q => q.patches)).entities;
          const select = entities => M.selectScope(entities, scope);
          const patches = M.diff(select(pendingView), select(M.encode(current.snapshot)));
          if (patches.length) await R.enqueue(localId, patches);
        }
      }
      await window.TripLog.sync.controller.engine.refresh();
    } catch (error) {
      if (state.id === localId) { state.collaboration.privacy = previous; renderTripCollaboration(); }
      showSyncToast("공유 설정을 저장하지 못했습니다. " + error.message, "warning");
    }
  }

  function handleSupabaseSave() {
    const currentConfig = getSupabaseConfig();
    const url = els.settingsSupabaseUrlInput?.value.trim() || "";
    const typedKey = els.settingsSupabaseKeyInput?.value.trim() || "";
    const key = typedKey || (url === currentConfig.url ? currentConfig.publishableKey : "");
    if (!url || !key) {
      setSettingsStatus("Project URL과 공개 키를 모두 입력해 주세요.", "warning");
      return false;
    }
    saveSupabaseConfig(url, key);
    setSettingsStatus("Supabase 연결 정보를 저장했습니다.", "success");
    syncSupabaseSession(); return true;
  }

  function handleSupabaseClear() {
    clearSupabaseConfig();
    setSettingsStatus("저장된 연결 정보를 지우고 기본 Supabase 연결로 복구했습니다.", "success");
    syncSupabaseSession();
  }

  async function resolveInvite(token) {
    if (!isSignedIn()) return { token, source: "login_required" };
    try {
      await syncSupabaseTripList({ quiet: false });
      const result = await window.TripLog.sync.controller.engine.request({ action: "resolve", token });
      return { ...result.invite, token, source: "supabase" };
    } catch (error) {
      const gone = String(error?.code || error?.message || "").includes("INVALID_INVITE");
      return { token, source: gone ? "missing" : "error", message: gone ? "" : "연결 확인 후 다시 시도" };
    }
  }

  async function openInviteAcceptModal(token) {
    if (!token) return;
    if (!isSignedIn()) { pendingInviteRecord = { token, source: "login_required" }; renderAuthGate(); return; }
    if (pendingInviteRecord?.token === token && pendingInviteRecord.source === "loading") return;
    const asked = pendingInviteRecord = { token, source: "loading" };
    renderAcceptInviteModal();
    const found = await resolveInvite(token);
    if (pendingInviteRecord !== asked) return;
    pendingInviteRecord = found;
    renderAcceptInviteModal();
  }

  function closeInviteAcceptModal() {
    const gone = pendingInviteRecord?.source === "missing";
    pendingInviteRecord = null;
    clearInviteParams();
    signIn().invite(null);
    if (gone) window.TripLog.features.redesign.workspace.navigate("start");
  }

  // Joining with another account keeps the link open for the next login.
  async function switchInviteAccount() {
    const token = pendingInviteRecord?.token;
    signIn().invite(null);
    await logoutTripAccount();
    if (token) pendingInviteRecord = { token, source: "login_required" };
    setAuthGateMode("login");
    if (els.authGateEmailInput) { els.authGateEmailInput.value = ""; els.authGateEmailInput.focus(); }
  }

  async function askForInvite() {
    const text = "TripLOG 여행 초대 링크 만료, 새 링크 부탁";
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch (error) { if (error.name === "AbortError") return; }
    }
    const copied = await window.TripLog.features.settings.workspace.copy(text);
    showToast(copied ? { title: "요청 문구 복사", note: "메신저에 붙여넣기", icon: "copy", tone: "sky" } : "복사하지 못함");
  }

  async function acceptSupabaseInvite(account) {
    if (!getSessionAccount()) throw new Error("로그인 필요");
    const remote = await window.TripLog.sync.controller.engine.request({ action: "accept", token: pendingInviteRecord.token });
    const record = await window.TripLog.sync.controller.engine.acceptRemote(remote, undefined, { restoreRemoved: true });
    window.TripLog.persistence.stateStorage.applyRepositoryChange(record.localId);
    window.TripLog.persistence.stateStorage.switchTrip(record.localId);
    saveStoredAccount(account);
  }

  async function acceptPendingInvite(event) {
    event?.preventDefault();
    if (!pendingInviteRecord || inviteBusy) return;
    const { source, token } = pendingInviteRecord;
    if (source === "missing") { await askForInvite(); return; }
    if (source === "error") { pendingInviteRecord = null; await openInviteAcceptModal(token); return; }
    const account = getSessionAccount();
    if (source !== "supabase" || !account) return;
    const accepted = pendingInviteRecord;
    inviteBusy = true;
    accepted.message = "";
    renderAcceptInviteModal();
    try {
      await acceptSupabaseInvite(account);
      await syncSupabaseTripMembers({ quiet: true });
      inviteBusy = false;
      pendingInviteRecord = null;
      clearInviteParams();
      signIn().invite(null);
      window.TripLog.features.redesign.workspace.navigate("overview", { replace: true });
      showToast({ title: "여행 참여", note: state.tripName || "", icon: "ticket", tone: "pink" });
    } catch (error) {
      inviteBusy = false;
      if (String(error?.code || error?.message || "").includes("INVALID_INVITE")) accepted.source = "missing";
      else accepted.message = "참여하지 못함, 다시 시도";
      if (pendingInviteRecord === accepted) renderAcceptInviteModal();
    }
  }

  function clearInviteParams() {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(INVITE_PARAM)) return;
    url.searchParams.delete(INVITE_PARAM);
    url.searchParams.delete("trip");
    window.history.replaceState({}, document.title, url.toString());
  }

  function formatInviteDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("ko-KR", { month: "short", day: "numeric" });
  }

  function checkInitialInviteParam() {
    const token = getInviteTokenFromUrl();
    if (token) openInviteAcceptModal(token);
  }

  function setupTripCollaboration() {
    if (setupComplete) return;
    setupComplete = true;
    signIn().setup({
      back: leaveAuthStep,
      resend: () => authMail && sendAuthMail(authMail.kind, authMail.email),
      edit: () => { leaveAuthStep(); els.authGateEmailInput?.focus(); },
      providers: listAuthProviders,
      provider: signInWithProvider,
      closeInvite: closeInviteAcceptModal,
      switchAccount: switchInviteAccount,
    });

    els.authModeLogin?.addEventListener("click", () => setAuthGateMode("login"));
    els.authModeSignup?.addEventListener("click", () => setAuthGateMode("signup"));
    els.authGateForm?.addEventListener("submit", handleAuthGateSubmit);
    els.authGateForgotButton?.addEventListener("click", requestPasswordReset);
    els.authGateResetSupabaseButton?.addEventListener("click", resetAuthSupabaseConfig);

    els.settingsMagicLinkButton?.addEventListener("click", sendMagicLink);
    els.settingsLocalLoginButton?.addEventListener("click", () => saveProfileFromSettings());
    els.settingsLogoutButton?.addEventListener("click", logoutTripAccount);
    els.settingsSupabaseSaveButton?.addEventListener("click", handleSupabaseSave);
    els.settingsSupabaseClearButton?.addEventListener("click", handleSupabaseClear);
    els.itineraryPageButton?.addEventListener("click", openSyncStatus);

    els.privacyShareItineraryInput?.addEventListener("change", (event) => updatePrivacySetting("shareItinerary", event.target.checked));
    els.privacyShareExpensesInput?.addEventListener("change", (event) => updatePrivacySetting("shareExpenses", event.target.checked));
    els.privacyShowEmailInput?.addEventListener("change", (event) => updatePrivacySetting("showMemberEmail", event.target.checked));
    els.privacyAllowInviteInput?.addEventListener("change", (event) => updatePrivacySetting("allowInviteRequests", event.target.checked));

    els.tripInviteAcceptCloseButton?.addEventListener("click", closeInviteAcceptModal);
    els.tripInviteAcceptForm?.addEventListener("submit", acceptPendingInvite);

    window.addEventListener("triplog:state-saved", handleTripStateSaved);
    const resumeSession = () => {
      if (document.visibilityState === "hidden" || navigator.onLine === false || authGateBusy || intentionalSignOut) return;
      window.clearTimeout(sessionRetryTimer);
      sessionRetryTimer = null;
      syncSupabaseSession();
    };
    window.addEventListener("online", resumeSession);
    window.addEventListener("pageshow", resumeSession);
    document.addEventListener("visibilitychange", resumeSession);
    window.addEventListener("hashchange", () => {
      if (!getAuthCallbackParams().hasCallback) return;
      // Joining an in-flight ordinary check would otherwise lose the new link.
      const pending = sessionSyncPromise || Promise.resolve();
      pending.finally(() => { if (getAuthCallbackParams().hasCallback) syncSupabaseSession(); });
    });
    updateHeaderSyncButton();

    syncSupabaseSession();
    checkInitialInviteParam();
    renderTripCollaboration();
  }

  window.TripLog.register("features.collaboration.tripCollaboration", {
    setupTripCollaboration,
    renderTripCollaboration,
    getCurrentAccount,
    getTripMembers,
    createTripInvite,
    saveProfile: ({ displayName, email = "", tone = "" }) => {
      if (els.settingsAccountNameInput) els.settingsAccountNameInput.value = displayName;
      if (els.settingsAccountEmailInput && email) els.settingsAccountEmailInput.value = email;
      return saveProfileFromSettings({ tone });
    },
    logout: logoutTripAccount,
    updatePrivacy: updatePrivacySetting,
    getSupabaseConfig: () => ({ ...getSupabaseConfig() }),
    saveConnection: (url, key) => {
      if (els.settingsSupabaseUrlInput) els.settingsSupabaseUrlInput.value = url;
      if (els.settingsSupabaseKeyInput) els.settingsSupabaseKeyInput.value = key;
      return handleSupabaseSave();
    },
    clearConnection: handleSupabaseClear,
    syncSupabaseSession,
    isTripListReady: () => initialTripListSyncComplete,
    isInitialSessionReady: () => initialSessionCheckComplete,
    syncSupabaseTripList,
    syncSupabaseTripState,
    uploadSupabaseTripState,
    openSyncStatus,
    showSyncToast,
    buildSharedTripSnapshot,
    getRemoteSafeSnapshot,
  });
})();
