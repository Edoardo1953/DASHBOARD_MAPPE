// ========================================================
// AUTH, USERS & PERMISSIONS CONFIGURATION
// ========================================================
const ADMIN_FULL_PERMISSIONS = {
  view: true,
  export: true,
  changePassword: true,
  create: true,
  edit: true,
  delete: true,
  manageUsers: true
};

const DEFAULT_USER_PERMISSIONS = {
  view: true,
  export: true,
  changePassword: true,
  create: false,
  edit: false,
  delete: false,
  manageUsers: false
};

const USER_PERM_PRESETS = {
  viewer_export: {
    view: true,
    export: true,
    changePassword: true,
    create: false,
    edit: false,
    delete: false,
    manageUsers: false
  },
  viewer: {
    view: true,
    export: false,
    changePassword: true,
    create: false,
    edit: false,
    delete: false,
    manageUsers: false
  },
  editor: {
    view: true,
    export: true,
    changePassword: true,
    create: true,
    edit: true,
    delete: false,
    manageUsers: false
  },
  full_admin: { ...ADMIN_FULL_PERMISSIONS }
};

function makeDefaultUser(password, role = 'USER') {
  const isAdmin = role === 'ADMIN';
  return {
    password,
    role: isAdmin ? 'ADMIN' : 'USER',
    status: 'active',
    permissions: isAdmin ? { ...ADMIN_FULL_PERMISSIONS } : { ...DEFAULT_USER_PERMISSIONS },
    passwordChangedByUser: false,
    passwordUpdatedAt: null
  };
}

const DEFAULT_USERS = {
  'admin': makeDefaultUser('edo2bia', 'ADMIN'),
  'user': makeDefaultUser('user123', 'USER'),
  '01 alfonso': makeDefaultUser('alfonso', 'USER'),
  '02 sergio': makeDefaultUser('sergio', 'USER'),
  '03 jean-pierre': makeDefaultUser('jean-pierre', 'USER'),
  '04 stefano': makeDefaultUser('stefano', 'USER'),
  '05 marco': makeDefaultUser('marco', 'USER'),
  '06 susik': makeDefaultUser('susik', 'USER'),
  '07 giorgio': makeDefaultUser('giorgio', 'USER'),
  '08 marco': makeDefaultUser('marco', 'USER'),
  '09 edoardo': makeDefaultUser('edoardo', 'USER'),
  '10 enrico': makeDefaultUser('enrico', 'USER'),
  '11 glenelg': makeDefaultUser('glenelg', 'USER'),
  '12 marylene': makeDefaultUser('marylene', 'USER'),
  '13 adonella': makeDefaultUser('adonella', 'USER'),
  '16 salvatore': makeDefaultUser('salvatore', 'USER'),
  '17 mmm': makeDefaultUser('mmm', 'USER')
};

const USERS_STORAGE_KEY = 'sombra_mappe_users';
const USERS_UPDATED_AT_KEY = 'sombra_mappe_users_updated_at';
const GITHUB_REPO = 'Edoardo1953/DASHBOARD_MAPPE';
const GITHUB_TOKEN_KEY = 'sombra_github_token';

let currentUsername = null;
let currentUserRole = null;
let usersUpdatedAt = 0;
let _ghSyncTimer = null;
let _ghPendingFiles = new Set();
let _ghNoTokenHintShown = false;

function getGithubToken() {
  try {
    return (localStorage.getItem(GITHUB_TOKEN_KEY) || '').trim();
  } catch (e) {
    return '';
  }
}

function updateGithubSyncBadge(isLocalAvailable = null) {
  const badge = document.getElementById('githubSyncStatusBadge');
  if (!badge) return;
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const token = getGithubToken();

  if (isLocalhost && isLocalAvailable !== false) {
    badge.className = 'status-badge active';
    badge.innerHTML = `<i class="ph ph-cloud-check"></i> ${_t('gh.mode_local')}`;
  } else if (token) {
    badge.className = 'status-badge active';
    badge.innerHTML = `<i class="ph ph-cloud-check"></i> ${_t('gh.mode_token')}`;
  } else {
    badge.className = 'status-badge blocked';
    badge.innerHTML = `<i class="ph ph-warning-circle"></i> ${_t('gh.mode_none')}`;
  }
}

window.initGithubSyncUI = async function() {
  const input = document.getElementById('githubTokenInput');
  if (input) input.value = getGithubToken();
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (isLocalhost) {
    try {
      const resp = await fetch('/api/github-sync-status', { cache: 'no-cache' });
      if (resp.ok) {
        const json = await resp.json();
        updateGithubSyncBadge(Boolean(json && json.available));
        return;
      }
    } catch (e) {}
    updateGithubSyncBadge(false);
  } else {
    updateGithubSyncBadge(false);
  }
};

window.saveGithubToken = function() {
  const input = document.getElementById('githubTokenInput');
  if (!input) return;
  const token = (input.value || '').trim();
  try {
    if (token) {
      localStorage.setItem(GITHUB_TOKEN_KEY, token);
      showToast(_t('gh.token_saved'));
    } else {
      localStorage.removeItem(GITHUB_TOKEN_KEY);
      showToast(_t('gh.token_cleared'));
    }
  } catch (e) {}
  updateGithubSyncBadge();
};

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function pushFileToGitHubApi(repoPath, payloadObj, commitMsg) {
  const token = getGithubToken();
  if (!token) return { success: false, reason: 'no_token' };

  const jsonStr = JSON.stringify(payloadObj, null, 2) + '\n';
  const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/${repoPath}`;
  let sha = null;

  try {
    const getRes = await fetch(`${apiUrl}?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json'
      }
    });
    if (getRes.ok) {
      const meta = await getRes.json();
      sha = meta.sha || null;
    }
  } catch (e) {}

  const body = {
    message: commitMsg || `Aggiorna ${repoPath}`,
    content: utf8ToBase64(jsonStr),
    branch: 'main'
  };
  if (sha) body.sha = sha;

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!putRes.ok) {
    let errMsg = `HTTP ${putRes.status}`;
    try {
      const errData = await putRes.json();
      if (errData && errData.message) errMsg = errData.message;
    } catch (e) {}
    return { success: false, error: errMsg };
  }
  return { success: true, pushed: true };
}

function getConfigPayloadForFile(filePath) {
  if (filePath === 'data/page_visibility.json') {
    return {
      visibility: normalizePageVisibility(window.pageVisibility),
      updatedAt: Number(pageVisibilityUpdatedAt) || Date.now()
    };
  }
  if (filePath === 'data/users_config.json') {
    return {
      users: getUsers(),
      updatedAt: Number(usersUpdatedAt) || getUsersLocalUpdatedAt() || Date.now()
    };
  }
  return null;
}

async function runGitHubConfigSync(filePaths, commitMsg, silent = true) {
  if (currentUserRole !== 'ADMIN') return { success: false, error: 'Solo ADMIN' };
  const files = Array.from(new Set((filePaths || []).filter(f => f === 'data/page_visibility.json' || f === 'data/users_config.json')));
  if (files.length === 0) return { success: true, pushed: false };

  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  try {
    if (isLocalhost) {
      const resp = await fetch('/api/sync-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files, message: commitMsg || 'Sync configurazione dashboard' })
      });
      const json = await resp.json();
      if (json && json.success) {
        if (json.pushed) {
          showToast(_t('gh.synced_ok'));
        } else if (!silent) {
          showToast(_t('gh.already_synced'));
        }
        return json;
      }
      const err = (json && json.error) || 'Errore sconosciuto';
      if (!silent) showToast(_t('gh.sync_err', { err }));
      else console.warn('GitHub auto-sync error:', err);
      return { success: false, error: err };
    }

    // Online (GitHub Pages): push via GitHub Contents API using saved token
    const token = getGithubToken();
    if (!token) {
      if (!silent || !_ghNoTokenHintShown) {
        _ghNoTokenHintShown = true;
        showToast(_t('gh.no_token_hint'));
      }
      return { success: false, reason: 'no_token' };
    }

    for (const f of files) {
      const payload = getConfigPayloadForFile(f);
      if (!payload) continue;
      const res = await pushFileToGitHubApi(f, payload, commitMsg || `Aggiorna ${f}`);
      if (!res.success) {
        showToast(_t('gh.sync_err', { err: res.error || 'Errore API' }));
        return res;
      }
    }
    showToast(_t('gh.synced_ok'));
    return { success: true, pushed: true };
  } catch (e) {
    const err = e.message || String(e);
    if (!silent) showToast(_t('gh.sync_err', { err }));
    else console.warn('GitHub auto-sync exception:', err);
    return { success: false, error: err };
  }
}

function scheduleGitHubConfigSync(filePath, commitMsg) {
  if (currentUserRole !== 'ADMIN') return;
  _ghPendingFiles.add(filePath);
  clearTimeout(_ghSyncTimer);
  _ghSyncTimer = setTimeout(() => {
    const batch = Array.from(_ghPendingFiles);
    _ghPendingFiles.clear();
    runGitHubConfigSync(batch, commitMsg || 'Aggiorna configurazione dashboard', true);
  }, 1200);
}

window.publishAllConfigsToGitHub = async function() {
  if (currentUserRole !== 'ADMIN') return;
  const btn = document.getElementById('btnPublishConfigsGithub');
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner"></i> <span>Pubblicazione...</span>';
  }
  try {
    await Promise.all([
      persistPageVisibilityToServer(pageVisibilityUpdatedAt || Date.now()),
      persistUsersToServer(getUsers(), usersUpdatedAt || getUsersLocalUpdatedAt() || Date.now())
    ]);
    await runGitHubConfigSync(
      ['data/page_visibility.json', 'data/users_config.json'],
      'Sync visibilità pagine e utenti su GitHub',
      false
    );
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  }
};

function normalizeUserRecord(username, rec) {
  const uname = String(username || '').trim().toLowerCase();
  const raw = (rec && typeof rec === 'object') ? rec : {};
  let role = String(raw.role || 'USER').trim().toUpperCase();
  if (role !== 'ADMIN' && role !== 'USER') role = 'USER';

  let status = String(raw.status || 'active').trim().toLowerCase();
  if (status !== 'active' && status !== 'blocked') status = 'active';

  // Primary 'admin' account must always remain active ADMIN with full rights
  if (uname === 'admin') {
    role = 'ADMIN';
    status = 'active';
  }

  const rawPerms = (raw.permissions && typeof raw.permissions === 'object') ? raw.permissions : {};
  const permissions = role === 'ADMIN'
    ? { ...ADMIN_FULL_PERMISSIONS }
    : {
        view: true,
        export: rawPerms.export !== undefined ? Boolean(rawPerms.export) : true,
        changePassword: rawPerms.changePassword !== undefined ? Boolean(rawPerms.changePassword) : true,
        create: Boolean(rawPerms.create),
        edit: Boolean(rawPerms.edit),
        delete: Boolean(rawPerms.delete),
        manageUsers: false
      };

  return {
    password: String(raw.password || '').trim(),
    role,
    status,
    permissions,
    passwordChangedByUser: Boolean(raw.passwordChangedByUser),
    passwordUpdatedAt: raw.passwordUpdatedAt ? String(raw.passwordUpdatedAt) : null
  };
}

function normalizeUsersMap(rawMap) {
  const clean = {};
  if (rawMap && typeof rawMap === 'object') {
    Object.entries(rawMap).forEach(([uname, rec]) => {
      const key = String(uname || '').trim().toLowerCase();
      if (!key) return;
      clean[key] = normalizeUserRecord(key, rec);
    });
  }
  if (!clean['admin']) {
    clean['admin'] = normalizeUserRecord('admin', DEFAULT_USERS['admin']);
  } else {
    clean['admin'] = normalizeUserRecord('admin', clean['admin']);
  }
  return clean;
}

function getUsersLocalUpdatedAt() {
  try {
    const val = Number(localStorage.getItem(USERS_UPDATED_AT_KEY));
    return Number.isFinite(val) ? val : 0;
  } catch (e) {
    return 0;
  }
}

function getUsers() {
  try {
    const stored = localStorage.getItem(USERS_STORAGE_KEY);
    if (stored !== null) {
      const localUsers = JSON.parse(stored);
      if (localUsers && typeof localUsers === 'object') {
        usersUpdatedAt = getUsersLocalUpdatedAt();
        return normalizeUsersMap(localUsers);
      }
    }
  } catch (e) {
    console.error("Errore lettura utenti da localStorage:", e);
  }
  const initial = normalizeUsersMap(DEFAULT_USERS);
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(initial));
    localStorage.setItem(USERS_UPDATED_AT_KEY, '0');
    usersUpdatedAt = 0;
  } catch (e) {}
  return initial;
}

async function persistUsersToServer(usersObj, updatedAt) {
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (!isLocalhost) return;
  try {
    await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        users: normalizeUsersMap(usersObj),
        updatedAt: Number(updatedAt) || Date.now()
      })
    });
  } catch (e) {
    console.warn('Salvataggio utenti su server locale non riuscito (fallback localStorage attivo):', e);
  }
}

function saveUsers(usersObj, updatedAtOverride) {
  const cleanUsers = normalizeUsersMap(usersObj);
  const ts = (updatedAtOverride !== undefined && updatedAtOverride !== null)
    ? Number(updatedAtOverride) || 0
    : Date.now();
  usersUpdatedAt = ts;
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(cleanUsers));
    localStorage.setItem(USERS_UPDATED_AT_KEY, String(ts));
  } catch (e) {
    console.error("Errore salvataggio utenti in localStorage:", e);
  }
  persistUsersToServer(cleanUsers, ts);
  if (currentUserRole === 'ADMIN') {
    scheduleGitHubConfigSync('data/users_config.json', 'Aggiorna utenti e autorizzazioni');
  }
}

async function loadUsersFromServer() {
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const ts = Date.now();
  let remoteData = null;

  if (isLocalhost) {
    try {
      const resp = await fetch(`/api/users?t=${ts}`, { cache: 'no-cache' });
      if (resp.ok) {
        const json = await resp.json();
        if (json && json.users && typeof json.users === 'object') {
          remoteData = json;
        }
      }
    } catch (e) {}
  }

  if (!remoteData) {
    const candidates = [
      `data/users_config.json?t=${ts}`,
      `./data/users_config.json?t=${ts}`,
      `/DASHBOARD_MAPPE/data/users_config.json?t=${ts}`
    ];
    for (const url of candidates) {
      try {
        const resp = await fetch(url, { cache: 'no-cache' });
        if (resp.ok) {
          const json = await resp.json();
          if (json && json.users && typeof json.users === 'object') {
            remoteData = json;
            break;
          }
        }
      } catch (e) {}
    }
  }

  if (!remoteData) return;

  const remoteUpdatedAt = Number(remoteData.updatedAt) || 0;
  const localUpdatedAt = getUsersLocalUpdatedAt();
  const hasLocalEntry = (() => {
    try { return localStorage.getItem(USERS_STORAGE_KEY) !== null; } catch (e) { return false; }
  })();

  if (!hasLocalEntry || remoteUpdatedAt > localUpdatedAt || (localUpdatedAt === 0 && remoteUpdatedAt >= 0)) {
    const cleanUsers = normalizeUsersMap(remoteData.users);
    usersUpdatedAt = remoteUpdatedAt;
    try {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(cleanUsers));
      localStorage.setItem(USERS_UPDATED_AT_KEY, String(remoteUpdatedAt));
    } catch (e) {}
    if (currentUsername) {
      const ok = verifyActiveSessionAccount();
      if (ok) applyRoleRestrictions();
    }
  }
}

function getCurrentUserRecord() {
  if (!currentUsername) return null;
  const usersObj = getUsers();
  return usersObj[currentUsername] || null;
}

window.hasUserPermission = function(permKey) {
  if (currentUserRole === 'ADMIN') {
    if (window.isAdminInUserView) {
      return Boolean(DEFAULT_USER_PERMISSIONS[permKey]);
    }
    return true;
  }
  const rec = getCurrentUserRecord();
  if (!rec || rec.status === 'blocked') return false;
  return Boolean(rec.permissions && rec.permissions[permKey]);
};

function verifyActiveSessionAccount() {
  if (!currentUsername) return false;
  const usersObj = getUsers();
  const rec = usersObj[currentUsername];
  if (!rec || rec.status === 'blocked') {
    try {
      sessionStorage.removeItem('sombra_mappe_role');
      sessionStorage.removeItem('sombra_mappe_username');
    } catch (e) {}
    window.isAdminInUserView = false;
    currentUsername = null;
    currentUserRole = null;
    const overlay = document.getElementById('loginOverlay');
    const errorEl = document.getElementById('loginError');
    if (overlay) overlay.style.display = 'flex';
    if (errorEl) {
      errorEl.textContent = _t('users.session_blocked');
      errorEl.style.display = 'block';
    }
    return false;
  }
  currentUserRole = rec.role;
  return true;
}

function applyUserActionPermissions() {
  const canEdit = window.hasUserPermission('edit');
  const canExport = window.hasUserPermission('export');
  const canChangePwd = window.hasUserPermission('changePassword');

  const btnReload = document.getElementById('btnReload');
  if (btnReload) btnReload.style.display = canEdit ? 'inline-flex' : 'none';

  const btnChangePwd = document.getElementById('btnOpenChangePwdModal');
  if (btnChangePwd) btnChangePwd.style.display = canChangePwd ? 'inline-flex' : 'none';

  const exportBtnIds = [
    'btnExportChannelExcel',
    'btnExportChannelPdf',
    'btnExportChannelPageExcel',
    'btnExportChannelPagePdf',
    'btnExportDbExcel',
    'btnExportFinMonthlyExcel',
    'btnExportFinChannelsExcel',
    'btnExportFinUnitsExcel',
    'btnExportFinGeoExcel',
    'btnExportFinCortesieExcel'
  ];
  exportBtnIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = canExport ? 'inline-flex' : 'none';
  });

  const btnExportPng = document.getElementById('btnExportPng');
  if (btnExportPng) {
    btnExportPng.style.display = (state.activeView === 'view-mappa' && canExport) ? 'inline-flex' : 'none';
  }
}

window.resetDefaultUsers = function() {
  if (confirm('Vuoi davvero ripristinare l\'elenco predefinito degli utenti iniziali?')) {
    saveUsers(DEFAULT_USERS);
    renderUsersTable();
    showToast('Elenco utenti ripristinato ai valori predefiniti.');
  }
};

// ========================================================
// PAGE VISIBILITY MANAGEMENT ("Occhio VERDE" / "Occhio ROSSO")
// Gestito solo da ADMIN; gli USERS vedono solo pagine con Occhio VERDE
// ========================================================
const CONTROLLABLE_VIEWS = [
  'view-mappa',
  'view-clienti',
  'view-canali',
  'view-database',
  'view-fin-sintesi',
  'view-fin-canali-cat',
  'view-fin-geografia',
  'view-fin-cortesie',
  'view-strumenti'
];

const DEFAULT_PAGE_VISIBILITY = CONTROLLABLE_VIEWS.reduce((acc, viewId) => {
  acc[viewId] = true;
  return acc;
}, {});

const PAGE_VISIBILITY_STORAGE_KEY = 'sombra_mappe_page_visibility';

window.pageVisibility = { ...DEFAULT_PAGE_VISIBILITY };
let pageVisibilityUpdatedAt = 0;
window.isAdminInUserView = false;

function normalizePageVisibility(raw) {
  const clean = { ...DEFAULT_PAGE_VISIBILITY };
  if (raw && typeof raw === 'object') {
    CONTROLLABLE_VIEWS.forEach(viewId => {
      if (Object.prototype.hasOwnProperty.call(raw, viewId)) {
        clean[viewId] = Boolean(raw[viewId]);
      }
    });
  }
  return clean;
}

function loadPageVisibilityLocal() {
  try {
    const raw = localStorage.getItem(PAGE_VISIBILITY_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;

    if (parsed.visibility && typeof parsed.visibility === 'object') {
      window.pageVisibility = normalizePageVisibility(parsed.visibility);
      pageVisibilityUpdatedAt = Number(parsed.updatedAt) || 0;
    } else {
      window.pageVisibility = normalizePageVisibility(parsed);
      pageVisibilityUpdatedAt = 0;
    }
  } catch (e) {
    console.warn('Errore lettura visibilità pagine da localStorage:', e);
  }
}

function savePageVisibilityLocal(updatedAt) {
  try {
    const payload = {
      visibility: normalizePageVisibility(window.pageVisibility),
      updatedAt: Number(updatedAt) || 0
    };
    localStorage.setItem(PAGE_VISIBILITY_STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('Errore salvataggio visibilità pagine in localStorage:', e);
  }
}

async function loadPageVisibilityFromServer() {
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const ts = Date.now();
  let remoteData = null;

  if (isLocalhost) {
    try {
      const resp = await fetch(`/api/page-visibility?t=${ts}`, { cache: 'no-cache' });
      if (resp.ok) {
        const json = await resp.json();
        if (json && json.visibility && typeof json.visibility === 'object') {
          remoteData = json;
        }
      }
    } catch (e) {
      // Fallback to static JSON below
    }
  }

  if (!remoteData) {
    const candidates = [
      `data/page_visibility.json?t=${ts}`,
      `./data/page_visibility.json?t=${ts}`,
      `/DASHBOARD_MAPPE/data/page_visibility.json?t=${ts}`
    ];
    for (const url of candidates) {
      try {
        const resp = await fetch(url, { cache: 'no-cache' });
        if (resp.ok) {
          const json = await resp.json();
          if (json && json.visibility && typeof json.visibility === 'object') {
            remoteData = json;
            break;
          }
        }
      } catch (e) {}
    }
  }

  if (!remoteData) return;

  const remoteUpdatedAt = Number(remoteData.updatedAt) || 0;
  const hasLocalEntry = (() => {
    try { return localStorage.getItem(PAGE_VISIBILITY_STORAGE_KEY) !== null; } catch (e) { return false; }
  })();

  if (!hasLocalEntry || remoteUpdatedAt > pageVisibilityUpdatedAt || (pageVisibilityUpdatedAt === 0 && remoteUpdatedAt >= 0)) {
    window.pageVisibility = normalizePageVisibility(remoteData.visibility);
    pageVisibilityUpdatedAt = remoteUpdatedAt;
    savePageVisibilityLocal(pageVisibilityUpdatedAt);
    applyRoleRestrictions();
  }
}

async function persistPageVisibilityToServer(updatedAt) {
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (!isLocalhost) return;
  try {
    await fetch('/api/page-visibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visibility: normalizePageVisibility(window.pageVisibility),
        updatedAt: Number(updatedAt) || Date.now()
      })
    });
  } catch (e) {
    console.warn('Salvataggio visibilità su server locale non riuscito (fallback localStorage attivo):', e);
  }
}

function isPageVisibleToUsers(viewId) {
  return window.pageVisibility[viewId] !== false;
}

function isEffectiveUserView() {
  return currentUserRole !== 'ADMIN' || window.isAdminInUserView === true;
}

function getFirstVisibleViewForUser() {
  const first = CONTROLLABLE_VIEWS.find(v => isPageVisibleToUsers(v));
  return first || 'view-mappa';
}

window.updateSidebarVisibilityUI = function() {
  const isRealAdmin = currentUserRole === 'ADMIN';
  const effectiveUser = isEffectiveUserView();

  // 1. Admin visibility bar (solo ADMIN, mai visibile a USERS)
  const visBar = document.getElementById('adminVisibilityBar');
  const visModeBadge = document.getElementById('visModeBadge');
  const visModeText = document.getElementById('visModeText');
  const btnPreviewText = document.getElementById('btnToggleUserPreviewText');
  const visLegendRow = document.getElementById('visLegendRow');
  const visLegendGreen = document.getElementById('visLegendGreen');
  const visLegendRed = document.getElementById('visLegendRed');

  if (visBar) {
    visBar.style.display = isRealAdmin ? 'block' : 'none';
    visBar.classList.toggle('preview-active', isRealAdmin && window.isAdminInUserView);
  }
  if (visModeBadge) {
    const icon = visModeBadge.querySelector('i');
    if (icon) icon.className = (isRealAdmin && window.isAdminInUserView) ? 'ph ph-user-focus' : 'ph ph-eye';
  }
  if (visModeText) {
    visModeText.textContent = (isRealAdmin && window.isAdminInUserView) ? _t('vis.preview_mode') : _t('vis.admin_mode');
  }
  if (btnPreviewText) {
    btnPreviewText.textContent = (isRealAdmin && window.isAdminInUserView) ? _t('vis.btn_to_admin') : _t('vis.btn_to_user');
  }
  if (visLegendRow) {
    visLegendRow.style.display = (isRealAdmin && !window.isAdminInUserView) ? 'flex' : 'none';
  }
  if (visLegendGreen) visLegendGreen.textContent = _t('vis.legend_green');
  if (visLegendRed) visLegendRed.textContent = _t('vis.legend_red');

  // 2. Controllable nav items + eye buttons
  document.querySelectorAll('.sidebar-nav .nav-item-wrapper[data-view]').forEach(wrapper => {
    const viewId = wrapper.getAttribute('data-view');
    const isVisible = isPageVisibleToUsers(viewId);
    const eyeBtn = wrapper.querySelector('.nav-eye-btn');

    if (effectiveUser) {
      wrapper.classList.remove('page-hidden-for-users');
      wrapper.style.display = isVisible ? 'flex' : 'none';
      if (eyeBtn) eyeBtn.style.display = 'none';
    } else {
      wrapper.style.display = 'flex';
      wrapper.classList.toggle('page-hidden-for-users', !isVisible);
      if (eyeBtn) {
        eyeBtn.style.display = 'inline-flex';
        eyeBtn.classList.toggle('nav-eye-visible', isVisible);
        eyeBtn.classList.toggle('nav-eye-hidden', !isVisible);
        eyeBtn.innerHTML = isVisible ? '<i class="ph ph-eye"></i>' : '<i class="ph ph-eye-slash"></i>';
        eyeBtn.title = isVisible ? _t('vis.tip_visible') : _t('vis.tip_hidden');
        eyeBtn.setAttribute('aria-pressed', isVisible ? 'true' : 'false');
      }
    }
  });

  // 3. Hide empty section titles in effective User view
  document.querySelectorAll('.sidebar-nav .nav-section-title[data-nav-section]').forEach(secTitle => {
    if (!effectiveUser) {
      secTitle.style.display = 'block';
      return;
    }
    const secKey = secTitle.getAttribute('data-nav-section');
    const wrappers = document.querySelectorAll(`.sidebar-nav .nav-item-wrapper[data-nav-section="${secKey}"]`);
    const hasVisibleItem = Array.from(wrappers).some(w => isPageVisibleToUsers(w.getAttribute('data-view')));
    secTitle.style.display = hasVisibleItem ? 'block' : 'none';
  });

  // 4. Strictly Admin-only section (AMMINISTRAZIONE / Gestione Password)
  const adminNavSec = document.getElementById('navSectionAdmin');
  const adminNavItem = document.getElementById('nav-passwords');
  const showAdminSection = isRealAdmin && !window.isAdminInUserView;
  if (adminNavSec) adminNavSec.style.display = showAdminSection ? 'block' : 'none';
  if (adminNavItem) adminNavItem.style.display = showAdminSection ? 'flex' : 'none';
};

window.togglePageVisibility = function(viewId, event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (currentUserRole !== 'ADMIN') {
    alert(_t('vis.admin_only_alert'));
    return false;
  }
  if (!CONTROLLABLE_VIEWS.includes(viewId)) return false;

  const isCurrentlyVisible = isPageVisibleToUsers(viewId);
  if (isCurrentlyVisible) {
    const visibleCount = CONTROLLABLE_VIEWS.filter(v => isPageVisibleToUsers(v)).length;
    if (visibleCount <= 1) {
      showToast(_t('vis.last_page_guard'));
      return false;
    }
  }

  const newVal = !isCurrentlyVisible;
  window.pageVisibility[viewId] = newVal;
  const now = Date.now();
  pageVisibilityUpdatedAt = now;

  savePageVisibilityLocal(now);
  persistPageVisibilityToServer(now);
  scheduleGitHubConfigSync('data/page_visibility.json', 'Aggiorna visibilità pagine menu');
  window.updateSidebarVisibilityUI();

  const labelEl = document.querySelector(`.sidebar-nav .nav-item[data-view="${viewId}"] span`);
  const pageLabel = labelEl ? labelEl.textContent.trim() : viewId;
  showToast(_t(newVal ? 'vis.toast_visible' : 'vis.toast_hidden', { page: pageLabel }));
  return true;
};

window.toggleAdminUserView = function(event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  if (currentUserRole !== 'ADMIN') return;
  window.isAdminInUserView = !window.isAdminInUserView;
  applyRoleRestrictions();
};

function initAuth() {
  loadPageVisibilityLocal();
  try {
    currentUserRole = sessionStorage.getItem('sombra_mappe_role');
    currentUsername = sessionStorage.getItem('sombra_mappe_username');
  } catch (e) {}

  const overlay = document.getElementById('loginOverlay');
  if (currentUserRole && currentUsername) {
    if (!verifyActiveSessionAccount()) {
      return;
    }
    if (overlay) overlay.style.display = 'none';
    const nameEl = document.getElementById('sessionUserName');
    const roleEl = document.getElementById('sessionUserRole');
    if (nameEl) nameEl.textContent = currentUsername;
    if (roleEl) {
      roleEl.textContent = currentUserRole;
      roleEl.className = `badge-role ${currentUserRole === 'ADMIN' ? 'admin' : 'user'}`;
      const rec = getCurrentUserRecord();
      if (rec && rec.role === 'ADMIN') {
        roleEl.title = _t('users.perm_full_admin');
      } else if (rec) {
        const list = [];
        if (rec.permissions.view) list.push(_t('users.perm_view'));
        if (rec.permissions.export) list.push(_t('users.perm_export'));
        if (rec.permissions.changePassword) list.push(_t('users.perm_pwd'));
        if (rec.permissions.create) list.push(_t('users.perm_create'));
        if (rec.permissions.edit) list.push(_t('users.perm_edit'));
        if (rec.permissions.delete) list.push(_t('users.perm_delete'));
        roleEl.title = list.join(', ');
      }
    }
    applyRoleRestrictions();
  } else {
    if (overlay) overlay.style.display = 'flex';
  }
}

function applyRoleRestrictions() {
  if (typeof window.updateSidebarVisibilityUI === 'function') {
    window.updateSidebarVisibilityUI();
  }
  applyUserActionPermissions();

  if (isEffectiveUserView()) {
    const active = state.activeView;
    const isRestricted = active === 'view-passwords' || (CONTROLLABLE_VIEWS.includes(active) && !isPageVisibleToUsers(active));
    if (isRestricted) {
      const fallbackView = getFirstVisibleViewForUser();
      if (fallbackView !== active) {
        switchView(fallbackView);
      }
    }
  }
}

window.togglePasswordVisibility = function(inputId, iconEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    if (iconEl) iconEl.className = 'ph ph-eye-slash toggle-pwd-icon';
  } else {
    input.type = 'password';
    if (iconEl) iconEl.className = 'ph ph-eye toggle-pwd-icon';
  }
};

function setupAuthEventListeners() {
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', e => {
      e.preventDefault();
      const u = (document.getElementById('loginUsername').value || '').trim().toLowerCase();
      const p = (document.getElementById('loginPassword').value || '').trim();
      const errorEl = document.getElementById('loginError');

      const usersObj = getUsers();
      if (usersObj[u] && usersObj[u].password === p) {
        if (usersObj[u].status === 'blocked') {
          if (errorEl) {
            errorEl.textContent = _t('users.blocked_login');
            errorEl.style.display = 'block';
          }
          return;
        }
        window.isAdminInUserView = false;
        currentUserRole = usersObj[u].role;
        currentUsername = u;
        try {
          sessionStorage.setItem('sombra_mappe_role', currentUserRole);
          sessionStorage.setItem('sombra_mappe_username', currentUsername);
        } catch (err) {}

        // Registra log di accesso
        recordAccessLog('DASHBOARD_MAPPE', u, currentUserRole);

        if (errorEl) errorEl.style.display = 'none';
        const overlay = document.getElementById('loginOverlay');
        if (overlay) overlay.style.display = 'none';

        initAuth();
        switchView(currentUserRole === 'ADMIN' ? 'view-mappa' : getFirstVisibleViewForUser());
        showToast(`Benvenuto, ${u}!`);
      } else {
        if (errorEl) {
          errorEl.textContent = 'Credenziali non corrette. Verifica username e password.';
          errorEl.style.display = 'block';
        }
      }
    });
  }
}

window.logoutApp = function() {
  if (confirm('Sei sicuro di voler effettuare il logout?')) {
    try {
      sessionStorage.removeItem('sombra_mappe_role');
      sessionStorage.removeItem('sombra_mappe_username');
    } catch (e) {}
    window.isAdminInUserView = false;
    currentUserRole = null;
    currentUsername = null;
    location.reload();
  }
};

window.openChangePasswordModal = function() {
  if (!window.hasUserPermission('changePassword')) {
    showToast(_t('users.no_pwd_perm'));
    return;
  }
  const oldP = document.getElementById('changePwdOld');
  const newP = document.getElementById('changePwdNew');
  const confP = document.getElementById('changePwdConfirm');
  if (oldP) oldP.value = '';
  if (newP) newP.value = '';
  if (confP) confP.value = '';
  const modal = document.getElementById('changePasswordModal');
  if (modal) modal.classList.remove('hidden');
};

window.closeChangePasswordModal = function() {
  const modal = document.getElementById('changePasswordModal');
  if (modal) modal.classList.add('hidden');
};

window.submitChangePassword = function() {
  if (!window.hasUserPermission('changePassword')) {
    showToast(_t('users.no_pwd_perm'));
    return;
  }
  const oldP = (document.getElementById('changePwdOld').value || '').trim();
  const newP = (document.getElementById('changePwdNew').value || '').trim();
  const confP = (document.getElementById('changePwdConfirm').value || '').trim();

  if (!oldP || !newP || !confP) {
    alert('Compila tutti i campi richiesti.');
    return;
  }

  if (newP !== confP) {
    alert('La nuova password e la conferma non coincidono!');
    return;
  }

  if (newP.length < 3) {
    alert('La nuova password deve contenere almeno 3 caratteri.');
    return;
  }

  const usersObj = getUsers();
  if (!currentUsername || !usersObj[currentUsername]) {
    alert('Utente non trovato o sessione scaduta.');
    return;
  }

  if (usersObj[currentUsername].password !== oldP) {
    alert('La vecchia password inserita non è corretta.');
    return;
  }

  usersObj[currentUsername].password = newP;
  usersObj[currentUsername].passwordChangedByUser = (currentUserRole !== 'ADMIN');
  usersObj[currentUsername].passwordUpdatedAt = new Date().toISOString();
  saveUsers(usersObj);
  closeChangePasswordModal();
  showToast('Password modificata con successo!');
  if (currentUserRole === 'ADMIN' && state.activeView === 'view-passwords') {
    renderUsersTable();
  }
};

// ========================================================
// ADMIN USER & PASSWORD MANAGEMENT FUNCTIONS
// ========================================================
let visiblePasswords = new Set();

function escapeHtmlSafe(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsSingleQuote(str) {
  return String(str == null ? '' : str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function updateToggleAllPasswordsButton() {
  const btn = document.getElementById('btnToggleAllPasswords');
  const txt = document.getElementById('btnToggleAllPwdText');
  if (!btn) return;
  const usersObj = getUsers();
  const keys = Object.keys(usersObj);
  const allVisible = keys.length > 0 && keys.every(k => visiblePasswords.has(k));
  const icon = btn.querySelector('i');
  if (icon) icon.className = allVisible ? 'ph ph-eye-slash' : 'ph ph-eye';
  if (txt) txt.textContent = allVisible ? _t('users.hide_all_pwd') : _t('users.show_all_pwd');
}

window.toggleAllTablePasswords = function() {
  const usersObj = getUsers();
  const keys = Object.keys(usersObj);
  const allVisible = keys.length > 0 && keys.every(k => visiblePasswords.has(k));
  if (allVisible) {
    visiblePasswords.clear();
  } else {
    keys.forEach(k => visiblePasswords.add(k));
  }
  updateToggleAllPasswordsButton();
  renderUsersTable();
};

window.toggleTableRowPassword = function(uname) {
  if (visiblePasswords.has(uname)) {
    visiblePasswords.delete(uname);
  } else {
    visiblePasswords.add(uname);
  }
  updateToggleAllPasswordsButton();
  renderUsersTable();
};

function renderPermissionsPills(data) {
  if (data.role === 'ADMIN') {
    return `<div class="perm-pills-wrap"><span class="perm-pill perm-pill-admin"><i class="ph ph-crown"></i> ${escapeHtmlSafe(_t('users.perm_full_admin'))}</span></div>`;
  }
  const p = data.permissions || DEFAULT_USER_PERMISSIONS;
  const pills = [];
  pills.push(`<span class="perm-pill perm-pill-view">${escapeHtmlSafe(_t('users.perm_view'))}</span>`);
  if (p.export) pills.push(`<span class="perm-pill perm-pill-export">${escapeHtmlSafe(_t('users.perm_export'))}</span>`);
  if (p.changePassword) pills.push(`<span class="perm-pill perm-pill-pwd">${escapeHtmlSafe(_t('users.perm_pwd'))}</span>`);
  if (p.create) pills.push(`<span class="perm-pill perm-pill-write">${escapeHtmlSafe(_t('users.perm_create'))}</span>`);
  if (p.edit) pills.push(`<span class="perm-pill perm-pill-write">${escapeHtmlSafe(_t('users.perm_edit'))}</span>`);
  if (p.delete) pills.push(`<span class="perm-pill perm-pill-write">${escapeHtmlSafe(_t('users.perm_delete'))}</span>`);
  return `<div class="perm-pills-wrap">${pills.join('')}</div>`;
}

window.renderUsersTable = function(filterQuery) {
  if (currentUserRole !== 'ADMIN') return;
  const tbody = document.getElementById('usersTableBody');
  const countEl = document.getElementById('usersRowCount');
  if (!tbody) return;

  const usersObj = getUsers();
  const allEntries = Object.entries(usersObj);

  // Update KPI counters across all accounts
  const kpiTotal = document.getElementById('usersKpiTotal');
  const kpiActive = document.getElementById('usersKpiActive');
  const kpiBlocked = document.getElementById('usersKpiBlocked');
  const kpiPwdChanged = document.getElementById('usersKpiPwdChanged');
  if (kpiTotal) kpiTotal.textContent = allEntries.length;
  if (kpiActive) kpiActive.textContent = allEntries.filter(([, d]) => d.status !== 'blocked').length;
  if (kpiBlocked) kpiBlocked.textContent = allEntries.filter(([, d]) => d.status === 'blocked').length;
  if (kpiPwdChanged) kpiPwdChanged.textContent = allEntries.filter(([, d]) => d.passwordChangedByUser).length;

  updateToggleAllPasswordsButton();

  const searchInput = document.getElementById('userSearchInput');
  const rawQuery = (filterQuery !== undefined) ? filterQuery : (searchInput ? searchInput.value : '');
  const query = String(rawQuery || '').toLowerCase().trim();
  const statusFilterEl = document.getElementById('userStatusFilter');
  const statusFilter = statusFilterEl ? statusFilterEl.value : 'all';

  let entries = allEntries;
  if (statusFilter === 'active') {
    entries = entries.filter(([, data]) => data.status !== 'blocked');
  } else if (statusFilter === 'blocked') {
    entries = entries.filter(([, data]) => data.status === 'blocked');
  }

  if (query) {
    entries = entries.filter(([uname, data]) =>
      uname.toLowerCase().includes(query) ||
      (data.role && data.role.toLowerCase().includes(query)) ||
      (data.status && data.status.toLowerCase().includes(query))
    );
  }

  if (countEl) countEl.textContent = entries.length;

  if (entries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:24px; color:#94a3b8;">Nessun utente trovato</td></tr>`;
    return;
  }

  tbody.innerHTML = entries.map(([uname, data], idx) => {
    const safeUname = escapeHtmlSafe(uname);
    const jsUname = escapeJsSingleQuote(uname);
    const isVisible = visiblePasswords.has(uname);
    const pwdDisplay = isVisible ? escapeHtmlSafe(data.password) : '••••••••';
    const isCurrent = uname.toLowerCase() === (currentUsername || '').toLowerCase();
    const isPrimaryAdmin = uname.toLowerCase() === 'admin';
    const isBlocked = data.status === 'blocked';
    const roleBadge = data.role === 'ADMIN'
      ? `<span class="badge-role" style="background:#083361; color:#fff;">ADMIN</span>`
      : `<span class="badge-role" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd;">USER</span>`;
    const statusBadge = isBlocked
      ? `<span class="status-badge blocked"><i class="ph ph-prohibit"></i> ${escapeHtmlSafe(_t('users.status_blocked'))}</span>`
      : `<span class="status-badge active"><i class="ph ph-check-circle"></i> ${escapeHtmlSafe(_t('users.status_active'))}</span>`;
    const pwdChangedTip = data.passwordUpdatedAt
      ? `${_t('users.pwd_changed_tip')} (${new Date(data.passwordUpdatedAt).toLocaleString('it-IT')})`
      : _t('users.pwd_changed_tip');
    const pwdChangedBadge = data.passwordChangedByUser
      ? `<span class="pwd-changed-badge" title="${escapeHtmlSafe(pwdChangedTip)}"><i class="ph ph-pencil-simple"></i> ${escapeHtmlSafe(_t('users.pwd_changed_badge'))}</span>`
      : '';
    const canProtect = !isCurrent && !isPrimaryAdmin;

    return `
      <tr class="${isBlocked ? 'user-row-blocked' : ''}">
        <td style="text-align:center; color:#94a3b8; font-weight:600;">${idx + 1}</td>
        <td>
          <div style="display:flex; align-items:center; gap:8px;">
            <i class="ph ph-user" style="color:${isBlocked ? '#dc2626' : '#083361'}; font-size:1.1rem;"></i>
            <strong class="user-name-cell" style="color:#0f172a;">${safeUname}</strong>
            ${isCurrent ? '<span style="font-size:0.7rem; background:#dcfce7; color:#15803d; padding:2px 6px; border-radius:4px; font-weight:700;">TU</span>' : ''}
          </div>
        </td>
        <td>
          <div style="display:flex; align-items:center; flex-wrap:wrap; gap:4px;">
            <div class="pwd-display-box">
              <span>${pwdDisplay}</span>
              <button class="pwd-toggle-btn" title="${isVisible ? 'Nascondi password' : 'Mostra password'}" onclick="toggleTableRowPassword('${jsUname}')">
                <i class="ph ${isVisible ? 'ph-eye-slash' : 'ph-eye'}"></i>
              </button>
            </div>
            ${pwdChangedBadge}
          </div>
        </td>
        <td style="text-align:center;">${roleBadge}</td>
        <td style="text-align:center;">${statusBadge}</td>
        <td>${renderPermissionsPills(data)}</td>
        <td style="text-align:right;">
          <div style="display:flex; justify-content:flex-end; gap:6px;">
            <button class="table-action-btn" title="Modifica Utente / Autorizzazioni" onclick="openEditUserModal('${jsUname}')">
              <i class="ph ph-pencil-simple"></i>
            </button>
            ${canProtect ? `
              <button class="table-action-btn ${isBlocked ? 'btn-unblock' : 'btn-block'}" title="${escapeHtmlSafe(isBlocked ? _t('users.action_unblock') : _t('users.action_block'))}" onclick="toggleBlockUser('${jsUname}')">
                <i class="ph ${isBlocked ? 'ph-check-circle' : 'ph-prohibit'}"></i>
              </button>
              <button class="table-action-btn btn-delete" title="Elimina Utente" onclick="deleteUser('${jsUname}')">
                <i class="ph ph-trash"></i>
              </button>
            ` : `
              <button class="table-action-btn" style="opacity:0.3; cursor:not-allowed;" title="${escapeHtmlSafe(isPrimaryAdmin ? _t('users.cannot_block_admin') : _t('users.cannot_block_self'))}" disabled>
                <i class="ph ph-prohibit"></i>
              </button>
              <button class="table-action-btn" style="opacity:0.3; cursor:not-allowed;" title="Account protetto" disabled>
                <i class="ph ph-trash"></i>
              </button>
            `}
          </div>
        </td>
      </tr>
    `;
  }).join('');
};

window.toggleBlockUser = function(uname) {
  if (currentUserRole !== 'ADMIN') return;
  const key = String(uname || '').toLowerCase();
  if (key === 'admin') {
    alert(_t('users.cannot_block_admin'));
    return;
  }
  if (key === (currentUsername || '').toLowerCase()) {
    alert(_t('users.cannot_block_self'));
    return;
  }
  const usersObj = getUsers();
  if (!usersObj[uname]) return;
  const isBlocked = usersObj[uname].status === 'blocked';
  const confirmMsg = _t(isBlocked ? 'users.unblock_confirm' : 'users.block_confirm', { user: uname });
  if (!confirm(confirmMsg)) return;

  usersObj[uname].status = isBlocked ? 'active' : 'blocked';
  saveUsers(usersObj);
  renderUsersTable();
  showToast(_t(isBlocked ? 'users.unblocked_toast' : 'users.blocked_toast', { user: uname }));
};

let editingUsername = null;

function setPermissionCheckboxes(perms, isAdmin) {
  const setChk = (id, checked, disabled) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.checked = Boolean(checked);
    el.disabled = Boolean(disabled);
    const lbl = el.closest('.perm-check-item');
    if (lbl) lbl.classList.toggle('is-locked', Boolean(disabled));
  };
  setChk('permView', true, true);
  setChk('permExport', isAdmin ? true : perms.export, isAdmin);
  setChk('permChangePassword', isAdmin ? true : perms.changePassword, isAdmin);
  setChk('permCreate', isAdmin ? true : perms.create, isAdmin);
  setChk('permEdit', isAdmin ? true : perms.edit, isAdmin);
  setChk('permDelete', isAdmin ? true : perms.delete, isAdmin);
  setChk('permManageUsers', isAdmin, true);
}

function readPermissionCheckboxes() {
  const isChecked = id => Boolean(document.getElementById(id) && document.getElementById(id).checked);
  return {
    view: true,
    export: isChecked('permExport'),
    changePassword: isChecked('permChangePassword'),
    create: isChecked('permCreate'),
    edit: isChecked('permEdit'),
    delete: isChecked('permDelete'),
    manageUsers: false
  };
}

function detectPermissionPreset(role, perms) {
  if (role === 'ADMIN') return 'full_admin';
  const matches = preset =>
    Boolean(perms.export) === Boolean(preset.export) &&
    Boolean(perms.changePassword) === Boolean(preset.changePassword) &&
    Boolean(perms.create) === Boolean(preset.create) &&
    Boolean(perms.edit) === Boolean(preset.edit) &&
    Boolean(perms.delete) === Boolean(preset.delete);
  if (matches(USER_PERM_PRESETS.viewer_export)) return 'viewer_export';
  if (matches(USER_PERM_PRESETS.viewer)) return 'viewer';
  if (matches(USER_PERM_PRESETS.editor)) return 'editor';
  return 'custom';
}

window.onUserModalRoleChange = function() {
  const roleEl = document.getElementById('userInputRole');
  const presetEl = document.getElementById('userPermPreset');
  const adminNote = document.getElementById('userPermAdminNote');
  const isAdmin = roleEl && roleEl.value === 'ADMIN';

  if (adminNote) adminNote.style.display = isAdmin ? 'flex' : 'none';
  if (presetEl) presetEl.disabled = isAdmin;

  if (isAdmin) {
    if (presetEl) presetEl.value = 'full_admin';
    setPermissionCheckboxes(ADMIN_FULL_PERMISSIONS, true);
  } else {
    const targetPreset = (presetEl && presetEl.value !== 'full_admin' && presetEl.value !== 'custom')
      ? presetEl.value
      : 'viewer_export';
    if (presetEl) presetEl.value = targetPreset;
    setPermissionCheckboxes(USER_PERM_PRESETS[targetPreset] || DEFAULT_USER_PERMISSIONS, false);
  }
};

window.onUserPermPresetChange = function() {
  const roleEl = document.getElementById('userInputRole');
  const presetEl = document.getElementById('userPermPreset');
  if (!presetEl) return;
  if (roleEl && roleEl.value === 'ADMIN') {
    presetEl.value = 'full_admin';
    setPermissionCheckboxes(ADMIN_FULL_PERMISSIONS, true);
    return;
  }
  const key = presetEl.value;
  if (key === 'full_admin') {
    presetEl.value = 'viewer_export';
    setPermissionCheckboxes(DEFAULT_USER_PERMISSIONS, false);
    return;
  }
  if (USER_PERM_PRESETS[key]) {
    setPermissionCheckboxes(USER_PERM_PRESETS[key], false);
  }
};

window.onUserPermCheckboxChange = function() {
  const roleEl = document.getElementById('userInputRole');
  const presetEl = document.getElementById('userPermPreset');
  if (!presetEl || (roleEl && roleEl.value === 'ADMIN')) return;
  const currentPerms = readPermissionCheckboxes();
  presetEl.value = detectPermissionPreset('USER', currentPerms);
};

window.openAddUserModal = function() {
  editingUsername = null;
  document.getElementById('userModalTitle').textContent = 'Nuovo Utente';
  const unameInput = document.getElementById('userInputUsername');
  unameInput.value = '';
  unameInput.disabled = false;
  document.getElementById('userInputPassword').value = '';
  const roleEl = document.getElementById('userInputRole');
  const statusEl = document.getElementById('userInputStatus');
  const presetEl = document.getElementById('userPermPreset');
  if (roleEl) { roleEl.value = 'USER'; roleEl.disabled = false; }
  if (statusEl) { statusEl.value = 'active'; statusEl.disabled = false; }
  if (presetEl) { presetEl.value = 'viewer_export'; presetEl.disabled = false; }
  const hint = document.getElementById('userPwdHint');
  if (hint) hint.style.display = 'none';
  const adminNote = document.getElementById('userPermAdminNote');
  if (adminNote) adminNote.style.display = 'none';
  setPermissionCheckboxes(DEFAULT_USER_PERMISSIONS, false);
  const modal = document.getElementById('userModal');
  if (modal) modal.classList.remove('hidden');
};

window.openEditUserModal = function(uname) {
  const usersObj = getUsers();
  const data = usersObj[uname];
  if (!data) return;
  editingUsername = uname;
  const isProtected = uname.toLowerCase() === 'admin' || uname.toLowerCase() === (currentUsername || '').toLowerCase();
  const isAdmin = data.role === 'ADMIN';

  document.getElementById('userModalTitle').textContent = `Modifica Utente '${uname}'`;
  const unameInput = document.getElementById('userInputUsername');
  unameInput.value = uname;
  unameInput.disabled = true;
  document.getElementById('userInputPassword').value = '';
  const roleEl = document.getElementById('userInputRole');
  const statusEl = document.getElementById('userInputStatus');
  const presetEl = document.getElementById('userPermPreset');
  const adminNote = document.getElementById('userPermAdminNote');

  if (roleEl) {
    roleEl.value = data.role || 'USER';
    roleEl.disabled = isProtected;
  }
  if (statusEl) {
    statusEl.value = isProtected ? 'active' : (data.status || 'active');
    statusEl.disabled = isProtected;
  }
  if (adminNote) adminNote.style.display = isAdmin ? 'flex' : 'none';
  if (presetEl) {
    presetEl.value = detectPermissionPreset(data.role, data.permissions || DEFAULT_USER_PERMISSIONS);
    presetEl.disabled = isAdmin;
  }
  setPermissionCheckboxes(data.permissions || DEFAULT_USER_PERMISSIONS, isAdmin);

  const hint = document.getElementById('userPwdHint');
  if (hint) hint.style.display = 'block';
  const modal = document.getElementById('userModal');
  if (modal) modal.classList.remove('hidden');
};

window.closeUserModal = function() {
  const modal = document.getElementById('userModal');
  if (modal) modal.classList.add('hidden');
};

window.saveUserData = function() {
  const uname = (document.getElementById('userInputUsername').value || '').trim().toLowerCase();
  const pwd = (document.getElementById('userInputPassword').value || '').trim();
  let role = document.getElementById('userInputRole').value;
  let status = (document.getElementById('userInputStatus') ? document.getElementById('userInputStatus').value : 'active');

  if (!uname) {
    alert('Inserisci un Username valido.');
    return;
  }

  const usersObj = getUsers();

  if (editingUsername) {
    const isProtected = editingUsername.toLowerCase() === 'admin' || editingUsername.toLowerCase() === (currentUsername || '').toLowerCase();
    if (isProtected) {
      role = 'ADMIN';
      status = 'active';
    }
    if (pwd) {
      usersObj[editingUsername].password = pwd;
      usersObj[editingUsername].passwordChangedByUser = false;
      usersObj[editingUsername].passwordUpdatedAt = new Date().toISOString();
    }
    usersObj[editingUsername].role = role;
    usersObj[editingUsername].status = status;
    usersObj[editingUsername].permissions = role === 'ADMIN'
      ? { ...ADMIN_FULL_PERMISSIONS }
      : readPermissionCheckboxes();

    saveUsers(usersObj);
    closeUserModal();
    renderUsersTable();
    showToast(`Utente '${editingUsername}' aggiornato con successo!`);
  } else {
    if (!pwd) {
      alert('La password è obbligatoria per creare un nuovo utente.');
      return;
    }
    if (usersObj[uname]) {
      alert(`L'utente '${uname}' esiste già! Scegli un altro username o modifica quello esistente.`);
      return;
    }
    usersObj[uname] = {
      password: pwd,
      role,
      status,
      permissions: role === 'ADMIN' ? { ...ADMIN_FULL_PERMISSIONS } : readPermissionCheckboxes(),
      passwordChangedByUser: false,
      passwordUpdatedAt: new Date().toISOString()
    };
    saveUsers(usersObj);
    closeUserModal();
    renderUsersTable();
    showToast(`Nuovo utente '${uname}' creato con successo!`);
  }
};

window.deleteUser = function(uname) {
  if (uname.toLowerCase() === 'admin') {
    alert(_t('users.cannot_block_admin'));
    return;
  }
  if (uname.toLowerCase() === (currentUsername || '').toLowerCase()) {
    alert('Non puoi eliminare il tuo stesso account amministratore.');
    return;
  }

  if (confirm(`Sei sicuro di voler eliminare l'utente '${uname}'? L'accesso sarà revocato immediatamente.`)) {
    const usersObj = getUsers();
    delete usersObj[uname];
    visiblePasswords.delete(uname);
    saveUsers(usersObj);
    renderUsersTable();
    showToast(`Utente '${uname}' eliminato.`);
  }
};

// ========================================================
// ACCESS LOGGING & GOOGLE SHEETS WEBHOOK
// ========================================================
function getDeviceAndBrowserInfo() {
  const ua = navigator.userAgent || '';
  let device = 'PC / Desktop';
  if (/android/i.test(ua)) device = 'Android Mobile';
  else if (/iphone/i.test(ua)) device = 'iPhone';
  else if (/ipad/i.test(ua)) device = 'iPad';
  else if (/macintosh|mac os x/i.test(ua)) device = 'Mac Desktop';
  else if (/windows/i.test(ua)) device = 'Windows PC';
  else if (/linux/i.test(ua)) device = 'Linux PC';

  let browser = 'Browser';
  if (/edg/i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua) && !/edg/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';

  return `${device} (${browser})`;
}

function recordAccessLog(appId, username, role) {
  const now = new Date();
  const dateStr = now.toLocaleDateString('it-IT');
  const timeStr = now.toLocaleTimeString('it-IT');
  const timestamp = `${dateStr} ${timeStr}`;
  const device = getDeviceAndBrowserInfo();
  const screen = `${window.screen ? window.screen.width : 0}x${window.screen ? window.screen.height : 0}`;

  const entry = {
    app: appId,
    username: username,
    role: role,
    timestamp: timestamp,
    device: device,
    screen: screen
  };

  try {
    const logs = JSON.parse(localStorage.getItem('sombra_access_logs') || '[]');
    logs.unshift(entry);
    if (logs.length > 100) logs.length = 100;
    localStorage.setItem('sombra_access_logs', JSON.stringify(logs));
  } catch (e) {
    console.error('Errore salvataggio log accessi:', e);
  }

  // Invio a Google Sheets Webhook se configurato
  sendToGoogleSheetsWebhook(entry);
}

function sendToGoogleSheetsWebhook(entry) {
  try {
    const webhookUrl = localStorage.getItem('sombra_google_sheets_webhook') || '';
    if (webhookUrl && webhookUrl.startsWith('http')) {
      fetch(webhookUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry)
      }).catch(err => console.log('Ping Google Sheets webhook:', err));
    }
  } catch (e) {}
}

window.renderAccessLogsTable = function(filterQuery = '') {
  if (currentUserRole !== 'ADMIN') return;
  const tbody = document.getElementById('accessLogsTableBody');
  const countEl = document.getElementById('logsRowCount');
  if (!tbody) return;

  let logs = [];
  try {
    logs = JSON.parse(localStorage.getItem('sombra_access_logs') || '[]');
  } catch (e) {}

  const query = String(filterQuery || '').toLowerCase().trim();
  if (query) {
    logs = logs.filter(l => 
      (l.username && l.username.toLowerCase().includes(query)) ||
      (l.timestamp && l.timestamp.toLowerCase().includes(query)) ||
      (l.device && l.device.toLowerCase().includes(query)) ||
      (l.app && l.app.toLowerCase().includes(query))
    );
  }

  if (countEl) countEl.textContent = logs.length;

  if (logs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:#94a3b8;">Nessun accesso registrato finora</td></tr>`;
    return;
  }

  tbody.innerHTML = logs.map((log, idx) => {
    const roleBadge = log.role === 'ADMIN'
      ? `<span class="badge-role" style="background:#083361; color:#fff;">ADMIN</span>`
      : `<span class="badge-role" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd;">USER</span>`;
    
    return `
      <tr>
        <td style="text-align:center; color:#94a3b8; font-weight:600;">${idx + 1}</td>
        <td style="font-weight:600; color:#0f172a; white-space:nowrap;"><i class="ph ph-clock" style="margin-right:4px; color:#64748b;"></i>${log.timestamp}</td>
        <td>
          <div style="display:flex; align-items:center; gap:6px;">
            <i class="ph ph-user" style="color:#083361;"></i>
            <strong>${log.username}</strong>
          </div>
        </td>
        <td style="text-align:center;">${roleBadge}</td>
        <td><i class="ph ph-devices" style="margin-right:4px; color:#64748b;"></i>${log.device || '-'}</td>
        <td style="color:#64748b; font-size:0.82rem;">${log.screen || '-'}</td>
      </tr>
    `;
  }).join('');
};

window.exportAccessLogsToExcel = function() {
  try {
    const logs = JSON.parse(localStorage.getItem('sombra_access_logs') || '[]');
    if (logs.length === 0) {
      alert('Nessun log di accesso da esportare.');
      return;
    }
    const exportData = logs.map((l, i) => ({
      '#': i + 1,
      'Data e Ora': l.timestamp,
      'Applicazione': l.app,
      'Username': l.username,
      'Ruolo': l.role,
      'Dispositivo e Browser': l.device,
      'Risoluzione Schermo': l.screen
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Registro Accessi');
    XLSX.writeFile(wb, `Registro_Accessi_Sombra_${Date.now()}.xlsx`);
    showToast('Registro accessi esportato in Excel!');
  } catch (err) {
    alert('Errore esportazione Excel: ' + err.message);
  }
};

window.clearAccessLogs = function() {
  if (confirm('Vuoi davvero cancellare la cronologia degli accessi registrati sul browser?')) {
    localStorage.removeItem('sombra_access_logs');
    renderAccessLogsTable();
    showToast('Cronologia accessi cancellata.');
  }
};

window.initWebhookInput = function() {
  const input = document.getElementById('webhookUrlInput');
  if (input) {
    input.value = localStorage.getItem('sombra_google_sheets_webhook') || '';
  }
};

window.saveWebhookUrl = function() {
  const input = document.getElementById('webhookUrlInput');
  if (!input) return;
  const url = (input.value || '').trim();
  localStorage.setItem('sombra_google_sheets_webhook', url);
  showToast(url ? 'URL Google Sheets Webhook salvato!' : 'Webhook rimosso.');
};

window.testWebhookLog = function() {
  const input = document.getElementById('webhookUrlInput');
  const url = input ? (input.value || '').trim() : '';
  if (!url) {
    alert('Inserisci prima l\'URL del tuo Google Apps Script Webhook.');
    return;
  }
  localStorage.setItem('sombra_google_sheets_webhook', url);
  recordAccessLog('TEST_PING', currentUsername || 'admin', currentUserRole || 'ADMIN');
  renderAccessLogsTable();
  alert('Invio di test eseguito! Controlla il tuo Google Foglio per verificare la nuova riga inserita.');
};

window.openGoogleScriptModal = function() {
  const modal = document.getElementById('googleScriptModal');
  if (modal) modal.classList.remove('hidden');
};

window.closeGoogleScriptModal = function() {
  const modal = document.getElementById('googleScriptModal');
  if (modal) modal.classList.add('hidden');
};

// State Management
const state = {
  excelData: [],
  columns: { hotel: null, year: null, month: null, country: null, region: null, province: null, city: null, channel: null, metrics: [], all: [] },
  activeView: 'view-mappa',
  activeLevel: 'country', // 'country' (World), 'region', 'province'
  activeMetric: 'CLIENTI',
  activeAgg: 'sum',
  activePalette: 'blue',
  activeBaseMap: 'osm_light',
  borderColor: '#64748b',
  borderWidth: 0.8,
  hotelFilter: '',
  availableHotels: [],
  yearFilter: '',
  monthFilter: '',
  countryFilter: '',
  regionFilter: '',
  availableSheets: [],
  currentSheet: '',
  charts: {
    hotelDist: null,
    monthlyTrend: null,
    topCities: null,
    channelShare: null,
    channelByHotel: null,
    allChannelsDonut: null
  },
  lastChannelStats: null,
  geoData: {
    world: null,
    italyRegions: null,
    italyProvinces: null,
    usaStates: null,
    brazilStates: null
  },
  map: null,
  geoJsonLayer: null,
  maskLayer: null,
  regionBorderLayer: null,
  countryPerimeterLayer: null,
  baseTileLayer: null
};

// Italian Month Names
const MONTH_NAMES = {
  1: 'Gennaio', 2: 'Febbraio', 3: 'Marzo', 4: 'Aprile',
  5: 'Maggio', 6: 'Giugno', 7: 'Luglio', 8: 'Agosto',
  9: 'Settembre', 10: 'Ottobre', 11: 'Novembre', 12: 'Dicembre'
};

// Color Palettes
const PALETTES = {
  blue: ['#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#0284c7', '#0369a1', '#0c4a6e'],
  emerald: ['#d1fae5', '#a7f3d0', '#6ee7b7', '#34d399', '#059669', '#047857', '#064e3b'],
  crimson: ['#ffe4e6', '#fecdd3', '#fda4af', '#fb7185', '#e11d48', '#be123c', '#881337'],
  purple: ['#f3e8ff', '#e9d5ff', '#d8b4fe', '#c084fc', '#9333ea', '#7e22ce', '#581c87'],
  heat: ['#ffffcc', '#ffeda0', '#fed976', '#feb24c', '#fd8d3c', '#f03b20', '#bd0026'],
  viridis: ['#fde725', '#7ad151', '#22a884', '#2a788e', '#414487', '#440154'],
  sunset: ['#fee2e2', '#fbcfe8', '#f472b6', '#db2777', '#9333ea', '#4c1d95']
};

// Standard Worldwide Country Aliases & Normalization Map
const COUNTRY_ALIASES = {
  'it': 'Italy', 'ita': 'Italy', 'italia': 'Italy', 'italy': 'Italy',
  'us': 'United States of America', 'usa': 'United States of America', 'stati uniti': 'United States of America', 'united states': 'United States of America', 'usa / stati uniti': 'United States of America', 'estados unidos': 'United States of America',
  'br': 'Brazil', 'bra': 'Brazil', 'brasile': 'Brazil', 'brazil': 'Brazil', 'brasil': 'Brazil',
  'fr': 'France', 'fra': 'France', 'francia': 'France', 'france': 'France', 'franca': 'France',
  'de': 'Germany', 'deu': 'Germany', 'germania': 'Germany', 'germany': 'Germany', 'deutschland': 'Germany', 'alemanha': 'Germany',
  'es': 'Spain', 'esp': 'Spain', 'spagna': 'Spain', 'spain': 'Spain', 'españa': 'Spain', 'espanha': 'Spain',
  'uk': 'United Kingdom', 'gbr': 'United Kingdom', 'regno unito': 'United Kingdom', 'gran bretagna': 'United Kingdom', 'great britain': 'United Kingdom', 'england': 'United Kingdom', 'inghilterra': 'United Kingdom', 'reino unido': 'United Kingdom',
  'ch': 'Switzerland', 'che': 'Switzerland', 'svizzera': 'Switzerland', 'switzerland': 'Switzerland', 'suica': 'Switzerland',
  'at': 'Austria', 'aut': 'Austria', 'austria': 'Austria',
  'nl': 'Netherlands', 'nld': 'Netherlands', 'olanda': 'Netherlands', 'paesi bassi': 'Netherlands', 'netherlands': 'Netherlands',
  'be': 'Belgium', 'bel': 'Belgium', 'belgio': 'Belgium', 'belgium': 'Belgium', 'belgica': 'Belgium',
  'pt': 'Portugal', 'prt': 'Portugal', 'portogallo': 'Portugal', 'portugal': 'Portugal',
  'cn': 'China', 'chn': 'China', 'cina': 'China', 'china': 'China',
  'jp': 'Japan', 'jpn': 'Japan', 'giappone': 'Japan', 'japan': 'Japan',
  'in': 'India', 'ind': 'India',
  'au': 'Australia', 'aus': 'Australia', 'australia': 'Australia',
  'nz': 'New Zealand', 'nzl': 'New Zealand', 'nuova zelanda': 'New Zealand', 'new zealand': 'New Zealand',
  'ca': 'Canada', 'can': 'Canada', 'canada': 'Canada',
  'mx': 'Mexico', 'mex': 'Mexico', 'messico': 'Mexico', 'mexico': 'Mexico',
  'ar': 'Argentina', 'arg': 'Argentina', 'argentina': 'Argentina',
  'cl': 'Chile', 'chile': 'Chile', 'cile': 'Chile', 'chl': 'Chile',
  'uy': 'Uruguay', 'uruguay': 'Uruguay', 'uruguai': 'Uruguay',
  'py': 'Paraguay', 'paraguay': 'Paraguay', 'paraguai': 'Paraguay',
  'co': 'Colombia', 'colombia': 'Colombia',
  'pe': 'Peru', 'peru': 'Peru', 'perù': 'Peru',
  'ec': 'Ecuador', 'ecuador': 'Ecuador', 'equador': 'Ecuador',
  'se': 'Sweden', 'svezia': 'Sweden', 'sweden': 'Sweden', 'suecia': 'Sweden',
  'no': 'Norway', 'norvegia': 'Norway', 'norway': 'Norway', 'noruega': 'Norway',
  'dk': 'Denmark', 'danimarca': 'Denmark', 'denmark': 'Denmark', 'dinamarca': 'Denmark',
  'fi': 'Finland', 'finlandia': 'Finland', 'finland': 'Finland',
  'ie': 'Ireland', 'irlanda': 'Ireland', 'ireland': 'Ireland',
  'pl': 'Poland', 'polonia': 'Poland', 'poland': 'Poland',
  'ru': 'Russia', 'russia': 'Russia', 'federazione russa': 'Russia',
  'lu': 'Luxembourg', 'lussemburgo': 'Luxembourg', 'luxembourg': 'Luxembourg', 'luxemburgo': 'Luxembourg',
  'gr': 'Greece', 'grecia': 'Greece', 'greece': 'Greece',
  'il': 'Israel', 'israele': 'Israel', 'israel': 'Israel',
  'sk': 'Slovakia', 'slovacchia': 'Slovakia', 'slovakia': 'Slovakia',
  'tr': 'Turkey', 'turchia': 'Turkey', 'turkey': 'Turkey', 'turquia': 'Turkey',
  'za': 'South Africa', 'sudafrica': 'South Africa', 'south africa': 'South Africa', 'africa do sul': 'South Africa',
  'mz': 'Mozambique', 'mozambico': 'Mozambique', 'mozambique': 'Mozambique', 'mocambique': 'Mozambique',
  'dz': 'Algeria', 'algeria': 'Algeria', 'argelia': 'Algeria',
  'kw': 'Kuwait', 'kuwait': 'Kuwait',
  'sa': 'Saudi Arabia', 'arabia saudita': 'Saudi Arabia', 'saudi arabia': 'Saudi Arabia',
  'ae': 'United Arab Emirates', 'emirati arabi uniti': 'United Arab Emirates', 'united arab emirates': 'United Arab Emirates'
};

// Country to ISO2 2-letter code mapping
const COUNTRY_TO_ISO2 = {
  'it': 'it', 'ita': 'it', 'italia': 'it', 'italy': 'it',
  'br': 'br', 'bra': 'br', 'brasil': 'br', 'brasile': 'br', 'brazil': 'br',
  'fr': 'fr', 'fra': 'fr', 'francia': 'fr', 'france': 'fr', 'franca': 'fr',
  'de': 'de', 'deu': 'de', 'germania': 'de', 'germany': 'de', 'deutschland': 'de', 'alemanha': 'de',
  'es': 'es', 'esp': 'es', 'spagna': 'es', 'spain': 'es', 'espana': 'es', 'españa': 'es', 'espanha': 'es',
  'pt': 'pt', 'prt': 'pt', 'portogallo': 'pt', 'portugal': 'pt',
  'gb': 'gb', 'gbr': 'gb', 'uk': 'gb', 'regno unito': 'gb', 'gran bretagna': 'gb', 'great britain': 'gb', 'united kingdom': 'gb', 'england': 'gb', 'inghilterra': 'gb', 'reino unido': 'gb',
  'us': 'us', 'usa': 'us', 'stati uniti': 'us', 'stati uniti damerica': 'us', 'stati uniti d\'america': 'us', 'united states': 'us', 'united states of america': 'us', 'estados unidos': 'us',
  'ch': 'ch', 'che': 'ch', 'svizzera': 'ch', 'switzerland': 'ch', 'suisse': 'ch', 'schweiz': 'ch', 'suica': 'ch',
  'at': 'at', 'aut': 'at', 'austria': 'at', 'osterreich': 'at', 'österreich': 'at',
  'nl': 'nl', 'nld': 'nl', 'olanda': 'nl', 'paesi bassi': 'nl', 'netherlands': 'nl', 'holland': 'nl',
  'be': 'be', 'bel': 'be', 'belgio': 'be', 'belgium': 'be', 'belgique': 'be', 'belgica': 'be',
  'lu': 'lu', 'lux': 'lu', 'lussemburgo': 'lu', 'luxembourg': 'lu', 'luxemburgo': 'lu',
  'ar': 'ar', 'arg': 'ar', 'argentina': 'ar',
  'cl': 'cl', 'chl': 'cl', 'cile': 'cl', 'chile': 'cl',
  'uy': 'uy', 'ury': 'uy', 'uruguay': 'uy', 'uruguai': 'uy',
  'py': 'py', 'pry': 'py', 'paraguay': 'py', 'paraguai': 'py',
  'co': 'co', 'col': 'co', 'colombia': 'co',
  'pe': 'pe', 'per': 'pe', 'peru': 'pe', 'perù': 'pe',
  'mx': 'mx', 'mex': 'mx', 'messico': 'mx', 'mexico': 'mx',
  'ca': 'ca', 'can': 'ca', 'canada': 'ca',
  'au': 'au', 'aus': 'au', 'australia': 'au',
  'nz': 'nz', 'nzl': 'nz', 'nuova zelanda': 'nz', 'new zealand': 'nz',
  'jp': 'jp', 'jpn': 'jp', 'giappone': 'jp', 'japan': 'jp',
  'cn': 'cn', 'chn': 'cn', 'cina': 'cn', 'china': 'cn',
  'in': 'in', 'ind': 'in', 'india': 'in',
  'ru': 'ru', 'rus': 'ru', 'russia': 'ru', 'federazione russa': 'ru', 'russian federation': 'ru',
  'se': 'se', 'swe': 'se', 'svezia': 'se', 'sweden': 'se', 'suecia': 'se',
  'no': 'no', 'nor': 'no', 'norvegia': 'no', 'norway': 'no', 'noruega': 'no',
  'dk': 'dk', 'dnk': 'dk', 'danimarca': 'dk', 'denmark': 'dk', 'dinamarca': 'dk',
  'fi': 'fi', 'fin': 'fi', 'finlandia': 'fi', 'finland': 'fi',
  'pl': 'pl', 'pol': 'pl', 'polonia': 'pl', 'poland': 'pl',
  'ie': 'ie', 'irl': 'ie', 'irlanda': 'ie', 'ireland': 'ie',
  'gr': 'gr', 'grc': 'gr', 'grecia': 'gr', 'greece': 'gr',
  'tr': 'tr', 'tur': 'tr', 'turchia': 'tr', 'turkey': 'tr', 'turquia': 'tr',
  'hr': 'hr', 'hrv': 'hr', 'croazia': 'hr', 'croatia': 'hr',
  'cz': 'cz', 'cze': 'cz', 'repubblica ceca': 'cz', 'czech republic': 'cz', 'czechia': 'cz',
  'sk': 'sk', 'svk': 'sk', 'slovacchia': 'sk', 'slovakia': 'sk',
  'hu': 'hu', 'hun': 'hu', 'ungheria': 'hu', 'hungary': 'hu',
  'ro': 'ro', 'rou': 'ro', 'romania': 'ro',
  'bg': 'bg', 'bgr': 'bg', 'bulgaria': 'bg',
  'ua': 'ua', 'ukr': 'ua', 'ucraina': 'ua', 'ukraine': 'ua',
  'kr': 'kr', 'kor': 'kr', 'corea del sud': 'kr', 'south korea': 'kr',
  'th': 'th', 'tha': 'th', 'tailandia': 'th', 'thailand': 'th',
  'vn': 'vn', 'vnm': 'vn', 'vietnam': 'vn',
  'id': 'id', 'idn': 'id', 'indonesia': 'id',
  'sg': 'sg', 'sgp': 'sg', 'singapore': 'sg',
  'my': 'my', 'mys': 'my', 'malesia': 'my', 'malaysia': 'my',
  'ph': 'ph', 'phl': 'ph', 'filippine': 'ph', 'philippines': 'ph',
  'il': 'il', 'isr': 'il', 'israele': 'il', 'israel': 'il',
  'ae': 'ae', 'are': 'ae', 'emirati arabi uniti': 'ae', 'united arab emirates': 'ae', 'uae': 'ae',
  'sa': 'sa', 'sau': 'sa', 'arabia saudita': 'sa', 'saudi arabia': 'sa',
  'kw': 'kw', 'kwt': 'kw', 'kuwait': 'kw',
  'eg': 'eg', 'egy': 'eg', 'egitto': 'eg', 'egypt': 'eg',
  'ma': 'ma', 'mar': 'ma', 'marocco': 'ma', 'morocco': 'ma',
  'dz': 'dz', 'dza': 'dz', 'algeria': 'dz', 'argelia': 'dz',
  'mz': 'mz', 'moz': 'mz', 'mozambico': 'mz', 'mozambique': 'mz', 'mocambique': 'mz',
  'za': 'za', 'zaf': 'za', 'sudafrica': 'za', 'south africa': 'za', 'africa do sul': 'za',
  've': 've', 'ven': 've', 'venezuela': 've',
  'bo': 'bo', 'bol': 'bo', 'bolivia': 'bo',
  'ec': 'ec', 'ecu': 'ec', 'ecuador': 'ec', 'equador': 'ec',
  'pa': 'pa', 'pan': 'pa', 'panama': 'pa',
  'cr': 'cr', 'cri': 'cr', 'costa rica': 'cr',
  'cu': 'cu', 'cub': 'cu', 'cuba': 'cu',
  'do': 'do', 'dom': 'do', 'repubblica dominicana': 'do', 'dominican republic': 'do'
};

// Country Flags Emoji Dictionary (fallback)
const COUNTRY_FLAGS = {
  'italia': '🇮🇹', 'italy': '🇮🇹', 'ita': '🇮🇹', 'it': '🇮🇹',
  'brasile': '🇧🇷', 'brazil': '🇧🇷', 'brasil': '🇧🇷', 'bra': '🇧🇷', 'br': '🇧🇷',
  'germania': '🇩🇪', 'germany': '🇩🇪', 'de': '🇩🇪',
  'francia': '🇫🇷', 'france': '🇫🇷', 'fr': '🇫🇷',
  'regno unito': '🇬🇧', 'united kingdom': '🇬🇧', 'uk': '🇬🇧', 'inghilterra': '🇬🇧', 'gran bretagna': '🇬🇧', 'gb': '🇬🇧',
  'stati uniti': '🇺🇸', 'united states': '🇺🇸', 'usa': '🇺🇸', 'us': '🇺🇸',
  'spagna': '🇪🇸', 'spain': '🇪🇸', 'es': '🇪🇸',
  'portogallo': '🇵🇹', 'portugal': '🇵🇹', 'pt': '🇵🇹',
  'argentina': '🇦🇷', 'ar': '🇦🇷',
  'svizzera': '🇨🇭', 'switzerland': '🇨🇭', 'ch': '🇨🇭',
  'cile': '🇨🇱', 'chile': '🇨🇱', 'cl': '🇨🇱',
  'peru': '🇵🇪', 'perù': '🇵🇪', 'pe': '🇵🇪',
  'paesi bassi': '🇳🇱', 'netherlands': '🇳🇱', 'olanda': '🇳🇱', 'nl': '🇳🇱',
  'austria': '🇦🇹', 'at': '🇦🇹',
  'belgio': '🇧🇪', 'belgium': '🇧🇪', 'be': '🇧🇪',
  'lussemburgo': '🇱🇺', 'luxembourg': '🇱🇺', 'lu': '🇱🇺',
  'canada': '🇨🇦', 'ca': '🇨🇦',
  'australia': '🇦🇺', 'au': '🇦🇺',
  'nuova zelanda': '🇳🇿', 'new zealand': '🇳🇿', 'nz': '🇳🇿',
  'giappone': '🇯🇵', 'japan': '🇯🇵', 'jp': '🇯🇵',
  'cina': '🇨🇳', 'china': '🇨🇳', 'cn': '🇨🇳',
  'uruguay': '🇺🇾', 'uy': '🇺🇾',
  'paraguay': '🇵🇾', 'py': '🇵🇾',
  'colombia': '🇨🇴', 'co': '🇨🇴',
  'ecuador': '🇪🇨', 'ec': '🇪🇨',
  'messico': '🇲🇽', 'mexico': '🇲🇽', 'mx': '🇲🇽',
  'norvegia': '🇳🇴', 'norway': '🇳🇴', 'no': '🇳🇴',
  'svezia': '🇸🇪', 'sweden': '🇸🇪', 'se': '🇸🇪',
  'danimarca': '🇩🇰', 'denmark': '🇩🇰', 'dk': '🇩🇰',
  'finlandia': '🇫🇮', 'finland': '🇫🇮', 'fi': '🇫🇮',
  'irlanda': '🇮🇪', 'ireland': '🇮🇪', 'ie': '🇮🇪',
  'polonia': '🇵🇱', 'poland': '🇵🇱', 'pl': '🇵🇱',
  'grecia': '🇬🇷', 'greece': '🇬🇷', 'gr': '🇬🇷',
  'slovacchia': '🇸🇰', 'slovakia': '🇸🇰', 'sk': '🇸🇰',
  'turchia': '🇹🇷', 'turkey': '🇹🇷', 'tr': '🇹🇷',
  'israele': '🇮🇱', 'israel': '🇮🇱', 'il': '🇮🇱',
  'sudafrica': '🇿🇦', 'south africa': '🇿🇦', 'za': '🇿🇦',
  'mozambico': '🇲🇿', 'mozambique': '🇲🇿', 'mz': '🇲🇿',
  'algeria': '🇩🇿', 'dz': '🇩🇿',
  'kuwait': '🇰🇼', 'kw': '🇰🇼',
  'arabia saudita': '🇸🇦', 'saudi arabia': '🇸🇦', 'sa': '🇸🇦',
  'emirati arabi uniti': '🇦🇪', 'united arab emirates': '🇦🇪', 'ae': '🇦🇪'
};

// Helper to get ISO2 code from country name or alias
function getCountryIso2(countryNameOrCode) {
  if (!countryNameOrCode) return null;
  const str = String(countryNameOrCode).trim().toLowerCase();
  if (str === '-99' || str === '-90' || str === 'null' || str === 'undefined' || str === '' || str.length < 2) {
    return null;
  }
  const norm = normalizeStr(str);

  if (COUNTRY_TO_ISO2[str]) return COUNTRY_TO_ISO2[str];
  if (COUNTRY_TO_ISO2[norm]) return COUNTRY_TO_ISO2[norm];

  const alias = COUNTRY_ALIASES[str] || COUNTRY_ALIASES[norm];
  if (alias) {
    const aLower = alias.toLowerCase();
    const aNorm = normalizeStr(aLower);
    if (COUNTRY_TO_ISO2[aLower]) return COUNTRY_TO_ISO2[aLower];
    if (COUNTRY_TO_ISO2[aNorm]) return COUNTRY_TO_ISO2[aNorm];
  }

  if (/^[a-z]{2}$/i.test(str)) {
    return str.toLowerCase();
  }

  return null;
}

// Helper to generate flag HTML (high-res image with fallback)
function getCountryFlagHtml(countryNameOrCode, options = {}) {
  const iso2 = getCountryIso2(countryNameOrCode);
  const extraClass = options.className || '';
  const style = options.style || '';
  const alt = options.alt || (countryNameOrCode || 'Flag');

  if (iso2) {
    return `<img src="https://flagcdn.com/w40/${iso2}.png" srcset="https://flagcdn.com/w80/${iso2}.png 2x" alt="${alt}" class="country-flag-icon ${extraClass}" style="${style}" crossorigin="anonymous" loading="lazy">`;
  }

  const str = String(countryNameOrCode || '').toLowerCase();
  const emoji = COUNTRY_FLAGS[str] || COUNTRY_FLAGS[normalizeStr(str)];
  if (emoji) {
    return `<span class="summary-flag-emoji ${extraClass}" style="${style}">${emoji}</span>`;
  }

  return `<span class="summary-flag-emoji ${extraClass}" style="${style}">🌐</span>`;
}

// Italian Province Code / Name Mappings
const IT_PROV_CODES = {
  'AG': 'Agrigento', 'AL': 'Alessandria', 'AN': 'Ancona', 'AO': 'Aosta', 'AP': 'Ascoli Piceno', 'AQ': "L'Aquila", 'AR': 'Arezzo',
  'AT': 'Asti', 'AV': 'Avellino', 'BA': 'Bari', 'BG': 'Bergamo', 'BI': 'Biella', 'BL': 'Belluno', 'BN': 'Benevento',
  'BO': 'Bologna', 'BR': 'Brindisi', 'BS': 'Brescia', 'BT': 'Barletta-Andria-Trani', 'BZ': 'Bolzano', 'CA': 'Cagliari',
  'CB': 'Campobasso', 'CE': 'Caserta', 'CH': 'Chieti', 'CL': 'Caltanissetta', 'CN': 'Cuneo', 'CO': 'Como', 'CR': 'Cremona',
  'CS': 'Cosenza', 'CT': 'Catania', 'CZ': 'Catanzaro', 'EN': 'Enna', 'FC': 'Forlì-Cesena', 'FE': 'Ferrara', 'FG': 'Foggia',
  'FI': 'Firenze', 'FM': 'Fermo', 'FR': 'Frosinone', 'GE': 'Genova', 'GO': 'Gorizia', 'GR': 'Grosseto', 'IM': 'Imperia',
  'IS': 'Isernia', 'KR': 'Crotone', 'LC': 'Lecco', 'LE': 'Lecce', 'LI': 'Livorno', 'LO': 'Lodi', 'LT': 'Latina',
  'LU': 'Lucca', 'MB': 'Monza e della Brianza', 'MC': 'Macerata', 'ME': 'Messina', 'MI': 'Milano', 'MN': 'Mantova',
  'MO': 'Modena', 'MS': 'Massa-Carrara', 'MT': 'Matera', 'NA': 'Napoli', 'NO': 'Novara', 'NU': 'Nuoro', 'OR': 'Oristano',
  'PA': 'Palermo', 'PC': 'Piacenza', 'PD': 'Padova', 'PE': 'Pescara', 'PG': 'Perugia', 'PI': 'Pisa', 'PN': 'Pordenone',
  'PO': 'Prato', 'PR': 'Parma', 'PT': 'Pistoia', 'PU': 'Pesaro e Urbino', 'PV': 'Pavia', 'PZ': 'Potenza', 'RA': 'Ravenna',
  'RC': 'Reggio Calabria', 'RE': 'Reggio Emilia', 'RG': 'Ragusa', 'RI': 'Rieti', 'RM': 'Roma', 'RN': 'Rimini', 'RO': 'Rovigo',
  'SA': 'Salerno', 'SI': 'Siena', 'SO': 'Sondrio', 'SP': 'La Spezia', 'SR': 'Siracusa', 'SS': 'Sassari', 'SU': 'Sud Sardegna',
  'SV': 'Savona', 'TA': 'Taranto', 'TE': 'Teramo', 'TN': 'Trento', 'TO': 'Torino', 'TP': 'Trapani', 'TR': 'Terni',
  'TS': 'Trieste', 'TV': 'Treviso', 'UD': 'Udine', 'VA': 'Varese', 'VB': 'Verbano-Cusio-Ossola', 'VC': 'Vercelli',
  'VE': 'Venezia', 'VI': 'Vicenza', 'VR': 'Verona', 'VT': 'Viterbo', 'VV': 'Vibo Valentia'
};

// Brazilian State / UF Aliases & Normalization
const BRAZIL_STATE_ALIASES = {
  'goianhia': 'Goiás', 'goiania': 'Goiás', 'goiás': 'Goiás', 'goias': 'Goiás', 'go': 'Goiás',
  'sao paulo': 'São Paulo', 'sãopaulo': 'São Paulo', 'san paolo': 'São Paulo', 'sp': 'São Paulo',
  'rio grande do norte': 'Rio Grande do Norte', 'riograndedonorte': 'Rio Grande do Norte', 'rn': 'Rio Grande do Norte',
  'rio grande do sul': 'Rio Grande do Sul', 'riograndedosul': 'Rio Grande do Sul', 'rs': 'Rio Grande do Sul',
  'rio de janeiro': 'Rio de Janeiro', 'riodejaneiro': 'Rio de Janeiro', 'rj': 'Rio de Janeiro',
  'minas gerais': 'Minas Gerais', 'minasgerais': 'Minas Gerais', 'mg': 'Minas Gerais',
  'bahia': 'Bahia', 'ba': 'Bahia',
  'parana': 'Paraná', 'paraná': 'Paraná', 'pr': 'Paraná',
  'santa catarina': 'Santa Catarina', 'santacatarina': 'Santa Catarina', 'sc': 'Santa Catarina',
  'ceara': 'Ceará', 'ceará': 'Ceará', 'ce': 'Ceará',
  'pernambuco': 'Pernambuco', 'pe': 'Pernambuco',
  'maranhao': 'Maranhão', 'maranhão': 'Maranhão', 'ma': 'Maranhão',
  'para': 'Pará', 'pará': 'Pará', 'pa': 'Pará',
  'amazonas': 'Amazonas', 'am': 'Amazonas',
  'espirito santo': 'Espírito Santo', 'espíritosanto': 'Espírito Santo', 'es': 'Espírito Santo',
  'distrito federal': 'Distrito Federal', 'brasilia': 'Distrito Federal', 'brasília': 'Distrito Federal', 'df': 'Distrito Federal',
  'mato grosso': 'Mato Grosso', 'matogrosso': 'Mato Grosso', 'mt': 'Mato Grosso',
  'mato grosso do sul': 'Mato Grosso do Sul', 'matogrossodosul': 'Mato Grosso do Sul', 'ms': 'Mato Grosso do Sul',
  'paraiba': 'Paraíba', 'paraíba': 'Paraíba', 'pb': 'Paraíba',
  'piaui': 'Piauí', 'piauí': 'Piauí', 'pi': 'Piauí',
  'alagoas': 'Alagoas', 'al': 'Alagoas',
  'sergipe': 'Sergipe', 'se': 'Sergipe',
  'rondonia': 'Rondônia', 'rondônia': 'Rondônia', 'ro': 'Rondônia',
  'tocantins': 'Tocantins', 'to': 'Tocantins',
  'acre': 'Acre', 'ac': 'Acre',
  'amapa': 'Amapá', 'amapá': 'Amapá', 'ap': 'Amapá',
  'roraima': 'Roraima', 'rr': 'Roraima'
};

function normalizeStr(str) {
  if (!str) return '';
  return String(str)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function normalizeCountryName(countryName) {
  if (!countryName) return '';
  const str = String(countryName).trim().toLowerCase();
  const norm = normalizeStr(str);
  const alias = COUNTRY_ALIASES[str] || COUNTRY_ALIASES[norm];
  if (alias) return normalizeStr(alias);
  return norm;
}

// Comprehensive City -> (Country, Region, Province) Mapping
const CITY_LOOKUP = {
  // Brasile
  'natal': { country: 'BRASILE', region: 'RIO GRANDE DO NORTE', province: 'NATAL' },
  'pipa': { country: 'BRASILE', region: 'RIO GRANDE DO NORTE', province: 'TIBAU DO SUL' },
  'tibaudosul': { country: 'BRASILE', region: 'RIO GRANDE DO NORTE', province: 'TIBAU DO SUL' },
  'belohorizonte': { country: 'BRASILE', region: 'MINAS GERAIS', province: 'BELO HORIZONTE' },
  'sanpaolo': { country: 'BRASILE', region: 'SAO PAULO', province: 'SAO PAULO' },
  'saopaulo': { country: 'BRASILE', region: 'SAO PAULO', province: 'SAO PAULO' },
  'portoalegre': { country: 'BRASILE', region: 'RIO GRANDE DO SUL', province: 'PORTO ALEGRE' },
  'riodejaneiro': { country: 'BRASILE', region: 'RIO DE JANEIRO', province: 'RIO DE JANEIRO' },
  'brasilia': { country: 'BRASILE', region: 'DISTRITO FEDERAL', province: 'BRASILIA' },
  'salvador': { country: 'BRASILE', region: 'BAHIA', province: 'SALVADOR' },
  'fortaleza': { country: 'BRASILE', region: 'CEARA', province: 'FORTALEZA' },
  'recife': { country: 'BRASILE', region: 'PERNAMBUCO', province: 'RECIFE' },
  'curitiba': { country: 'BRASILE', region: 'PARANA', province: 'CURITIBA' },
  'manaus': { country: 'BRASILE', region: 'AMAZONAS', province: 'MANAUS' },
  'florianopolis': { country: 'BRASILE', region: 'SANTA CATARINA', province: 'FLORIANOPOLIS' },
  'goiania': { country: 'BRASILE', region: 'GOIAS', province: 'GOIANIA' },
  'belem': { country: 'BRASILE', region: 'PARA', province: 'BELEM' },
  'joaopessoa': { country: 'BRASILE', region: 'PARAIBA', province: 'JOAO PESSOA' },
  'maceio': { country: 'BRASILE', region: 'ALAGOAS', province: 'MACEIO' },
  'aracaju': { country: 'BRASILE', region: 'SERGIPE', province: 'ARACAJU' },
  'teresina': { country: 'BRASILE', region: 'PIAUI', province: 'TERESINA' },
  'saoluis': { country: 'BRASILE', region: 'MARANHAO', province: 'SAO LUIS' },
  'campinas': { country: 'BRASILE', region: 'SAO PAULO', province: 'CAMPINAS' },
  'santos': { country: 'BRASILE', region: 'SAO PAULO', province: 'SANTOS' },
  'ribeiraopreto': { country: 'BRASILE', region: 'SAO PAULO', province: 'RIBEIRAO PRETO' },
  
  // Italia
  'roma': { country: 'ITALIA', region: 'LAZIO', province: 'ROMA' },
  'milano': { country: 'ITALIA', region: 'LOMBARDIA', province: 'MILANO' },
  'napoli': { country: 'ITALIA', region: 'CAMPANIA', province: 'NAPOLI' },
  'torino': { country: 'ITALIA', region: 'PIEMONTE', province: 'TORINO' },
  'palermo': { country: 'ITALIA', region: 'SICILIA', province: 'PALERMO' },
  'genova': { country: 'ITALIA', region: 'LIGURIA', province: 'GENOVA' },
  'bologna': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'BOLOGNA' },
  'firenze': { country: 'ITALIA', region: 'TOSCANA', province: 'FIRENZE' },
  'bari': { country: 'ITALIA', region: 'PUGLIA', province: 'BARI' },
  'catania': { country: 'ITALIA', region: 'SICILIA', province: 'CATANIA' },
  'venezia': { country: 'ITALIA', region: 'VENETO', province: 'VENEZIA' },
  'verona': { country: 'ITALIA', region: 'VENETO', province: 'VERONA' },
  'messina': { country: 'ITALIA', region: 'SICILIA', province: 'MESSINA' },
  'padova': { country: 'ITALIA', region: 'VENETO', province: 'PADOVA' },
  'trieste': { country: 'ITALIA', region: 'FRIULI VENEZIA GIULIA', province: 'TRIESTE' },
  'taranto': { country: 'ITALIA', region: 'PUGLIA', province: 'TARANTO' },
  'brescia': { country: 'ITALIA', region: 'LOMBARDIA', province: 'BRESCIA' },
  'parma': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'PARMA' },
  'prato': { country: 'ITALIA', region: 'TOSCANA', province: 'PRATO' },
  'modena': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'MODENA' },
  'reggiocalabria': { country: 'ITALIA', region: 'CALABRIA', province: 'REGGIO CALABRIA' },
  'reggioemilia': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'REGGIO EMILIA' },
  'perugia': { country: 'ITALIA', region: 'UMBRIA', province: 'PERUGIA' },
  'ravenna': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'RAVENNA' },
  'livorno': { country: 'ITALIA', region: 'TOSCANA', province: 'LIVORNO' },
  'cagliari': { country: 'ITALIA', region: 'SARDEGNA', province: 'CAGLIARI' },
  'foggia': { country: 'ITALIA', region: 'PUGLIA', province: 'FOGGIA' },
  'rimini': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'RIMINI' },
  'salerno': { country: 'ITALIA', region: 'CAMPANIA', province: 'SALERNO' },
  'ferrara': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'FERRARA' },
  'sassari': { country: 'ITALIA', region: 'SARDEGNA', province: 'SASSARI' },
  'latina': { country: 'ITALIA', region: 'LAZIO', province: 'LATINA' },
  'monza': { country: 'ITALIA', region: 'LOMBARDIA', province: 'MONZA E DELLA BRIANZA' },
  'bergamo': { country: 'ITALIA', region: 'LOMBARDIA', province: 'BERGAMO' },
  'pescara': { country: 'ITALIA', region: 'ABRUZZO', province: 'PESCARA' },
  'siracusa': { country: 'ITALIA', region: 'SICILIA', province: 'SIRACUSA' },
  'forli': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'FORLI-CESENA' },
  'trento': { country: 'ITALIA', region: 'TRENTINO-ALTO ADIGE', province: 'TRENTO' },
  'vicenza': { country: 'ITALIA', region: 'VENETO', province: 'VICENZA' },
  'terni': { country: 'ITALIA', region: 'UMBRIA', province: 'TERNI' },
  'bolzano': { country: 'ITALIA', region: 'TRENTINO-ALTO ADIGE', province: 'BOLZANO' },
  'novara': { country: 'ITALIA', region: 'PIEMONTE', province: 'NOVARA' },
  'piacenza': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'PIACENZA' },
  'ancona': { country: 'ITALIA', region: 'MARCHE', province: 'ANCONA' },
  'udine': { country: 'ITALIA', region: 'FRIULI VENEZIA GIULIA', province: 'UDINE' },
  'arezzo': { country: 'ITALIA', region: 'TOSCANA', province: 'AREZZO' },
  'cesena': { country: 'ITALIA', region: 'EMILIA ROMAGNA', province: 'FORLI-CESENA' },
  'lecce': { country: 'ITALIA', region: 'PUGLIA', province: 'LECCE' },
  'pesaro': { country: 'ITALIA', region: 'MARCHE', province: 'PESARO E URBINO' },
  'alessandria': { country: 'ITALIA', region: 'PIEMONTE', province: 'ALESSANDRIA' },
  'laspezia': { country: 'ITALIA', region: 'LIGURIA', province: 'LA SPEZIA' },
  'pisa': { country: 'ITALIA', region: 'TOSCANA', province: 'PISA' },
  'pistoia': { country: 'ITALIA', region: 'TOSCANA', province: 'PISTOIA' },
  'lucca': { country: 'ITALIA', region: 'TOSCANA', province: 'LUCCA' },
  'trapani': { country: 'ITALIA', region: 'SICILIA', province: 'TRAPANI' },
  
  // Europa & Mondo
  'lima': { country: 'PERU', region: 'LIMA', province: 'LIMA' },
  'cusco': { country: 'PERU', region: 'CUSCO', province: 'CUSCO' },
  'parigi': { country: 'FRANCIA', region: 'ILE-DE-FRANCE', province: 'PARIGI' },
  'paris': { country: 'FRANCIA', region: 'ILE-DE-FRANCE', province: 'PARIGI' },
  'lione': { country: 'FRANCIA', region: 'AUVERGNE-RHONE-ALPES', province: 'LIONE' },
  'marsiglia': { country: 'FRANCIA', region: 'PROVENCE-ALPES-COTE D AZUR', province: 'MARSIGLIA' },
  'nizza': { country: 'FRANCIA', region: 'PROVENCE-ALPES-COTE D AZUR', province: 'NIZZA' },
  'bordeaux': { country: 'FRANCIA', region: 'NOUVELLE-AQUITAINE', province: 'BORDEAUX' },
  'londra': { country: 'REGNO UNITO', region: 'ENGLAND', province: 'GREATER LONDON' },
  'london': { country: 'REGNO UNITO', region: 'ENGLAND', province: 'GREATER LONDON' },
  'manchester': { country: 'REGNO UNITO', region: 'ENGLAND', province: 'MANCHESTER' },
  'birmingham': { country: 'REGNO UNITO', region: 'ENGLAND', province: 'BIRMINGHAM' },
  'edimburgo': { country: 'REGNO UNITO', region: 'SCOTLAND', province: 'EDINBURGH' },
  'zurigo': { country: 'SVIZZERA', region: 'ZURIGO', province: 'ZURIGO' },
  'zurich': { country: 'SVIZZERA', region: 'ZURIGO', province: 'ZURIGO' },
  'ginevra': { country: 'SVIZZERA', region: 'GINEVRA', province: 'GINEVRA' },
  'lugano': { country: 'SVIZZERA', region: 'TICINO', province: 'LUGANO' },
  'berna': { country: 'SVIZZERA', region: 'BERNA', province: 'BERNA' },
  'basilea': { country: 'SVIZZERA', region: 'BASILEA', province: 'BASILEA' },
  'santiago': { country: 'CILE', region: 'SANTIAGO', province: 'SANTIAGO' },
  'valparaiso': { country: 'CILE', region: 'VALPARAISO', province: 'VALPARAISO' },
  'buenosaires': { country: 'ARGENTINA', region: 'BUENOS AIRES', province: 'BUENOS AIRES' },
  'cordoba': { country: 'ARGENTINA', region: 'CORDOBA', province: 'CORDOBA' },
  'rosario': { country: 'ARGENTINA', region: 'SANTA FE', province: 'ROSARIO' },
  'mendoza': { country: 'ARGENTINA', region: 'MENDOZA', province: 'MENDOZA' },
  'madrid': { country: 'SPAGNA', region: 'MADRID', province: 'MADRID' },
  'barcellona': { country: 'SPAGNA', region: 'CATALONIA', province: 'BARCELLONA' },
  'barcelona': { country: 'SPAGNA', region: 'CATALONIA', province: 'BARCELLONA' },
  'valencia': { country: 'SPAGNA', region: 'VALENCIA', province: 'VALENCIA' },
  'siviglia': { country: 'SPAGNA', region: 'ANDALUCIA', province: 'SIVIGLIA' },
  'lisbona': { country: 'PORTOGALLO', region: 'LISBONA', province: 'LISBONA' },
  'porto': { country: 'PORTOGALLO', region: 'PORTO', province: 'PORTO' },
  'berlino': { country: 'GERMANIA', region: 'BERLINO', province: 'BERLINO' },
  'berlin': { country: 'GERMANIA', region: 'BERLINO', province: 'BERLINO' },
  'monaco': { country: 'GERMANIA', region: 'BAVIERA', province: 'MONACO' },
  'monacodibaviera': { country: 'GERMANIA', region: 'BAVIERA', province: 'MONACO' },
  'francoforte': { country: 'GERMANIA', region: 'ASSIA', province: 'FRANCOFORTE' },
  'amburgo': { country: 'GERMANIA', region: 'AMBURGO', province: 'AMBURGO' },
  'vienna': { country: 'AUSTRIA', region: 'VIENNA', province: 'VIENNA' },
  'bruxelles': { country: 'BELGIO', region: 'BRUXELLES', province: 'BRUXELLES' },
  'amsterdam': { country: 'PAESI BASSI', region: 'OLANDA SETTENTRIONALE', province: 'AMSTERDAM' },
  'newyork': { country: 'STATI UNITI', region: 'NEW YORK', province: 'NEW YORK' },
  'losangeles': { country: 'STATI UNITI', region: 'CALIFORNIA', province: 'LOS ANGELES' },
  'sanfrancisco': { country: 'STATI UNITI', region: 'CALIFORNIA', province: 'SAN FRANCISCO' },
  'miami': { country: 'STATI UNITI', region: 'FLORIDA', province: 'MIAMI' },
  'orlando': { country: 'STATI UNITI', region: 'FLORIDA', province: 'ORLANDO' },
  'chicago': { country: 'STATI UNITI', region: 'ILLINOIS', province: 'CHICAGO' },
  'toronto': { country: 'CANADA', region: 'ONTARIO', province: 'TORONTO' },
  'montreal': { country: 'CANADA', region: 'QUEBEC', province: 'MONTREAL' },
  'vancouver': { country: 'CANADA', region: 'BRITISH COLUMBIA', province: 'VANCOUVER' },
  'cittadelmessico': { country: 'MESSICO', region: 'CIUDAD DE MEXICO', province: 'CIUDAD DE MEXICO' },
  'bogota': { country: 'COLOMBIA', region: 'BOGOTA', province: 'BOGOTA' }
};

// Universal Italian Number Formatter (1.000, 3.550, 10.000)
function formatNumber(val, decimals = 0) {
  if (val === null || val === undefined || val === '') return '0';
  let num = (typeof val === 'number') ? val : parseFloat(String(val).replace(/\./g, '').replace(',', '.'));
  if (isNaN(num)) return String(val);
  
  if (decimals > 0) {
    const fixed = num.toFixed(decimals);
    const parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return parts.join(',');
  } else {
    const rounded = Math.round(num).toString();
    return rounded.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
}

// Automatic Geographic Enrichment from City (CITTA -> PAESE, REGIONE, PROVINCIA)
function enrichGeographicData(records, cols) {
  if (!records || records.length === 0) return;
  const cityCol = cols && cols.city ? cols.city : 'CITTA';
  const countryCol = cols && cols.country ? cols.country : 'PAESE';
  const regionCol = cols && cols.region ? cols.region : 'REGIONE';
  const provCol = cols && cols.province ? cols.province : 'PROVINCIA';

  records.forEach(row => {
    let rawCity = row[cityCol];
    if (!rawCity) {
      for (let k of Object.keys(row)) {
        if (/citta|città|city/i.test(k) && row[k]) {
          rawCity = row[k];
          break;
        }
      }
    }

    if (rawCity) {
      const normCity = normalizeStr(rawCity);
      const match = CITY_LOOKUP[normCity];
      if (match) {
        if (!row[countryCol] || String(row[countryCol]).trim() === '') {
          row[countryCol] = match.country;
        }
        if (!row[regionCol] || String(row[regionCol]).trim() === '') {
          row[regionCol] = match.region;
        }
        if (!row[provCol] || String(row[provCol]).trim() === '') {
          row[provCol] = match.province;
        }
      }
    }
  });
}

// Initialize Leaflet Map
function initMap() {
  state.map = L.map('map', {
    center: [-15.0, -55.0],
    zoom: 4,
    zoomControl: true,
    attributionControl: false
  });

  setBaseMap('osm_light');
}

function setBaseMap(style) {
  if (state.baseTileLayer) {
    state.map.removeLayer(state.baseTileLayer);
    state.baseTileLayer = null;
  }

  let tileUrl = '';

  if (style === 'osm_light') {
    tileUrl = 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png';
  } else if (style === 'osm_standard') {
    tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  } else if (style === 'esri_gray') {
    tileUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
  } else if (style === 'satellite') {
    tileUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  } else if (style === 'none') {
    return;
  }

  state.baseTileLayer = L.tileLayer(tileUrl, { maxZoom: 18, subdomains: ['a', 'b', 'c'] }).addTo(state.map);
}

// Load GeoJSON files asynchronously
async function loadGeoDatasets() {
  showLoading('Caricamento mappe geografiche mondiali...');
  try {
    const [world, itReg, itProv, usStates, brStates] = await Promise.all([
      fetch('geo_data/world_countries.geojson').then(r => r.json()).catch(() => null),
      fetch('geo_data/italy_regions.geojson').then(r => r.json()).catch(() => null),
      fetch('geo_data/italy_provinces.geojson').then(r => r.json()).catch(() => null),
      fetch('geo_data/usa_states.geojson').then(r => r.json()).catch(() => null),
      fetch('geo_data/brazil_states.geojson').then(r => r.json()).catch(() => null)
    ]);

    state.geoData.world = world;
    state.geoData.italyRegions = itReg;
    state.geoData.italyProvinces = itProv;
    state.geoData.usaStates = usStates;
    state.geoData.brazilStates = brStates;
  } catch (err) {
    console.error('Errore nel caricamento GeoJSON:', err);
  } finally {
    hideLoading();
  }
}

// Helper to look up country GeoJSON feature from World dataset
function getSelectedCountryFeature() {
  if (!state.countryFilter || !state.geoData.world) return null;
  
  const cTargetNorm = normalizeStr(state.countryFilter);
  const alias = COUNTRY_ALIASES[state.countryFilter.toLowerCase()] || COUNTRY_ALIASES[cTargetNorm] || state.countryFilter;
  const aliasNorm = normalizeStr(alias);

  for (let feat of state.geoData.world.features) {
    const p = feat.properties || {};
    const n = p.name || p.NAME || p.ADMIN || '';
    const nNorm = normalizeStr(n);
    const iso2 = normalizeStr(p['ISO3166-1-Alpha-2'] || p.ISO_A2 || '');
    const iso3 = normalizeStr(p['ISO3166-1-Alpha-3'] || p.ISO_A3 || '');

    if (nNorm === cTargetNorm || nNorm === aliasNorm || iso2 === cTargetNorm || iso3 === cTargetNorm) {
      return feat;
    }
    if (aliasNorm && nNorm.includes(aliasNorm)) {
      return feat;
    }
  }
  return null;
}

// Helper to create an Inverted Polygon Mask for Spotlight / Flou effect on surrounding world
function createSpotlightMask(targetCountryFeature) {
  if (!targetCountryFeature || !targetCountryFeature.geometry) return null;

  const worldRing = [
    [-180, -90],
    [180, -90],
    [180, 90],
    [-180, 90],
    [-180, -90]
  ];

  const geom = targetCountryFeature.geometry;
  let holes = [];

  if (geom.type === 'Polygon') {
    holes = geom.coordinates;
  } else if (geom.type === 'MultiPolygon') {
    holes = geom.coordinates.map(poly => poly[0]);
  }

  return {
    type: 'Feature',
    properties: { name: 'SpotlightMask' },
    geometry: {
      type: 'Polygon',
      coordinates: [worldRing, ...holes]
    }
  };
}

// Fetch Excel Data (supports both local Python API and GitHub Pages static mode)
async function fetchExcelData(sheetName = null, forceReload = false) {
  showLoading('Caricamento dati Hotel...');
  try {
    let result = null;
    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    // 1. If running on localhost with Python backend active, fetch from /api/data
    if (isLocalhost) {
      try {
        const params = [];
        if (sheetName) params.push(`sheet=${encodeURIComponent(sheetName)}`);
        if (forceReload) params.push('reload=1');
        const url = params.length ? `/api/data?${params.join('&')}` : '/api/data';
        const resp = await fetch(url, { cache: 'no-cache' });
        if (resp.ok) {
          const json = await resp.json();
          if (json && json.success) {
            result = json;
          }
        }
      } catch (e) {
        console.warn('Backend API not responding, falling back to static file parsing...', e);
      }
    }

    // 2. If running on GitHub Pages or if API failed, try fast static JSON first
    if (!result || !result.success) {
      const jsonCandidates = ['data/provenienza_clienti.json', './data/provenienza_clienti.json', '/DASHBOARD_MAPPE/data/provenienza_clienti.json'];
      for (let jp of jsonCandidates) {
        try {
          const r = await fetch(jp, { cache: 'no-cache' });
          if (r.ok) {
            const json = await r.json();
            if (json && json.success) {
              result = json;
              break;
            }
          }
        } catch (errJson) {}
      }
    }

    // 3. Fallback: read Mappe.xlsx directly in browser via SheetJS
    if (!result || !result.success) {
      try {
        const candidatePaths = ['Mappe.xlsx', './Mappe.xlsx', '/DASHBOARD_MAPPE/Mappe.xlsx'];
        let fileResp = null;
        for (let p of candidatePaths) {
          try {
            const r = await fetch(p, { cache: 'no-cache' });
            if (r.ok) {
              fileResp = r;
              break;
            }
          } catch(errPath) {}
        }

        if (fileResp && fileResp.ok) {
          const arrayBuffer = await fileResp.arrayBuffer();
          const workbook = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array', cellDates: true });
          const sheets = workbook.SheetNames;
          const targetSheet = sheetName && sheets.includes(sheetName) ? sheetName : sheets[0];
          const worksheet = workbook.Sheets[targetSheet];
          
          // Get raw rows
          const rawJson = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null });

          let bestRow = 0;
          let bestScore = -1;
          const searchKeywords = ['hotel', 'paese', 'stato', 'regione', 'provincia', 'clienti', 'canale', 'provenienza', 'anno', 'mese', 'citta', 'città'];

          rawJson.forEach((row, idx) => {
            if (!row || !Array.isArray(row)) return;
            let score = 0;
            row.forEach(cell => {
              if (typeof cell === 'string') {
                const cLower = cell.trim().toLowerCase();
                if (searchKeywords.some(kw => cLower.includes(kw))) {
                  score += 1;
                }
              }
            });
            if (score > bestScore) {
              bestScore = score;
              bestRow = idx;
            }
          });

          const rawHeaders = rawJson[bestRow] || [];
          const headers = rawHeaders.map((h, i) => (h !== undefined && h !== null && String(h).trim()) ? String(h).trim() : `Colonna_${i+1}`);

          const detected = {
            hotel: headers.find(h => /hotel|struttura|albergo|resort/i.test(h)) || null,
            year: headers.find(h => /anno|year/i.test(h)) || null,
            month: headers.find(h => /mese|month/i.test(h)) || null,
            country: headers.find(h => /^paese$|^country$|^nazione$/i.test(h)) || headers.find(h => /paese|country|nazione/i.test(h)) || headers.find(h => /^stato$/i.test(h)) || null,
            region: headers.find(h => /regione|region|estado/i.test(h)) || null,
            province: headers.find(h => /^provincia$|^province$/i.test(h)) || headers.find(h => /provincia|province/i.test(h) && !/citta|città/i.test(h)) || null,
            city: headers.find(h => /citta|città|city/i.test(h)) || null,
            channel: headers.find(h => /preovenienza|provenienza|canale|channel|fonte|agenzia/i.test(h)) || null,
            metrics: headers.filter(h => !/hotel|struttura|albergo|resort|anno|mese|paese|stato|country|regione|region|provincia|citta|città|city|preovenienza|provenienza|canale|channel|fonte|agenzia/i.test(h)),
            all: headers
          };

          const records = [];

          for (let i = bestRow + 1; i < rawJson.length; i++) {
            const row = rawJson[i];
            if (!row || row.length === 0 || row.every(c => c === null || c === undefined || String(c).trim() === '')) continue;
            const item = {};
            let isTotalRow = false;
            headers.forEach((h, cIdx) => {
              let val = row[cIdx];
              if (val !== undefined && val !== null) {
                if (typeof val === 'string') {
                  val = val.trim();
                  if (/^(totale|total|somma|grand total)$/i.test(val)) {
                    isTotalRow = true;
                  }
                }
                item[h] = val;
              } else {
                item[h] = null;
              }
            });

            // Ensure row has at least one valid business dimension and is not a total/summary row
            const dimCols = [detected.hotel, detected.country, detected.region, detected.province, detected.city].filter(Boolean);
            const hasDim = dimCols.some(d => item[d] !== null && item[d] !== undefined && String(item[d]).trim() !== '');

            if (hasDim && !isTotalRow) {
              records.push(item);
            }
          }

          const hotelsFound = detected.hotel ? [...new Set(records.map(r => r[detected.hotel]).filter(Boolean))].sort() : [];

          result = {
            success: true,
            filename: 'Mappe.xlsx',
            last_modified: 'GitHub Web',
            current_sheet: targetSheet,
            sheets: sheets,
            data: records,
            detected_columns: detected,
            hotels: hotelsFound,
            row_count: records.length
          };
        }
      } catch (staticErr) {
        console.error('Errore lettura Mappe.xlsx statico:', staticErr);
      }
    }

    if (!result || !result.success) {
      alert(`Attenzione: Impossibile caricare i dati Hotel.\nAssicurati che il file 'Mappe.xlsx' sia presente.`);
      return;
    }

    document.getElementById('excelFileName').textContent = result.filename;
    document.getElementById('excelFileMeta').textContent = `Aggiornato: ${result.last_modified} | ${result.row_count} righe`;

    // Populate Sheet Selector & Sheet Tabs Nav
    const sheetSelect = document.getElementById('sheetSelector');
    if (sheetSelect) sheetSelect.innerHTML = '';
    const sheetNav = document.getElementById('sheetTabsNav');
    if (sheetNav) sheetNav.innerHTML = '';

    result.sheets.forEach(s => {
      // Hidden select option
      if (sheetSelect) {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        if (s === result.current_sheet) opt.selected = true;
        sheetSelect.appendChild(opt);
      }

      // Visible Tab Button
      if (sheetNav) {
        const btn = document.createElement('button');
        btn.className = `sheet-tab-btn ${s === result.current_sheet ? 'active' : ''}`;
        
        let flagHtml = '📄';
        const sl = s.toLowerCase();
        if (sl.includes('tutti') || sl.includes('4 hotel') || sl.includes('nord') || sl.includes('consol') || sl.includes('sombra')) {
          flagHtml = '<img src="Loghi/Sombra marca nova sfondo trasparente senza testo.png" class="tab-opt-logo" alt="">';
        } else if (sl.includes('mond')) {
          flagHtml = '🌐';
        } else {
          flagHtml = getCountryFlagHtml(s);
        }

        btn.innerHTML = `<span>${flagHtml}</span> <span>${s}</span>`;
        btn.title = `Passa al foglio '${s}'`;
        btn.addEventListener('click', () => {
          fetchExcelData(s);
        });
        sheetNav.appendChild(btn);
      }
    });

    state.availableSheets = result.sheets || [];
    state.currentSheet = result.current_sheet;
    state.excelData = result.data || [];
    state.columns = result.detected_columns;
    state.availableHotels = result.hotels || [];

    // Auto-enrich geographic data if cities are present
    enrichGeographicData(state.excelData, state.columns);

    // Reset sub-filters on sheet switch
    state.regionFilter = '';

    // Check if the dataset contains multiple countries (like World consolidator sheet)
    const cCol = state.columns.country;
    let distinctCountries = [];
    if (cCol) {
      distinctCountries = [...new Set(state.excelData.map(r => r[cCol]).filter(Boolean).map(c => String(c).trim().toUpperCase()))];
    }

    if (distinctCountries.length > 1) {
      state.countryFilter = '';
      state.activeLevel = 'country';
    } else if (distinctCountries.length === 1) {
      state.countryFilter = distinctCountries[0];
      state.activeLevel = 'region';
    } else {
      state.countryFilter = '';
      state.activeLevel = 'country';
    }

    setupControls();
    renderAll();
  } catch (err) {
    console.error('Errore caricamento dati:', err);
  } finally {
    hideLoading();
  }
}

// Safe i18n helper wrappers (delegate to i18n.js)
function _t(key, vars) { return typeof window.t === 'function' ? window.t(key, vars) : key; }
function _mn(m, short) { return typeof window.getMonthName === 'function' ? window.getMonthName(m, short) : (MONTH_NAMES[parseInt(m, 10)] || `Mese ${m}`); }
function _tc(name) { return typeof window.translateCountry === 'function' ? window.translateCountry(name) : (name || 'Non indicato'); }
function _groupName() {
  const lang = typeof window.getLang === 'function' ? window.getLang() : 'it';
  return lang === 'pt' ? 'Grupo Sombra' : (lang === 'en' ? 'Sombra Group' : 'Gruppo Sombra');
}

// View groups for the always-visible 2-band Global Filter Dock
const OPERATIVE_DOCK_VIEWS = ['view-mappa', 'view-clienti', 'view-canali', 'view-database'];
const FIN_DOCK_VIEWS = ['view-fin-sintesi', 'view-fin-canali-cat', 'view-fin-geografia', 'view-fin-cortesie'];

function getSortedHotelList() {
  const hotelList = new Set();
  if (state.availableHotels && state.availableHotels.length > 0) {
    state.availableHotels.forEach(h => hotelList.add(h));
  }
  const hCol = state.columns.hotel;
  if (hCol) {
    state.excelData.map(r => r[hCol]).filter(Boolean).forEach(h => hotelList.add(String(h).trim()));
  }
  if (hotelList.size === 0) {
    hotelList.add('SOMBRA RESORT');
    hotelList.add('SPA SOMBRA');
    hotelList.add('SOMBRA HOTEL');
    hotelList.add('VILLAS SOMBRA');
  }
  return [...hotelList].sort();
}

function updateGlobalDockVisibility(viewId) {
  const dock = document.getElementById('globalFilterDock');
  if (!dock) return;
  const shouldShow = OPERATIVE_DOCK_VIEWS.includes(viewId) || FIN_DOCK_VIEWS.includes(viewId);
  dock.classList.toggle('dock-hidden', !shouldShow);
}

function renderOperativeGlobalDock() {
  const structLabel = document.getElementById('dockStructureLabelText');
  if (structLabel) structLabel.textContent = _t('structure_label');
  const periodLabel = document.getElementById('dockPeriodLabelText');
  if (periodLabel) periodLabel.textContent = _t('period_label');

  // Band 1: Structure pills
  const pillsWrap = document.getElementById('globalStructurePills');
  if (pillsWrap) {
    const sortedHotels = getSortedHotelList();
    const activeLower = (state.hotelFilter || '').trim().toLowerCase();
    let html = `<button type="button" class="structure-pill ${!activeLower ? 'active' : ''}" data-value="">${_t('all_structures_short')}</button>`;
    sortedHotels.forEach(h => {
      const isActive = activeLower && h.trim().toLowerCase() === activeLower;
      html += `<button type="button" class="structure-pill ${isActive ? 'active' : ''}" data-value="${h}">${h}</button>`;
    });
    pillsWrap.innerHTML = html;
  }

  // Band 2: Year pills (chronological left-to-right)
  const yearWrap = document.getElementById('globalYearPills');
  if (yearWrap) {
    const yCol = state.columns.year;
    const years = yCol
      ? [...new Set(state.excelData.map(r => r[yCol]).filter(v => v !== null && v !== undefined))].sort((a, b) => Number(a) - Number(b))
      : [];
    const activeYear = String(state.yearFilter || '');
    let yHtml = `<button type="button" class="period-pill ${!activeYear ? 'active' : ''}" data-year="">${_t('all_years')}</button>`;
    years.forEach(y => {
      const isActive = String(y) === activeYear;
      yHtml += `<button type="button" class="period-pill ${isActive ? 'active' : ''}" data-year="${y}">${y}</button>`;
    });
    yearWrap.innerHTML = yHtml;
  }

  // Band 2: Month pills
  const monthWrap = document.getElementById('globalMonthPills');
  if (monthWrap) {
    const mCol = state.columns.month;
    let months = mCol
      ? [...new Set(state.excelData.map(r => r[mCol]).filter(v => v !== null && v !== undefined))].map(v => Number(v)).filter(v => !isNaN(v) && v >= 1 && v <= 12).sort((a, b) => a - b)
      : [];
    if (months.length === 0) {
      months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    }
    const activeMonth = String(state.monthFilter || '');
    let mHtml = `<button type="button" class="period-pill ${!activeMonth ? 'active' : ''}" data-month="">${_t('all_months')}</button>`;
    months.forEach(m => {
      const isActive = String(m) === activeMonth;
      const fullLabel = _mn(m, false) || _t('month_label', { m });
      const shortLabel = _mn(m, true) || String(m).padStart(2, '0');
      mHtml += `<button type="button" class="period-pill ${isActive ? 'active' : ''}" data-month="${m}" title="${fullLabel}">${shortLabel}</button>`;
    });
    monthWrap.innerHTML = mHtml;
  }

  // Geo filter chip only on non-map operative views
  const geoChip = document.getElementById('clientiGeoFilterChip');
  const geoText = document.getElementById('clientiGeoFilterText');
  if (geoChip && geoText) {
    const showGeo = state.activeView !== 'view-mappa' && OPERATIVE_DOCK_VIEWS.includes(state.activeView) && (state.countryFilter || state.regionFilter);
    if (showGeo) {
      const parts = [];
      if (state.countryFilter) parts.push(_tc(state.countryFilter));
      if (state.regionFilter) parts.push(state.regionFilter);
      geoText.textContent = _t('geo_filter_active', { parts: parts.join(' · ') });
      geoChip.style.display = 'inline-flex';
    } else {
      geoChip.style.display = 'none';
    }
  }
}

window.renderGlobalFilterDock = function() {
  updateGlobalDockVisibility(state.activeView);
  if (FIN_DOCK_VIEWS.includes(state.activeView)) {
    if (typeof window.renderFinGlobalDock === 'function') {
      window.renderFinGlobalDock();
    }
  } else if (OPERATIVE_DOCK_VIEWS.includes(state.activeView)) {
    renderOperativeGlobalDock();
  }
};

// Setup Filters and Controls
function setupControls() {
  // 1. Hotel Selector (Gruppo Sombra / 4 Hotel Nord-Est Brasile)
  const hotelSelect = document.getElementById('hotelFilter');
  const hotelDropdownMenu = document.getElementById('hotelDropdownMenu');
  const hotelDropdownSelected = document.getElementById('hotelDropdownSelected');

  const sortedHotels = getSortedHotelList();

  if (hotelSelect) {
    hotelSelect.innerHTML = `<option value="">${_t('all_structures')}</option>`;
    sortedHotels.forEach(h => {
      const opt = document.createElement('option');
      opt.value = h;
      opt.textContent = h;
      if (state.hotelFilter && h.toLowerCase() === state.hotelFilter.toLowerCase()) {
        opt.selected = true;
      }
      hotelSelect.appendChild(opt);
    });
  }

  // Populate Custom Hotel Dropdown with Logo for each Hotel!
  if (hotelDropdownMenu && hotelDropdownSelected) {
    const logoImg = '<img src="Loghi/Sombra marca nova sfondo trasparente senza testo.png" class="hotel-opt-logo" alt="Sombra">';
    
    const currentLabel = state.hotelFilter ? state.hotelFilter : _t('all_structures');
    hotelDropdownSelected.innerHTML = `${logoImg} <span>${currentLabel}</span>`;

    let menuHtml = `
      <div class="hotel-dropdown-item ${!state.hotelFilter ? 'active' : ''}" data-value="">
        ${logoImg}
        <span>${_t('all_structures')}</span>
      </div>
    `;

    sortedHotels.forEach(h => {
      const isActive = state.hotelFilter && h.toLowerCase() === state.hotelFilter.toLowerCase();
      menuHtml += `
        <div class="hotel-dropdown-item ${isActive ? 'active' : ''}" data-value="${h}">
          ${logoImg}
          <span>${h}</span>
        </div>
      `;
    });

    hotelDropdownMenu.innerHTML = menuHtml;

    // Attach click events on dropdown items
    hotelDropdownMenu.querySelectorAll('.hotel-dropdown-item').forEach(item => {
      item.addEventListener('click', e => {
        e.stopPropagation();
        const val = item.dataset.value;
        state.hotelFilter = val;
        syncSharedFiltersUI();
        hotelDropdownMenu.classList.remove('open');
        renderAll();
      });
    });
  }

  // 2. Year Filter (Hidden Map Select synced with Global Dock)
  const yCol = state.columns.year;
  const years = yCol ? [...new Set(state.excelData.map(r => r[yCol]).filter(v => v !== null && v !== undefined))].sort() : [];
  ['yearFilter'].forEach(selId => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    sel.innerHTML = `<option value="">${_t('all_years')}</option>`;
    years.forEach(y => {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = _t('year_prefix', { year: y });
      if (String(y) === String(state.yearFilter)) opt.selected = true;
      sel.appendChild(opt);
    });
  });

  // 3. Month Filter (Hidden Map Select synced with Global Dock)
  const mCol = state.columns.month;
  const months = mCol ? [...new Set(state.excelData.map(r => r[mCol]).filter(v => v !== null && v !== undefined))].sort((a,b) => Number(a)-Number(b)) : [];
  ['monthFilter'].forEach(selId => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    sel.innerHTML = `<option value="">${_t('all_months')}</option>`;
    months.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m;
      const mName = _mn(m, false) || _t('month_label', { m });
      opt.textContent = `${mName} (${String(m).padStart(2, '0')})`;
      if (String(m) === String(state.monthFilter)) opt.selected = true;
      sel.appendChild(opt);
    });
  });

  syncSharedFiltersUI();

  // 4. Metric Select
  const metricSelect = document.getElementById('metricSelect');
  if (metricSelect) {
    metricSelect.innerHTML = '';
    const metrics = state.columns.metrics.length > 0 ? state.columns.metrics : state.columns.all.filter(c => c !== state.columns.hotel && c !== state.columns.year && c !== state.columns.month && c !== state.columns.country && c !== state.columns.region && c !== state.columns.province);
    
    metrics.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m;
      let label = m;
      if (/clienti|ospiti|presenze/i.test(m)) label = _t('metric_clients', { m });
      else if (/prenotazion/i.test(m)) label = _t('metric_bookings', { m });
      else if (/notti|room/i.test(m)) label = _t('metric_nights', { m });
      else if (/%|percent/i.test(m)) label = _t('metric_pct', { m });
      opt.textContent = label;
      metricSelect.appendChild(opt);
    });

    if (!state.activeMetric || !metrics.includes(state.activeMetric)) {
      state.activeMetric = metrics.find(m => /clienti|ospiti|presenze/i.test(m)) || metrics[0] || 'CLIENTI';
    }
    metricSelect.value = state.activeMetric;
  }

  // 5. Populate Country Filter (Visione 2: Scelta Stato da esaminare)
  const countrySelect = document.getElementById('countryFilter');
  if (countrySelect) {
    countrySelect.innerHTML = `<option value="">${_t('all_countries_world')}</option>`;

    const cCol = state.columns.country;
    let dataCountries = [];
    if (cCol) {
      dataCountries = [...new Set(state.excelData.map(r => r[cCol]).filter(Boolean).map(c => String(c).trim().toUpperCase()))].sort();
    }

    // Add countries from Excel first (keep internal value unchanged for GeoJSON/filtering!)
    if (dataCountries.length > 0) {
      const optGroupData = document.createElement('optgroup');
      optGroupData.label = _t('optgroup_data_countries');
      dataCountries.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        const icon = COUNTRY_FLAGS[c.toLowerCase()] || COUNTRY_FLAGS[normalizeStr(c)] || '📍';
        opt.textContent = `${icon} ${_tc(c)}`;
        if (state.countryFilter && c.toLowerCase() === state.countryFilter.toLowerCase()) {
          opt.selected = true;
        }
        optGroupData.appendChild(opt);
      });
      countrySelect.appendChild(optGroupData);
    }

    // Additional known major countries
    const standardCountries = [
      'BRASILE', 'ITALIA', 'ARGENTINA', 'CILE', 'PERU', 'FRANCIA', 'INGHILTERRA', 'SVIZZERA',
      'GERMANIA', 'SPAGNA', 'PORTOGALLO', 'STATI UNITI', 'PAESI BASSI', 'BELGIO', 'AUSTRIA',
      'CANADA', 'AUSTRALIA', 'GIAPPONE', 'CINA', 'URUGUAY'
    ];
    const otherCountries = standardCountries.filter(c => !dataCountries.includes(c)).sort();
    if (otherCountries.length > 0) {
      const optGroupOther = document.createElement('optgroup');
      optGroupOther.label = _t('optgroup_other_countries');
      otherCountries.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        const icon = COUNTRY_FLAGS[c.toLowerCase()] || COUNTRY_FLAGS[normalizeStr(c)] || '📍';
        opt.textContent = `${icon} ${_tc(c)}`;
        if (state.countryFilter && c.toLowerCase() === state.countryFilter.toLowerCase()) {
          opt.selected = true;
        }
        optGroupOther.appendChild(opt);
      });
      countrySelect.appendChild(optGroupOther);
    }
  }

  // Sync Level Tabs active class
  document.querySelectorAll('.level-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.level === state.activeLevel);
  });

  updateRegionFilter();
}

function updateRegionFilter() {
  const regionSelect = document.getElementById('regionFilter');
  if (!regionSelect) return;
  regionSelect.innerHTML = `<option value="">${_t('all_regions')}</option>`;

  const rCol = state.columns.region;
  const cCol = state.columns.country;
  if (!rCol) return;

  let filtered = state.excelData;
  if (state.countryFilter && cCol) {
    const fNorm = normalizeStr(state.countryFilter);
    filtered = filtered.filter(r => {
      const v = normalizeStr(r[cCol]);
      return v === fNorm || v.includes(fNorm) || fNorm.includes(v);
    });
  }

  const rawRegions = filtered.map(r => (r[rCol] && String(r[rCol]).trim() ? String(r[rCol]).trim() : 'Non indicato'));
  const uniqueRegions = [...new Set(rawRegions)].sort((a, b) => {
    if (a === 'Non indicato') return 1;
    if (b === 'Non indicato') return -1;
    return a.localeCompare(b);
  });

  uniqueRegions.forEach(r => {
    const opt = document.createElement('option');
    opt.value = r;
    let disp = r;
    if (r !== 'Non indicato') {
      disp = BRAZIL_STATE_ALIASES[normalizeStr(r)] || r;
    } else {
      disp = '❓ Non indicato';
    }
    opt.textContent = disp;
    if (state.regionFilter && String(r) === String(state.regionFilter)) opt.selected = true;
    regionSelect.appendChild(opt);
  });
}

// Filter rows by Hotel, Period, Country and Region
function getFilteredRows() {
  const hCol = state.columns.hotel || Object.keys(state.excelData[0] || {}).find(k => /hotel|struttura|albergo|resort/i.test(k));
  const yCol = state.columns.year || Object.keys(state.excelData[0] || {}).find(k => /anno|year/i.test(k));
  const moCol = state.columns.month || Object.keys(state.excelData[0] || {}).find(k => /mese|month/i.test(k));
  const cCol = state.columns.country || Object.keys(state.excelData[0] || {}).find(k => /^paese$|^country$|^nazione$/i.test(k)) || Object.keys(state.excelData[0] || {}).find(k => /paese|country|nazione/i.test(k));
  const rCol = state.columns.region || Object.keys(state.excelData[0] || {}).find(k => /regione|region|estado/i.test(k));

  const targetCountry = state.countryFilter ? String(state.countryFilter).trim() : '';

  return state.excelData.filter(r => {
    // Hotel filter (exact case-insensitive match)
    if (state.hotelFilter && hCol) {
      const hVal = String(r[hCol] || '').trim().toLowerCase();
      const fVal = state.hotelFilter.trim().toLowerCase();
      if (hVal !== fVal) return false;
    }
    // Year filter
    if (state.yearFilter && yCol && String(r[yCol]) !== String(state.yearFilter)) return false;
    // Month filter
    if (state.monthFilter && moCol && String(r[moCol]) !== String(state.monthFilter)) return false;
    
    // Country filter (applied when user selects a specific country or is in region/province view)
    if (targetCountry && targetCountry !== 'TUTTI' && targetCountry !== '' && cCol) {
      const cVal = r[cCol];
      if (!cVal && targetCountry !== 'Non indicato') return false;
      if (cVal) {
        const normTarget = normalizeCountryName(targetCountry);
        const normRow = normalizeCountryName(cVal);
        if (normTarget !== normRow) return false;
      }
    }
    // Region filter
    if (state.regionFilter && rCol) {
      const rVal = (r[rCol] && String(r[rCol]).trim()) ? String(r[rCol]).trim() : 'Non indicato';
      if (rVal !== state.regionFilter) return false;
    }
    return true;
  });
}

// Helper: return the country with the most guests in excelData (fallback 'BRASILE')
function getTopCountryInData() {
  const cCol = state.columns.country;
  if (!cCol || !state.excelData || state.excelData.length === 0) return 'BRASILE';
  const mCol = state.columns.all.find(c => /clienti|ospiti|presenze/i.test(c)) || state.activeMetric;
  const totals = {};
  state.excelData.forEach(r => {
    const c = r[cCol] ? String(r[cCol]).trim().toUpperCase() : '';
    if (!c) return;
    const v = Number(r[mCol]) || 1;
    totals[c] = (totals[c] || 0) + v;
  });
  let best = 'BRASILE';
  let bestVal = -1;
  Object.entries(totals).forEach(([c, v]) => {
    if (v > bestVal) { bestVal = v; best = c; }
  });
  return best;
}

// Aggregate Data based on active Filters and Level
function getAggregatedData() {
  const level = state.activeLevel;
  const cCol = state.columns.country;
  const rCol = state.columns.region;
  const pCol = state.columns.province;
  const mCol = state.activeMetric;
  const aggType = state.activeAgg;

  // When drilling down to region or province, ensure a country is selected
  if ((level === 'region' || level === 'province') && !state.countryFilter) {
    state.countryFilter = getTopCountryInData();
    const cSelect = document.getElementById('countryFilter');
    if (cSelect) cSelect.value = state.countryFilter;
    updateRegionFilter();
  }

  const rows = getFilteredRows();

  // Identify client / guest column
  const clientCol = state.columns.all.find(c => /clienti|ospiti|presenze|pernottamenti|vendite/i.test(c)) || mCol;

  // Calculate total hotel guests in filtered slice (adapts strictly to World vs Single Country!)
  let totalHotelGuests = 0;
  rows.forEach(r => {
    const v = r[clientCol];
    if (typeof v === 'number') totalHotelGuests += v;
    else if (v) {
      const parsed = parseFloat(String(v).replace(',', '.'));
      if (!isNaN(parsed)) totalHotelGuests += parsed;
    }
  });

  const groups = {};

  rows.forEach(r => {
    let key = '';
    if (level === 'country' && !state.countryFilter) {
      key = (cCol && r[cCol] && String(r[cCol]).trim()) ? String(r[cCol]).trim() : 'Non indicato';
    } else if (level === 'region' || (level === 'country' && state.countryFilter)) {
      key = (rCol && r[rCol] && String(r[rCol]).trim()) ? String(r[rCol]).trim() : 'Non indicato';
    } else if (level === 'province') {
      key = (pCol && r[pCol] && String(r[pCol]).trim()) ? String(r[pCol]).trim() : 'Non indicato';
    }

    if (!key) {
      key = 'Non indicato';
    }

    let val = 1;
    if (mCol && r[mCol] !== undefined && r[mCol] !== null) {
      const rawV = r[mCol];
      if (typeof rawV === 'number') val = rawV;
      else {
        const parsed = parseFloat(String(rawV).replace(',', '.').replace('%', ''));
        val = isNaN(parsed) ? 0 : parsed;
      }
    }

    let guestVal = 0;
    if (clientCol && r[clientCol] !== undefined && r[clientCol] !== null) {
      const rawG = r[clientCol];
      if (typeof rawG === 'number') guestVal = rawG;
      else {
        const parsedG = parseFloat(String(rawG).replace(',', '.'));
        guestVal = isNaN(parsedG) ? 0 : parsedG;
      }
    }

    if (!groups[key]) {
      groups[key] = {
        name: key,
        values: [],
        guests: 0,
        count: 0,
        rows: []
      };
    }

    groups[key].values.push(val);
    groups[key].guests += guestVal;
    groups[key].count += 1;
    groups[key].rows.push(r);
  });

  const results = {};
  let overallSum = 0;
  let allAggVals = [];
  let topArea = null;
  let maxAreaGuests = -1;

  Object.entries(groups).forEach(([name, g]) => {
    let calculated = 0;
    if (aggType === 'sum') {
      calculated = g.values.reduce((a, b) => a + b, 0);
    } else if (aggType === 'avg') {
      calculated = g.values.reduce((a, b) => a + b, 0) / (g.values.length || 1);
    } else if (aggType === 'max') {
      calculated = Math.max(...g.values);
    } else if (aggType === 'min') {
      calculated = Math.min(...g.values);
    } else if (aggType === 'count') {
      calculated = g.count;
    }

    // Share percentage calculated strictly relative to totalHotelGuests for this scope
    const sharePct = totalHotelGuests > 0 ? ((g.guests / totalHotelGuests) * 100) : 0;

    results[name] = {
      name,
      value: calculated,
      guests: g.guests,
      pct: sharePct,
      count: g.count,
      rows: g.rows
    };

    if (g.guests > maxAreaGuests) {
      maxAreaGuests = g.guests;
      topArea = { name, guests: g.guests, pct: sharePct };
    }

    overallSum += calculated;
    allAggVals.push(calculated);
  });

  const minVal = allAggVals.length > 0 ? Math.min(...allAggVals) : 0;
  const maxVal = allAggVals.length > 0 ? Math.max(...allAggVals) : 0;
  const avgVal = allAggVals.length > 0 ? (overallSum / allAggVals.length) : 0;

  return {
    items: results,
    total: overallSum,
    totalGuests: totalHotelGuests,
    topArea: topArea,
    count: allAggVals.length,
    min: minVal,
    max: maxVal,
    avg: avgVal
  };
}

// Get Color from Value & Palette
function getColor(val, min, max, paletteName) {
  if (val === undefined || val === null) return '#e2e8f0';
  const colors = PALETTES[paletteName] || PALETTES.blue;
  if (min === max) return colors[Math.floor(colors.length / 2)];

  let ratio = (val - min) / (max - min);
  ratio = Math.max(0, Math.min(1, ratio));

  const idx = Math.min(colors.length - 1, Math.floor(ratio * colors.length));
  return colors[idx];
}

// Match GeoJSON Feature with Data Key
function findFeatureData(feature, aggregated, level) {
  if (!feature || !aggregated || !aggregated.items) return null;
  const props = feature.properties || {};
  const normKeys = Object.keys(aggregated.items)
    .filter(k => k && k !== 'Non indicato' && normalizeStr(k).length > 0)
    .map(k => ({
      original: k,
      normalized: normalizeStr(k)
    }));

  if (normKeys.length === 0) return null;

  if (level === 'country') {
    const fName = props.name || props.NAME || props.ADMIN || '';
    const iso2 = props['ISO3166-1-Alpha-2'] || props.ISO_A2 || '';
    const iso3 = props['ISO3166-1-Alpha-3'] || props.ISO_A3 || '';

    const normF = normalizeStr(fName);
    const normIso2 = normalizeStr(iso2);
    const normIso3 = normalizeStr(iso3);

    for (let k of normKeys) {
      if ((normF && k.normalized === normF) || (normIso2 && k.normalized === normIso2) || (normIso3 && k.normalized === normIso3)) {
        return aggregated.items[k.original];
      }
      const alias = COUNTRY_ALIASES[k.original.toLowerCase()] || COUNTRY_ALIASES[k.normalized];
      if (alias) {
        const normAlias = normalizeStr(alias);
        if ((normF && normAlias === normF) || (normIso2 && normAlias === normIso2) || (normIso3 && normAlias === normIso3)) {
          return aggregated.items[k.original];
        }
      }
    }
  } else if (level === 'region') {
    const regName = props.reg_name || props.name || props.NAME || props.Estado || props.STATE_NAME || '';
    const sigla = props.SIGLA || props.PK_sigla || props.prov_acr || '';
    const normReg = normalizeStr(regName);
    const normSigla = normalizeStr(sigla);

    if (!normReg && !normSigla) return null;

    // Pass 1: exact normalized match or alias / city lookup match across ALL keys
    for (let k of normKeys) {
      if ((normReg && k.normalized === normReg) || (normSigla && k.normalized === normSigla)) {
        return aggregated.items[k.original];
      }
      // Brazil Aliases
      const brMapped = BRAZIL_STATE_ALIASES[k.normalized] || BRAZIL_STATE_ALIASES[k.original.toLowerCase()];
      if (brMapped) {
        const normBr = normalizeStr(brMapped);
        if ((normReg && normBr === normReg) || (normSigla && normBr === normSigla)) {
          return aggregated.items[k.original];
        }
      }
      // City lookup mapping (e.g. Natal -> Rio Grande do Norte)
      const cityMatch = (typeof CITY_LOOKUP !== 'undefined') ? CITY_LOOKUP[k.normalized] : null;
      if (cityMatch) {
        const matchReg = normalizeStr(cityMatch.region);
        if ((normReg && matchReg === normReg) || (normSigla && matchReg === normSigla)) {
          return aggregated.items[k.original];
        }
      }
    }
    // Pass 2: safe substring match only if Pass 1 found nothing
    for (let k of normKeys) {
      if (normReg.length >= 6 && k.normalized.length >= 6 && (normReg.includes(k.normalized) || k.normalized.includes(normReg))) {
        return aggregated.items[k.original];
      }
    }
  } else if (level === 'province') {
    const provName = props.prov_name || props.name || props.NAME || props.Estado || props.STATE_NAME || '';
    const provAcr = props.prov_acr || props.SIGLA || props.PK_sigla || props.postal || '';
    const normProv = normalizeStr(provName);
    const normAcr = normalizeStr(provAcr);

    if (!normProv && !normAcr) return null;

    // Pass 1: exact normalized match or alias / code / city lookup match across ALL keys
    for (let k of normKeys) {
      if ((normProv && k.normalized === normProv) || (normAcr && k.normalized === normAcr)) {
        return aggregated.items[k.original];
      }
      const mappedFromCode = (typeof IT_PROV_CODES !== 'undefined') ? IT_PROV_CODES[k.original.toUpperCase()] : null;
      if (mappedFromCode && normProv && normalizeStr(mappedFromCode) === normProv) {
        return aggregated.items[k.original];
      }
      // Brazil State fallback
      const brMapped = BRAZIL_STATE_ALIASES[k.normalized] || BRAZIL_STATE_ALIASES[k.original.toLowerCase()];
      if (brMapped) {
        const normBr = normalizeStr(brMapped);
        if ((normProv && normBr === normProv) || (normAcr && normBr === normAcr)) {
          return aggregated.items[k.original];
        }
      }
      // City lookup mapping (e.g. Natal, Belo Horizonte, San Paolo)
      const cityMatch = (typeof CITY_LOOKUP !== 'undefined') ? CITY_LOOKUP[k.normalized] : null;
      if (cityMatch) {
        const matchState = normalizeStr(cityMatch.region);
        const matchProv = normalizeStr(cityMatch.province);
        if ((normProv && (matchState === normProv || matchProv === normProv)) || (normAcr && matchState === normAcr)) {
          return aggregated.items[k.original];
        }
      }
    }
    // Pass 2: safe substring match only if Pass 1 found nothing
    for (let k of normKeys) {
      if (normProv.length >= 6 && k.normalized.length >= 6 && (normProv.includes(k.normalized) || k.normalized.includes(normProv))) {
        return aggregated.items[k.original];
      }
    }
  }

  return null;
}

// Render Map Layers
function renderMap(aggregated) {
  if (state.maskLayer) {
    state.map.removeLayer(state.maskLayer);
    state.maskLayer = null;
  }
  if (state.geoJsonLayer) {
    state.map.removeLayer(state.geoJsonLayer);
    state.geoJsonLayer = null;
  }
  if (state.regionBorderLayer) {
    state.map.removeLayer(state.regionBorderLayer);
    state.regionBorderLayer = null;
  }
  if (state.countryPerimeterLayer) {
    state.map.removeLayer(state.countryPerimeterLayer);
    state.countryPerimeterLayer = null;
  }

  const showPermanentLabels = document.getElementById('chkPermanentLabels') ? document.getElementById('chkPermanentLabels').checked : true;
  const showRegionBorder = document.getElementById('chkRegionBorder') ? document.getElementById('chkRegionBorder').checked : true;
  const showSpotlightFlou = document.getElementById('chkSpotlightFlou') ? document.getElementById('chkSpotlightFlou').checked : true;

  const level = state.activeLevel;
  const selectedFeature = getSelectedCountryFeature();

  // Detect which GeoJSON dataset to use for features
  let geoDataToUse = null;
  let activeCountry = 'world';
  const cTarget = (state.countryFilter || '').toLowerCase();

  if (cTarget.includes('bra') || cTarget.includes('brasil')) {
    activeCountry = 'brazil';
  } else if (cTarget.includes('usa') || cTarget.includes('unit') || cTarget.includes('stati unit')) {
    activeCountry = 'usa';
  } else if (cTarget.includes('ita') || cTarget.includes('ital')) {
    activeCountry = 'italy';
  }

  if (level === 'country' && !state.countryFilter) {
    // WORLD VIEW: Full world map
    geoDataToUse = state.geoData.world;
  } else if (level === 'region' || (level === 'country' && state.countryFilter)) {
    if (activeCountry === 'brazil') {
      geoDataToUse = state.geoData.brazilStates;
    } else if (activeCountry === 'usa') {
      geoDataToUse = state.geoData.usaStates;
    } else if (activeCountry === 'italy') {
      geoDataToUse = state.geoData.italyRegions;
    } else if (selectedFeature) {
      geoDataToUse = { type: 'FeatureCollection', features: [selectedFeature] };
    } else {
      geoDataToUse = state.geoData.world;
    }
  } else if (level === 'province') {
    if (activeCountry === 'brazil') {
      geoDataToUse = state.geoData.brazilStates;
    } else if (activeCountry === 'italy') {
      geoDataToUse = state.geoData.italyProvinces;
    } else if (selectedFeature) {
      geoDataToUse = { type: 'FeatureCollection', features: [selectedFeature] };
    } else {
      geoDataToUse = state.geoData.world;
    }
  }

  if (!geoDataToUse) {
    console.warn('Dataset GeoJSON non disponibile per il livello:', level);
    return;
  }

  // 1. If a Country is selected and Spotlight Flou is enabled -> Render Flou Mask covering all surrounding world
  if (state.countryFilter && showSpotlightFlou && selectedFeature) {
    const maskGeo = createSpotlightMask(selectedFeature);
    if (maskGeo) {
      state.maskLayer = L.geoJSON(maskGeo, {
        style: {
          fillColor: '#0f172a',
          fillOpacity: 0.58,
          weight: 0,
          color: 'transparent',
          interactive: false,
          className: 'map-spotlight-mask'
        }
      }).addTo(state.map);
    }
  }

  // 2. Homogeneous, elegant border styling for all countries across the map
  let bColor = '#64748b'; // Contorno omogeneo per tutti gli Stati
  let bWidth = 0.8;

  if (level === 'country' && !state.countryFilter) {
    bColor = '#64748b'; // Omogeneo pulito per la panoramica mondiale
    bWidth = 0.8;
  } else if (level === 'region' || (level === 'country' && state.countryFilter)) {
    bColor = '#2563eb'; // Blu per regioni interne
    bWidth = 0.9;
  } else if (level === 'province') {
    bColor = '#94a3b8'; // Grigio per province
    bWidth = 0.6;
  }

  // 3. Render Main GeoJSON Features Layer (Foreground)
  const matchLevel = (level === 'country' && state.countryFilter) ? 'region' : level;
  state.geoJsonLayer = L.geoJSON(geoDataToUse, {
    style: feature => {
      const dataItem = findFeatureData(feature, aggregated, matchLevel);
      const hasData = dataItem !== null && dataItem.value !== undefined;
      const fillColor = hasData ? getColor(dataItem.value, aggregated.min, aggregated.max, state.activePalette) : '#f8fafc';
      
      return {
        fillColor: fillColor,
        weight: bWidth,
        opacity: 1,
        color: bColor,
        fillOpacity: hasData ? 0.92 : ((level === 'country' && !state.countryFilter) ? 0.35 : 0.45)
      };
    },
    onEachFeature: (feature, layer) => {
      const props = feature.properties || {};
      const name = props.prov_name || props.reg_name || props.name || props.NAME || props.Estado || 'Area';
      const dataItem = findFeatureData(feature, aggregated, matchLevel);

      // MultiPolygon centering: calculate center on the largest polygon (mainland)
      if (feature.geometry && feature.geometry.type === 'MultiPolygon') {
        const coords = feature.geometry.coordinates;
        if (coords && coords.length > 0) {
          let largestPoly = coords[0];
          let maxPts = (coords[0] && coords[0][0]) ? coords[0][0].length : 0;
          for (let i = 1; i < coords.length; i++) {
            const pts = (coords[i] && coords[i][0]) ? coords[i][0].length : 0;
            if (pts > maxPts) {
              maxPts = pts;
              largestPoly = coords[i];
            }
          }
          if (largestPoly && largestPoly[0]) {
            let sumLat = 0, sumLng = 0, ptCount = 0;
            largestPoly[0].forEach(pt => {
              sumLng += pt[0];
              sumLat += pt[1];
              ptCount++;
            });
            if (ptCount > 0) {
              const centerLatLng = L.latLng(sumLat / ptCount, sumLng / ptCount);
              layer.getCenter = () => centerLatLng;
            }
          }
        }
      }

      // Determine flag HTML
      let flagHtml = '';
      const isCountryLevel = (level === 'country') || !state.countryFilter || (activeCountry === 'world');
      if (isCountryLevel) {
        let countryKey = name;
        const isoProp = props['ISO3166-1-Alpha-2'];
        if (isoProp && isoProp !== '-99') {
          countryKey = isoProp;
        } else if (props.name && props.name !== '-99') {
          countryKey = props.name;
        } else if (dataItem && dataItem.name) {
          countryKey = dataItem.name;
        }
        flagHtml = getCountryFlagHtml(countryKey, { className: 'map-label-flag' });
      }

      // Tooltip / Label formatting
      const dispMapName = isCountryLevel ? _tc(name) : name;
      if (showPermanentLabels) {
        let labelHtml = `<div class="map-label-box"><div class="map-label-header">${flagHtml}<span class="map-label-country-name">${dispMapName}</span></div>`;
        if (dataItem) {
          if (dataItem.guests > 0) {
            labelHtml += `<span class="map-label-val">${formatNumber(dataItem.guests)} ${_t('guests')} (${dataItem.pct.toFixed(1)}%)</span>`;
          } else {
            labelHtml += `<span class="map-label-val">${formatNumber(dataItem.value)}</span>`;
          }
        }
        labelHtml += `</div>`;

        layer.bindTooltip(labelHtml, {
          permanent: Boolean(dataItem && (dataItem.guests > 0 || dataItem.value > 0)),
          direction: 'center',
          className: dataItem ? 'map-label-permanent map-label-highlight' : 'map-label-permanent'
        });
      } else if (dataItem) {
        let labelText = `<div style="display:flex; align-items:center; gap:6px; margin-bottom:4px;">${flagHtml}<strong>${dispMapName}</strong></div>${_t('hotel_guests')}: <b>${formatNumber(dataItem.guests)}</b> (${_t('share')}: <b>${dataItem.pct.toFixed(1)}%</b>)<br><span style="font-size:0.75rem;opacity:0.8">${_t('rows_in_period')}: ${formatNumber(dataItem.count)}</span>`;
        layer.bindTooltip(labelText, { sticky: true, className: 'leaflet-tooltip-custom' });
      }

      // Hover Effects
      layer.on({
        mouseover: e => {
          const l = e.target;
          l.setStyle({
            weight: bWidth + 0.8,
            color: '#0f172a',
            fillOpacity: 0.98
          });
          if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
            l.bringToFront();
          }
        },
        mouseout: e => {
          state.geoJsonLayer.resetStyle(e.target);
        },
        click: e => {
          if (level === 'country' && !state.countryFilter) {
            // Click country on world map to drill down and trigger spotlight focus
            const featureCountryName = props.name || props.NAME || props.ADMIN || name;
            
            // Match with excel country key
            let matchedKey = null;
            for (let k of Object.keys(aggregated.items)) {
              if (k === 'Non indicato') continue;
              const kNorm = normalizeStr(k);
              const alias = COUNTRY_ALIASES[k.toLowerCase()] || COUNTRY_ALIASES[kNorm];
              if (normalizeStr(featureCountryName) === kNorm || (alias && normalizeStr(alias) === normalizeStr(featureCountryName))) {
                matchedKey = k;
                break;
              }
            }
            if (!matchedKey) {
              matchedKey = featureCountryName.toUpperCase();
            }

            state.countryFilter = matchedKey;
            state.activeLevel = 'region';
            
            // Sync UI controls
            document.querySelectorAll('.level-tab').forEach(t => {
              t.classList.toggle('active', t.dataset.level === 'region');
            });
            const cSelect = document.getElementById('countryFilter');
            if (cSelect) {
              cSelect.value = state.countryFilter;
            }
            updateRegionFilter();
            renderAll();
          } else {
            state.map.fitBounds(layer.getBounds(), { padding: [20, 20] });
          }
        }
      });
    }
  }).addTo(state.map);

  // 4. Overlay REGIONAL Borders in BLUE if at Province level
  if (level === 'province' && showRegionBorder) {
    const regGeo = activeCountry === 'brazil' ? state.geoData.brazilStates : (activeCountry === 'italy' ? state.geoData.italyRegions : null);
    if (regGeo) {
      state.regionBorderLayer = L.geoJSON(regGeo, {
        style: {
          color: '#2563eb', // BLU REGIONI
          weight: 1.1,
          opacity: 1,
          fill: false,
          interactive: false
        }
      }).addTo(state.map);
    }
  }

  // 5. Highlight Outer Perimeter of Selected Country in Foreground (Crisp highlighted perimeter with elevation)
  if (state.countryFilter && selectedFeature) {
    state.countryPerimeterLayer = L.geoJSON(selectedFeature, {
      style: {
        color: '#1e3a8a', // ELEGANT NAVY BLUE HIGHLIGHT
        weight: 2.2,
        opacity: 1,
        fill: false,
        interactive: false,
        className: 'selected-country-perimeter'
      }
    }).addTo(state.map);
  }

  // Adjust View & Zoom
  if (level === 'country' && !state.countryFilter) {
    state.map.setView([-15.0, -55.0], 4);
  } else if (state.geoJsonLayer.getBounds().isValid()) {
    state.map.fitBounds(state.geoJsonLayer.getBounds(), { padding: [30, 30], maxZoom: level === 'province' ? 8 : 6 });
  }
}

// Update Floating Summary Panel (Prospetto Hotel & Provenienze)
function updateSummaryPanel(aggregated) {
  // 1. Hotel Name Badge
  const hotelBadge = document.getElementById('summaryHotelBadge');
  if (hotelBadge) {
    const iconHtml = '<img src="Loghi/Sombra marca nova sfondo trasparente senza testo.png" class="summary-badge-logo" alt="Sombra">';
    if (!state.hotelFilter || state.hotelFilter === '' || /tutti/i.test(state.hotelFilter)) {
      const gn = _groupName();
      hotelBadge.innerHTML = `${iconHtml} <span>${gn}</span>`;
      hotelBadge.title = _t('all_structures');
    } else {
      const hClean = state.hotelFilter.replace(/^🏨\s*/, '');
      hotelBadge.innerHTML = `${iconHtml} <span>${hClean}</span>`;
      hotelBadge.title = hClean;
    }
  }

  // 2. Period Badge
  const periodBadge = document.getElementById('summaryPeriodBadge');
  if (periodBadge) {
    if (state.yearFilter && state.monthFilter) {
      const mName = _mn(state.monthFilter, false) || _t('month_label', { m: state.monthFilter });
      periodBadge.textContent = `📅 ${mName} ${state.yearFilter}`;
    } else if (state.yearFilter) {
      periodBadge.textContent = `📅 ${_t('year_prefix', { year: state.yearFilter })}`;
    } else if (state.monthFilter) {
      const mName = _mn(state.monthFilter, false) || _t('month_label', { m: state.monthFilter });
      periodBadge.textContent = `📅 ${_t('all_years_month', { month: mName })}`;
    } else {
      periodBadge.textContent = `📅 ${_t('all_period')}`;
    }
  }

  // 3. Card Title / Context
  const titleEl = document.getElementById('summaryCardTitle');
  if (titleEl) {
    if (!state.countryFilter) {
      titleEl.innerHTML = _t('summary_world');
    } else if (state.activeLevel === 'province') {
      const cLabel = _tc(state.countryFilter);
      const flag = getCountryFlagHtml(state.countryFilter);
      titleEl.innerHTML = `${flag} ${_t('summary_provinces', { country: cLabel })}`;
    } else {
      const cLabel = _tc(state.countryFilter);
      const flag = getCountryFlagHtml(state.countryFilter);
      titleEl.innerHTML = `${flag} ${_t('summary_regions', { country: cLabel })}`;
    }
  }

  // 4. Populate Items List
  const listEl = document.getElementById('summaryItemsList');
  if (listEl) {
    listEl.innerHTML = '';
    
    // Sort items by guest count descending
    const sortedItems = Object.values(aggregated.items || {}).sort((a, b) => b.guests - a.guests);

    if (sortedItems.length === 0) {
      listEl.innerHTML = `<div style="font-size:0.75rem; color:#94a3b8; text-align:center; padding:8px;">${_t('no_data_filter')}</div>`;
    } else {
      sortedItems.forEach(item => {
        const row = document.createElement('div');
        row.className = 'summary-row';

        let flagHtml = '';
        let displayName = item.name;

        if (item.name === 'Non indicato') {
          flagHtml = '<span class="summary-flag-emoji">❓</span>';
          displayName = _t('not_specified');
        } else if (!state.countryFilter) {
          flagHtml = getCountryFlagHtml(item.name, { className: 'summary-country-flag' });
          displayName = _tc(item.name);
        } else if (state.activeLevel === 'province') {
          flagHtml = '<span class="summary-flag-emoji">📍</span>';
        } else {
          // Regional view
          flagHtml = '<span class="summary-flag-emoji">🏛️</span>';
          const brAlias = BRAZIL_STATE_ALIASES[normalizeStr(item.name)];
          if (brAlias) {
            displayName = brAlias;
          }
        }

        row.innerHTML = `
          <span class="summary-area-name" title="${displayName}">${flagHtml}<span class="area-title-text">${displayName}</span></span>
          <div class="summary-data-right">
            <span class="summary-guests-badge">${formatNumber(item.guests)}</span>
            <span class="summary-pct-badge">${item.pct.toFixed(1)}%</span>
          </div>
        `;
        listEl.appendChild(row);
      });
    }
  }

  // 5. Total Guests (Adapts strictly to Mondo or single Country)
  const totalEl = document.getElementById('summaryTotalGuests');
  if (totalEl) {
    const scopeLabel = state.countryFilter ? _tc(state.countryFilter) : _t('world');
    totalEl.textContent = _t('total_guests_scope', { n: formatNumber(aggregated.totalGuests), scope: scopeLabel });
  }
}

// Update KPI Summary Cards
function updateKPIs(aggregated) {
  document.getElementById('kpiTotal').textContent = `${formatNumber(aggregated.totalGuests)} ${_t('guests')}`;
  
  const topAreaEl = document.getElementById('kpiTopArea');
  if (topAreaEl) {
    if (aggregated.topArea) {
      let dispTop = aggregated.topArea.name;
      if (dispTop === 'Non indicato') {
        dispTop = _t('not_specified');
      } else if (!state.countryFilter) {
        dispTop = _tc(dispTop);
      } else {
        dispTop = BRAZIL_STATE_ALIASES[normalizeStr(aggregated.topArea.name)] || aggregated.topArea.name;
      }
      topAreaEl.textContent = `${dispTop} (${formatNumber(aggregated.topArea.guests)} · ${aggregated.topArea.pct.toFixed(1)}%)`;
      topAreaEl.title = `${dispTop}: ${formatNumber(aggregated.topArea.guests)} (${aggregated.topArea.pct.toFixed(1)}%)`;
    } else {
      topAreaEl.textContent = '-';
    }
  }

  document.getElementById('kpiCount').textContent = _t('areas_with_guests', { n: formatNumber(aggregated.count) });
  document.getElementById('kpiAvg').textContent = `${formatNumber(aggregated.avg)} ${state.activeMetric === '%' ? '%' : _t('guests_per_area')}`;
}

// Update Data Table
function updateDataTable() {
  const headerRow = document.getElementById('tableHeaderRow');
  const tbody = document.getElementById('tableBody');
  if (!headerRow || !tbody) return;
  const filterInput = document.getElementById('tableFilter');
  const filterVal = (filterInput ? filterInput.value : '').toLowerCase();

  headerRow.innerHTML = '';
  tbody.innerHTML = '';

  if (!state.columns.all || state.columns.all.length === 0) return;

  state.columns.all.forEach(c => {
    const th = document.createElement('th');
    th.textContent = c;
    headerRow.appendChild(th);
  });

  let filtered = getFilteredRows();

  // Text search
  if (filterVal) {
    filtered = filtered.filter(row => {
      return Object.values(row).some(v => v !== null && String(v).toLowerCase().includes(filterVal));
    });
  }

  const rowCountEl = document.getElementById('tableRowCount');
  if (rowCountEl) rowCountEl.textContent = filtered.length;

  const cCol = state.columns.country;
  const rCol = state.columns.region;
  const pCol = state.columns.province;

  filtered.slice(0, 300).forEach(r => {
    const tr = document.createElement('tr');
    state.columns.all.forEach(c => {
      const td = document.createElement('td');
      let val = r[c];
      const isGeoDim = (c === cCol || c === rCol || c === pCol || /paese|stato|country|regione|region|provincia|citta/i.test(c));

      if (val !== null && val !== undefined && String(val).trim() !== '') {
        if (c === '%' || /quota|percentuale/i.test(c)) {
          const num = typeof val === 'number' ? val : parseFloat(val);
          if (!isNaN(num)) {
            val = (num <= 1 ? (num * 100).toFixed(1) : num.toFixed(1)) + '%';
          }
        } else if (c === 'MESE' && MONTH_NAMES[val]) {
          val = `${MONTH_NAMES[val]} (${val})`;
        } else if (typeof val === 'number') {
          val = val.toLocaleString('it-IT');
        }
        td.textContent = String(val);
      } else {
        if (isGeoDim) {
          td.innerHTML = '<span class="text-muted-italic">Non indicato</span>';
        } else {
          td.textContent = '-';
        }
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
}

// Export Map directly into Excel
async function exportMapToExcel() {
  if (!window.hasUserPermission('edit')) {
    showToast(_t('users.no_edit_perm'));
    return;
  }
  showLoading('Cattura mappa ad alta risoluzione e inserimento in Excel...');
  try {
    const mapEl = document.getElementById('map');
    const canvas = await html2canvas(mapEl, {
      useCORS: true,
      allowTaint: false,
      logging: false,
      scale: 2
    });
    const imgBase64 = canvas.toDataURL('image/png');

    const currentSheet = state.currentSheet || (document.getElementById('sheetSelector') ? document.getElementById('sheetSelector').value : 'Tutti i 4 Hotel');

    const resp = await fetch('/api/export-excel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_base64: imgBase64,
        sheet: currentSheet
      })
    });

    const result = await resp.json();
    hideLoading();

    if (result.success) {
      showToast(result.message || 'Mappa inserita con successo nel file Excel!');
    } else {
      alert(result.error || 'Errore durante l\'inserimento della mappa in Excel.');
    }
  } catch (err) {
    hideLoading();
    console.error('Errore export Excel:', err);
    alert('Errore durante la cattura della mappa: ' + (err.message || err));
  }
}

// Show Toast Notification
function showToast(msg) {
  const toast = document.getElementById('toastNotification');
  document.getElementById('toastMessage').textContent = msg;
  toast.classList.remove('hidden');
  setTimeout(() => {
    toast.classList.add('hidden');
  }, 4500);
}

// Synchronize Hotel, Year, Month & Geo Chip UI across Map and Clienti views
function syncSharedFiltersUI() {
  const activeHotel = state.hotelFilter || '';
  const activeHotelLower = activeHotel.trim().toLowerCase();

  // Map hidden select
  const hotelSelect = document.getElementById('hotelFilter');
  if (hotelSelect) hotelSelect.value = activeHotel;

  // Map custom dropdown
  const hotelDropdownSelected = document.getElementById('hotelDropdownSelected');
  if (hotelDropdownSelected) {
    const logoImg = '<img src="Loghi/Sombra marca nova sfondo trasparente senza testo.png" class="hotel-opt-logo" alt="Sombra">';
    const label = activeHotel || _t('all_structures');
    hotelDropdownSelected.innerHTML = `${logoImg} <span>${label}</span>`;
  }
  const hotelDropdownMenu = document.getElementById('hotelDropdownMenu');
  if (hotelDropdownMenu) {
    hotelDropdownMenu.querySelectorAll('.hotel-dropdown-item').forEach(item => {
      const val = (item.dataset.value || '').trim().toLowerCase();
      item.classList.toggle('active', val === activeHotelLower);
    });
  }

  // Period selects (hidden map selects)
  ['yearFilter'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = state.yearFilter || '';
  });
  ['monthFilter'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = state.monthFilter || '';
  });

  // Refresh the always-visible 2-band Global Filter Dock (structure + period + geo chip)
  if (typeof window.renderGlobalFilterDock === 'function') {
    window.renderGlobalFilterDock();
  }

  updateMobileMapFilterSummary();
}

function updateMobileMapFilterSummary() {
  const txtEl = document.getElementById('mobileMapFilterText');
  if (!txtEl) return;
  const hotelLabel = state.hotelFilter || _t('all_structures_short');
  let periodLabel = _t('all_years');
  if (state.yearFilter && state.monthFilter) {
    const mName = typeof window.getMonthName === 'function' ? window.getMonthName(state.monthFilter, true) : state.monthFilter;
    periodLabel = `${mName} ${state.yearFilter}`;
  } else if (state.yearFilter) {
    periodLabel = _t('year_prefix', { year: state.yearFilter });
  } else if (state.monthFilter) {
    periodLabel = typeof window.getMonthName === 'function' ? window.getMonthName(state.monthFilter, false) : state.monthFilter;
  }
  txtEl.textContent = `${hotelLabel} · ${periodLabel}`;

  const btnTxt = document.getElementById('btnToggleMobileMapFiltersText');
  const panel = document.getElementById('mapControlsPanel');
  if (btnTxt && panel) {
    const isOpen = panel.classList.contains('mobile-filters-open');
    btnTxt.textContent = _t(isOpen ? 'nav.map_filters_close' : 'nav.map_filters_open');
  }
}

window.toggleMobileMapFilters = function() {
  const panel = document.getElementById('mapControlsPanel');
  const btn = document.getElementById('btnToggleMobileMapFilters');
  const btnTxt = document.getElementById('btnToggleMobileMapFiltersText');
  if (!panel) return;
  const isOpen = panel.classList.toggle('mobile-filters-open');
  if (btn) {
    btn.classList.toggle('active', isOpen);
    btn.setAttribute('aria-expanded', String(isOpen));
  }
  if (btnTxt) {
    btnTxt.textContent = _t(isOpen ? 'nav.map_filters_close' : 'nav.map_filters_open');
  }
  triggerLayoutReflow();
};

// Main Render Function
function renderAll() {
  syncSharedFiltersUI();
  const aggregated = getAggregatedData();
  renderMap(aggregated);
  updateSummaryPanel(aggregated);
  updateKPIs(aggregated);
  updateDataTable();

  // If channel modal is open, refresh its data in real time
  const channelModal = document.getElementById('channelModal');
  if (channelModal && !channelModal.classList.contains('hidden')) {
    renderChannelTable();
  }

  // Refresh active view
  if (state.activeView === 'view-clienti') {
    renderClientiView();
  } else if (state.activeView === 'view-canali') {
    renderCanaliPageView();
  } else if (state.activeView === 'view-database') {
    renderDatabaseView();
  }
}

// Channel / Booking Source Modal Functions
function openChannelModal() {
  const modal = document.getElementById('channelModal');
  if (modal) {
    modal.classList.remove('hidden');
    renderChannelTable();
  }
}

function closeChannelModal() {
  const modal = document.getElementById('channelModal');
  if (modal) {
    modal.classList.add('hidden');
  }
}

function getChannelBadgeClass(channel) {
  const ch = String(channel || '').toUpperCase();
  if (ch.includes('PRIVAT') || ch.includes('DIRET')) return 'badge-direct';
  if (ch.includes('BOOKING')) return 'badge-booking';
  if (ch.includes('EXPEDIA')) return 'badge-expedia';
  if (ch.includes('CVC')) return 'badge-cvc';
  if (ch.includes('AIRBNB')) return 'badge-airbnb';
  if (ch.includes('AGENZ') || ch.includes('AGENCY')) return 'badge-agency';
  return 'badge-other';
}

function getChannelIcon(channel) {
  const ch = String(channel || '').toUpperCase();
  if (ch.includes('PRIVAT') || ch.includes('DIRET')) return '👤';
  if (ch.includes('BOOKING')) return '🅱️';
  if (ch.includes('EXPEDIA')) return '🟡';
  if (ch.includes('CVC')) return '✈️';
  if (ch.includes('AIRBNB')) return '🏠';
  if (ch.includes('AGENZ') || ch.includes('AGENCY')) return '🏢';
  return '🏷️';
}

function renderChannelTable() {
  const tbody = document.getElementById('channelTableBody');
  if (!tbody) return;

  const hCol = state.columns.hotel;
  const yCol = state.columns.year;
  const mCol = state.columns.month;
  const cCol = state.columns.channel || Object.keys(state.excelData[0] || {}).find(k => /canali|prenotazione|preovenienza|provenienza|channel|fonte/i.test(k));
  const gCol = state.columns.metrics.find(m => /clienti|ospiti|presenze|totale/i.test(m)) || state.columns.metrics[0] || 'CLIENTI';

  // Filter records by active hotel and active period
  let filtered = state.excelData || [];
  if (state.hotelFilter && hCol) {
    const fVal = state.hotelFilter.trim().toLowerCase();
    filtered = filtered.filter(r => String(r[hCol] || '').trim().toLowerCase() === fVal);
  }
  if (state.yearFilter && yCol) {
    filtered = filtered.filter(r => String(r[yCol]) === String(state.yearFilter));
  }
  if (state.monthFilter && mCol) {
    filtered = filtered.filter(r => String(r[mCol]) === String(state.monthFilter));
  }

  // Group aggregates
  let directGuests = 0;
  let unspecGuests = 0;
  const agencyTotals = {};
  let agencySubtotal = 0;

  filtered.forEach(row => {
    let rawCh = cCol ? row[cCol] : null;
    if (!rawCh) {
      for (let k of Object.keys(row)) {
        if (/canali|prenotazione|preovenienza|provenienza|channel/i.test(k) && row[k]) {
          rawCh = row[k];
          break;
        }
      }
    }

    let val = 0;
    if (gCol && row[gCol] !== undefined && row[gCol] !== null) {
      const num = parseFloat(row[gCol]);
      val = isNaN(num) ? 1 : num;
    } else {
      val = 1;
    }

    const strCh = rawCh ? String(rawCh).trim().toUpperCase() : '';

    if (!strCh || strCh === '-' || strCh === 'NULL' || strCh === 'UNDEFINED' || strCh === 'NON SPECIFICATO') {
      unspecGuests += val;
    } else if (
      strCh.includes('PRIVAT') ||
      strCh.includes('DIRET') ||
      strCh.includes('DIRECT') ||
      strCh.includes('SITO') ||
      strCh.includes('WALK') ||
      strCh.includes('PARTICULAR') ||
      strCh.includes('MOTOR DE RESERVAS') ||
      strCh.includes('BALCÃO') ||
      strCh.includes('BALCAO')
    ) {
      directGuests += val;
    } else {
      // It's an Agency / OTA (Booking, Expedia, CVC, etc.)
      agencyTotals[strCh] = (agencyTotals[strCh] || 0) + val;
      agencySubtotal += val;
    }
  });

  const directSubtotal = directGuests + unspecGuests;
  const grandTotal = directSubtotal + agencySubtotal;

  // Sorted agencies list
  const sortedAgencies = Object.entries(agencyTotals).sort((a, b) => b[1] - a[1]);

  // Update KPI cards
  const totalEl = document.getElementById('channelTotalGuests');
  const directEl = document.getElementById('channelDirectGuests');
  const otaEl = document.getElementById('channelOtaGuests');
  const footerTotal = document.getElementById('channelFooterTotalGuests');
  const subtitleEl = document.getElementById('channelModalSubtitle');

  const directPct = grandTotal > 0 ? ((directSubtotal / grandTotal) * 100).toFixed(1) : '0.0';
  const otaPct = grandTotal > 0 ? ((agencySubtotal / grandTotal) * 100).toFixed(1) : '0.0';

  if (totalEl) totalEl.textContent = formatNumber(grandTotal);
  if (directEl) directEl.textContent = `${formatNumber(directSubtotal)} (${directPct}%)`;
  if (otaEl) otaEl.textContent = `${formatNumber(agencySubtotal)} (${otaPct}%)`;
  if (footerTotal) footerTotal.textContent = formatNumber(grandTotal);

  if (subtitleEl) {
    const hotelDesc = state.hotelFilter || _t('all_structures');
    const periodDesc = (state.yearFilter ? _t('year_prefix', { year: state.yearFilter }) : _t('all_years')) + (state.monthFilter ? ` - ${_mn(state.monthFilter, false) || state.monthFilter}` : '');
    subtitleEl.textContent = _t('canali.modal_sub', { hotel: hotelDesc, period: periodDesc });
  }

  tbody.innerHTML = '';

  if (grandTotal === 0) {
    tbody.innerHTML = `<tr><td colspan="3" style="text-align:center; color:#94a3b8; padding:20px;">${_t('canali.no_data')}</td></tr>`;
    return;
  }

  // -------------------------------------------------------------
  // 1. SEZIONE PRIVATI (PRIVATI + NON SPECIFICATO)
  // -------------------------------------------------------------
  if (directSubtotal > 0 || (directGuests === 0 && unspecGuests === 0 && sortedAgencies.length === 0)) {
    // Header Gruppo Privati
    const trGroupDirect = document.createElement('tr');
    trGroupDirect.className = 'channel-group-header group-direct';
    trGroupDirect.innerHTML = `<td colspan="3">👤 CANALE DIRETTO & PRIVATI</td>`;
    tbody.appendChild(trGroupDirect);

    // Riga 1: PRIVATI
    if (directGuests > 0 || unspecGuests === 0) {
      const pct = grandTotal > 0 ? (directGuests / grandTotal) * 100 : 0;
      const tr = document.createElement('tr');
      tr.className = 'channel-detail-row';
      tr.innerHTML = `
        <td>
          <div class="channel-name-cell">
            <span class="channel-badge badge-direct">👤 PRIVATI</span>
          </div>
        </td>
        <td style="text-align:right; font-weight:700; color:#0f172a;">
          ${formatNumber(directGuests)}
        </td>
        <td style="text-align:right;">
          <div class="channel-pct-cell">
            <div class="channel-pct-bar">
              <div class="channel-pct-fill badge-direct" style="width: ${Math.min(pct, 100)}%;"></div>
            </div>
            <span class="channel-pct-text">${pct.toFixed(1)}%</span>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    }

    // Riga 2: NON SPECIFICATO (se presenti righe non indicate)
    if (unspecGuests > 0) {
      const pct = grandTotal > 0 ? (unspecGuests / grandTotal) * 100 : 0;
      const tr = document.createElement('tr');
      tr.className = 'channel-detail-row';
      tr.innerHTML = `
        <td>
          <div class="channel-name-cell">
            <span class="channel-badge badge-other">❓ NON SPECIFICATO</span>
          </div>
        </td>
        <td style="text-align:right; font-weight:700; color:#0f172a;">
          ${formatNumber(unspecGuests)}
        </td>
        <td style="text-align:right;">
          <div class="channel-pct-cell">
            <div class="channel-pct-bar">
              <div class="channel-pct-fill badge-other" style="width: ${Math.min(pct, 100)}%;"></div>
            </div>
            <span class="channel-pct-text">${pct.toFixed(1)}%</span>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    }

    // Riga Subtotale: TOTALE PRIVATI
    const trSubDirect = document.createElement('tr');
    trSubDirect.className = 'channel-subtotal-row subtotal-direct';
    trSubDirect.innerHTML = `
      <td>
        <span style="font-weight:800; letter-spacing:0.3px;">📊 TOTALE PRIVATI</span>
      </td>
      <td style="text-align:right; font-weight:800; color:#14532d;">
        ${formatNumber(directSubtotal)}
      </td>
      <td style="text-align:right;">
        <div class="channel-pct-cell">
          <div class="channel-pct-bar">
            <div class="channel-pct-fill badge-direct" style="width: ${Math.min(parseFloat(directPct), 100)}%;"></div>
          </div>
          <span class="channel-pct-text" style="color:#14532d; font-weight:800;">${directPct}%</span>
        </div>
      </td>
    `;
    tbody.appendChild(trSubDirect);
  }

  // -------------------------------------------------------------
  // 2. SEZIONE AGENZIE (Booking, Expedia, CVC, ecc.)
  // -------------------------------------------------------------
  if (sortedAgencies.length > 0) {
    // Header Gruppo Agenzie
    const trGroupOta = document.createElement('tr');
    trGroupOta.className = 'channel-group-header group-agency';
    trGroupOta.innerHTML = `<td colspan="3">🏨 INTERMEDIARI & AGENZIE (OTA / TOUR OPERATOR)</td>`;
    tbody.appendChild(trGroupOta);

    // Singole righe per ogni agenzia
    sortedAgencies.forEach(([agencyName, guests]) => {
      const pct = grandTotal > 0 ? (guests / grandTotal) * 100 : 0;
      const badgeClass = getChannelBadgeClass(agencyName);
      const icon = getChannelIcon(agencyName);

      const tr = document.createElement('tr');
      tr.className = 'channel-detail-row';
      tr.innerHTML = `
        <td>
          <div class="channel-name-cell">
            <span class="channel-badge ${badgeClass}">${icon} ${agencyName}</span>
          </div>
        </td>
        <td style="text-align:right; font-weight:700; color:#0f172a;">
          ${formatNumber(guests)}
        </td>
        <td style="text-align:right;">
          <div class="channel-pct-cell">
            <div class="channel-pct-bar">
              <div class="channel-pct-fill ${badgeClass}" style="width: ${Math.min(pct, 100)}%;"></div>
            </div>
            <span class="channel-pct-text">${pct.toFixed(1)}%</span>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    // Riga Subtotale: TOTALE AGENZIE
    const trSubOta = document.createElement('tr');
    trSubOta.className = 'channel-subtotal-row subtotal-agency';
    trSubOta.innerHTML = `
      <td>
        <span style="font-weight:800; letter-spacing:0.3px;">📊 TOTALE AGENZIE</span>
      </td>
      <td style="text-align:right; font-weight:800; color:#1e3a8a;">
        ${formatNumber(agencySubtotal)}
      </td>
      <td style="text-align:right;">
        <div class="channel-pct-cell">
          <div class="channel-pct-bar">
            <div class="channel-pct-fill badge-booking" style="width: ${Math.min(parseFloat(otaPct), 100)}%;"></div>
          </div>
          <span class="channel-pct-text" style="color:#1e3a8a; font-weight:800;">${otaPct}%</span>
        </div>
      </td>
    `;
    tbody.appendChild(trSubOta);
  }
}

// Export Channel Table to Excel (.xlsx)
function exportChannelTableToExcel() {
  if (!window.hasUserPermission('export')) {
    showToast(_t('users.no_export_perm'));
    return;
  }
  try {
    const hotelDesc = state.hotelFilter || 'Gruppo Sombra (Tutti i 4 Hotel)';
    const periodDesc = (state.yearFilter ? `Anno ${state.yearFilter}` : 'Tutti gli Anni') + (state.monthFilter ? ` - ${MONTH_NAMES[state.monthFilter] || state.monthFilter}` : '');

    const rows = [];
    rows.push(['HOTEL ANALYTICS - PROSPETTO CANALI DI PRENOTAZIONE']);
    rows.push([`Hotel: ${hotelDesc}`, `Periodo: ${periodDesc}`]);
    rows.push([`Data estrazione: ${new Date().toLocaleDateString('it-IT')} ${new Date().toLocaleTimeString('it-IT')}`]);
    rows.push([]);
    rows.push(['PROVENIENZA / CANALE', 'NUMERO OSPITI', 'QUOTA %']);

    const tbody = document.getElementById('channelTableBody');
    if (tbody) {
      tbody.querySelectorAll('tr').forEach(tr => {
        if (tr.classList.contains('channel-group-header')) {
          rows.push([]);
          rows.push([tr.innerText.trim(), '', '']);
        } else {
          const tds = tr.querySelectorAll('td');
          if (tds.length >= 3) {
            const chName = tds[0].innerText.trim();
            const guestsText = tds[1].innerText.trim().replace(/\./g, '').replace(/,/g, '.');
            const guestsNum = parseFloat(guestsText) || 0;
            const pctText = tds[2].querySelector('.channel-pct-text') ? tds[2].querySelector('.channel-pct-text').innerText.trim() : tds[2].innerText.trim();
            const pctNum = (parseFloat(pctText.replace('%', '').replace(',', '.')) || 0) / 100;
            rows.push([chName, guestsNum, pctNum]);
          }
        }
      });
    }

    const footerGuestsText = document.getElementById('channelFooterTotalGuests') ? document.getElementById('channelFooterTotalGuests').innerText.trim().replace(/\./g, '') : '0';
    rows.push([]);
    rows.push(['TOTALE GENERALE', parseFloat(footerGuestsText) || 0, 1.0]);

    const ws = XLSX.utils.aoa_to_sheet(rows);

    // Auto column widths
    ws['!cols'] = [
      { wch: 38 },
      { wch: 18 },
      { wch: 15 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Canali Prenotazione');

    const cleanHotel = (state.hotelFilter || 'Tutti_Hotel').replace(/[^a-zA-Z0-9]/g, '_');
    const cleanPeriod = (state.yearFilter ? `_${state.yearFilter}` : '') + (state.monthFilter ? `_M${state.monthFilter}` : '');
    const fileName = `Canali_Prenotazione_${cleanHotel}${cleanPeriod}.xlsx`;

    XLSX.writeFile(wb, fileName);
    showToast(`File Excel '${fileName}' scaricato con successo!`);
  } catch (err) {
    console.error('Errore esportazione Excel:', err);
    alert('Errore durante la generazione del file Excel: ' + (err.message || err));
  }
}

// Export Channel Table to PDF (.pdf)
async function exportChannelTableToPdf() {
  if (!window.hasUserPermission('export')) {
    showToast(_t('users.no_export_perm'));
    return;
  }
  showLoading('Generazione documento PDF in corso...');
  try {
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) {
      throw new Error('Libreria jsPDF non disponibile.');
    }

    const modalBody = document.querySelector('#channelModal .modal-card');
    if (!modalBody) throw new Error('Elemento modale non trovato.');

    // Temporary hide modal footer buttons while rendering snapshot
    const footer = modalBody.querySelector('.modal-footer');
    const closeBtn = modalBody.querySelector('.modal-close-btn');
    if (footer) footer.style.display = 'none';
    if (closeBtn) closeBtn.style.display = 'none';

    const canvas = await html2canvas(modalBody, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff'
    });

    if (footer) footer.style.display = '';
    if (closeBtn) closeBtn.style.display = '';

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    const imgWidth = pdfWidth - 24; // 12mm margins
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    let yOffset = 12;
    if (imgHeight > pdfHeight - 24) {
      const scale = (pdfHeight - 24) / imgHeight;
      const fitWidth = imgWidth * scale;
      const fitHeight = imgHeight * scale;
      const xOffset = (pdfWidth - fitWidth) / 2;
      pdf.addImage(imgData, 'PNG', xOffset, yOffset, fitWidth, fitHeight);
    } else {
      pdf.addImage(imgData, 'PNG', 12, yOffset, imgWidth, imgHeight);
    }

    const cleanHotel = (state.hotelFilter || 'Tutti_Hotel').replace(/[^a-zA-Z0-9]/g, '_');
    const cleanPeriod = (state.yearFilter ? `_${state.yearFilter}` : '') + (state.monthFilter ? `_M${state.monthFilter}` : '');
    const fileName = `Canali_Prenotazione_${cleanHotel}${cleanPeriod}.pdf`;

    pdf.save(fileName);
    hideLoading();
    showToast(`File PDF '${fileName}' scaricato con successo!`);
  } catch (err) {
    hideLoading();
    console.error('Errore esportazione PDF:', err);
    alert('Errore durante la generazione del file PDF: ' + (err.message || err));
  }
}

// Switch View Function (Sidebar Navigation)
function switchView(viewId) {
  if (currentUserRole && isEffectiveUserView()) {
    const isRestricted = viewId === 'view-passwords' || (CONTROLLABLE_VIEWS.includes(viewId) && !isPageVisibleToUsers(viewId));
    if (isRestricted) {
      const fallbackView = getFirstVisibleViewForUser();
      if (fallbackView && fallbackView !== viewId) {
        showToast(_t('vis.page_restricted'));
        switchView(fallbackView);
        return;
      }
    }
  }

  state.activeView = viewId;

  // 0. Update global 2-band filter dock visibility & content
  if (typeof window.renderGlobalFilterDock === 'function') {
    window.renderGlobalFilterDock();
  }

  // 1. Update navigation active state
  document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.view === viewId);
  });

  // 2. Update view sections
  document.querySelectorAll('.app-views-container .view-section').forEach(sec => {
    sec.classList.toggle('active', sec.id === viewId);
  });

  // 3. Update top bar titles
  const titleEl = document.getElementById('pageMainTitle');
  const subEl = document.getElementById('pageSubTitle');
  const btnExportPng = document.getElementById('btnExportPng');

  if (viewId === 'view-mappa') {
    if (titleEl) titleEl.textContent = _t('title.mappa');
    if (subEl) subEl.textContent = _t('sub.mappa');
    if (btnExportPng) btnExportPng.style.display = window.hasUserPermission('export') ? 'inline-flex' : 'none';
    if (state.map) {
      setTimeout(() => {
        state.map.invalidateSize();
        if (state.activeLevel === 'country' && !state.countryFilter) {
          state.map.setView([-15.0, -55.0], 4);
        }
      }, 150);
    }
  } else if (viewId === 'view-clienti') {
    if (titleEl) titleEl.textContent = state.hotelFilter ? _t('title.clienti_hotel', { hotel: state.hotelFilter }) : _t('title.clienti');
    if (subEl) subEl.textContent = state.hotelFilter ? _t('sub.clienti_hotel', { hotel: state.hotelFilter }) : _t('sub.clienti');
    if (btnExportPng) btnExportPng.style.display = 'none';
    syncSharedFiltersUI();
    renderClientiView();
  } else if (viewId === 'view-canali') {
    if (titleEl) titleEl.textContent = _t('title.canali');
    if (subEl) subEl.textContent = _t('sub.canali');
    if (btnExportPng) btnExportPng.style.display = 'none';
    renderCanaliPageView();
  } else if (viewId === 'view-database') {
    if (titleEl) titleEl.textContent = _t('title.database');
    if (subEl) subEl.textContent = _t('sub.database');
    if (btnExportPng) btnExportPng.style.display = 'none';
    renderDatabaseView();
  } else if (viewId === 'view-fin-sintesi') {
    if (titleEl) titleEl.textContent = _t('title.fin_sintesi');
    if (subEl) subEl.textContent = _t('sub.fin_sintesi');
    if (btnExportPng) btnExportPng.style.display = 'none';
    if (typeof window.onSwitchFinanceView === 'function') window.onSwitchFinanceView(viewId);
  } else if (viewId === 'view-fin-canali-cat') {
    if (titleEl) titleEl.textContent = _t('title.fin_canali');
    if (subEl) subEl.textContent = _t('sub.fin_canali');
    if (btnExportPng) btnExportPng.style.display = 'none';
    if (typeof window.onSwitchFinanceView === 'function') window.onSwitchFinanceView(viewId);
  } else if (viewId === 'view-fin-geografia') {
    if (titleEl) titleEl.textContent = _t('title.fin_geo');
    if (subEl) subEl.textContent = _t('sub.fin_geo');
    if (btnExportPng) btnExportPng.style.display = 'none';
    if (typeof window.onSwitchFinanceView === 'function') window.onSwitchFinanceView(viewId);
  } else if (viewId === 'view-fin-cortesie') {
    if (titleEl) titleEl.textContent = _t('title.fin_cortesie');
    if (subEl) subEl.textContent = _t('sub.fin_cortesie');
    if (btnExportPng) btnExportPng.style.display = 'none';
    if (typeof window.onSwitchFinanceView === 'function') window.onSwitchFinanceView(viewId);
  } else if (viewId === 'view-strumenti') {
    if (titleEl) titleEl.textContent = _t('title.strumenti');
    if (subEl) subEl.textContent = _t('sub.strumenti');
    if (btnExportPng) btnExportPng.style.display = 'none';
  } else if (viewId === 'view-passwords') {
    if (currentUserRole !== 'ADMIN') {
      switchView('view-mappa');
      return;
    }
    if (titleEl) titleEl.textContent = _t('title.passwords');
    if (subEl) subEl.textContent = _t('sub.passwords');
    if (btnExportPng) btnExportPng.style.display = 'none';
    renderUsersTable();
    renderAccessLogsTable();
    initGithubSyncUI();
    initWebhookInput();
  } else if (viewId === 'view-info') {
    if (titleEl) titleEl.textContent = _t('title.strumenti');
    if (subEl) subEl.textContent = _t('sub.strumenti');
    if (btnExportPng) btnExportPng.style.display = 'none';
  }

  // Close mobile sidebar drawer after selecting a page on small screens
  if (isMobileViewport() && !document.body.classList.contains('sidebar-collapsed')) {
    setSidebarCollapsed(true, false);
  }
}

const SIDEBAR_STORAGE_KEY = 'sombra_mappe_sidebar_collapsed';
let sidebarResizeTimer = null;

function isMobileViewport() {
  return window.innerWidth <= 900;
}

function triggerLayoutReflow() {
  window.dispatchEvent(new Event('resize'));
  if (state.map) {
    state.map.invalidateSize();
    setTimeout(() => {
      if (state.map) state.map.invalidateSize();
      window.dispatchEvent(new Event('resize'));
    }, 320);
  } else {
    setTimeout(() => window.dispatchEvent(new Event('resize')), 320);
  }
}

function setSidebarCollapsed(collapsed, persist = true) {
  const isCollapsed = Boolean(collapsed);
  document.body.classList.toggle('sidebar-collapsed', isCollapsed);

  const overlay = document.getElementById('mobileSidebarOverlay');
  if (overlay) {
    overlay.classList.toggle('active', !isCollapsed && isMobileViewport());
  }

  const toggleBtn = document.getElementById('btnToggleSidebar');
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
    toggleBtn.title = _t('nav.expand_tip');
    toggleBtn.setAttribute('aria-label', _t('nav.expand_tip'));
  }

  const collapseBtn = document.getElementById('btnCollapseSidebar');
  if (collapseBtn) {
    collapseBtn.title = _t('nav.collapse_tip');
    collapseBtn.setAttribute('aria-label', _t('nav.collapse_tip'));
  }

  if (persist && !isMobileViewport()) {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, isCollapsed ? '1' : '0');
    } catch (e) {}
  }

  triggerLayoutReflow();
}

window.collapseSidebar = function() {
  setSidebarCollapsed(true, true);
};

window.expandSidebar = function() {
  setSidebarCollapsed(false, true);
};

window.toggleSidebar = function() {
  setSidebarCollapsed(!document.body.classList.contains('sidebar-collapsed'), true);
};

function initSidebarState() {
  if (isMobileViewport()) {
    setSidebarCollapsed(true, false);
  } else {
    let saved = false;
    try {
      saved = localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch (e) {}
    setSidebarCollapsed(saved, false);
  }

  window.addEventListener('resize', () => {
    clearTimeout(sidebarResizeTimer);
    sidebarResizeTimer = setTimeout(() => {
      const overlay = document.getElementById('mobileSidebarOverlay');
      if (overlay) {
        const isOpen = !document.body.classList.contains('sidebar-collapsed');
        overlay.classList.toggle('active', isOpen && isMobileViewport());
      }
    }, 120);
  });
}

// Helper: Canonicalize Channel Name (e.g. Booking -> BOOKING.COM, Expedia -> EXPEDIA)
function canonicalizeChannelName(rawCh) {
  if (!rawCh) return 'NON SPECIFICATO';
  const ch = String(rawCh).trim().toUpperCase();
  if (ch.includes('BOOKING')) return 'BOOKING.COM';
  if (ch.includes('EXPEDIA')) return 'EXPEDIA';
  if (ch.includes('CVC')) return 'CVC';
  if (ch.includes('AIRBNB')) return 'AIRBNB';
  if (
    ch.includes('PRIVAT') ||
    ch.includes('DIRET') ||
    ch.includes('DIRECT') ||
    ch.includes('SITO') ||
    ch.includes('WALK') ||
    ch.includes('PARTICULAR') ||
    ch.includes('MOTOR DE RESERVAS') ||
    ch.includes('BALCÃO') ||
    ch.includes('BALCAO')
  ) return 'PRIVATI';
  if (ch.includes('NON SPECIFICATO') || ch.includes('NON INDICATO') || ch === '-' || ch === 'NULL' || ch === 'UNDEFINED') return 'NON SPECIFICATO';
  return ch;
}

// ========================================================
// RENDER VIEW: ANALISI CLIENTI GRUPPO SOMBRA
// ========================================================
function renderClientiView() {
  const isSingleHotel = Boolean(state.hotelFilter && String(state.hotelFilter).trim() !== '');
  const titleEl = document.getElementById('pageMainTitle');
  const subEl = document.getElementById('pageSubTitle');
  if (state.activeView === 'view-clienti') {
    if (titleEl) titleEl.textContent = isSingleHotel ? _t('title.clienti_hotel', { hotel: state.hotelFilter }) : _t('title.clienti');
    if (subEl) subEl.textContent = isSingleHotel ? _t('sub.clienti_hotel', { hotel: state.hotelFilter }) : _t('sub.clienti');
  }

  const filteredRows = getFilteredRows();
  const clientCol = state.columns.all.find(c => /clienti|ospiti|presenze|pernottamenti|vendite/i.test(c)) || state.activeMetric;
  const hCol = state.columns.hotel;
  const yCol = state.columns.year;
  const moCol = state.columns.month;
  const cCol = state.columns.country;
  const rCol = state.columns.region;
  const cityCol = state.columns.city;

  const parseGuest = rawVal => {
    if (typeof rawVal === 'number') return rawVal;
    if (rawVal) {
      const p = parseFloat(String(rawVal).replace(',', '.'));
      if (!isNaN(p)) return p;
    }
    return 0;
  };

  // Compute Group total over same period/geo scope (without hotelFilter) for share %
  let groupTotalGuests = 0;
  if (isSingleHotel) {
    const prevHotel = state.hotelFilter;
    state.hotelFilter = '';
    const groupRows = getFilteredRows();
    state.hotelFilter = prevHotel;
    groupRows.forEach(r => { groupTotalGuests += parseGuest(r[clientCol]); });
  }

  const distinctYears = yCol ? [...new Set(filteredRows.map(r => r[yCol]).filter(v => v !== null && v !== undefined && v !== ''))].sort() : [];
  const multiYearMode = !state.yearFilter && distinctYears.length > 1;

  let totalGuests = 0;
  const hotelGuests = {};
  const regionGuests = {};
  const monthGuests = {};
  const countryGuests = {};
  const cityGuests = {};

  filteredRows.forEach(r => {
    const gVal = parseGuest(r[clientCol]);
    totalGuests += gVal;

    // By Hotel
    const h = (hCol && r[hCol]) ? String(r[hCol]).trim() : 'Altro';
    hotelGuests[h] = (hotelGuests[h] || 0) + gVal;

    // By Region / State
    const regRaw = (rCol && r[rCol]) ? String(r[rCol]).trim() : '';
    const regKey = regRaw || 'Non indicato';
    regionGuests[regKey] = (regionGuests[regKey] || 0) + gVal;

    // By Month (YYYY-MM when multiple years active)
    const rawM = (moCol && r[moCol] !== null && r[moCol] !== undefined && r[moCol] !== '') ? parseInt(r[moCol], 10) : NaN;
    const rawY = (yCol && r[yCol] !== null && r[yCol] !== undefined && r[yCol] !== '') ? parseInt(r[yCol], 10) : NaN;
    let mKey = 'N/D';
    if (!isNaN(rawM)) {
      if (multiYearMode && !isNaN(rawY)) {
        mKey = `${rawY}-${String(rawM).padStart(2, '0')}`;
      } else {
        mKey = String(rawM);
      }
    }
    monthGuests[mKey] = (monthGuests[mKey] || 0) + gVal;

    // By Country
    const c = (cCol && r[cCol]) ? String(r[cCol]).trim() : 'Non indicato';
    countryGuests[c] = (countryGuests[c] || 0) + gVal;

    // By City
    const city = (cityCol && r[cityCol]) ? String(r[cityCol]).trim() : (r[state.columns.province] || 'N/D');
    cityGuests[city] = (cityGuests[city] || 0) + gVal;
  });

  if (!isSingleHotel) groupTotalGuests = totalGuests;

  // Top hotel (for group view)
  let topHotel = '-', maxHGuests = 0;
  Object.entries(hotelGuests).forEach(([h, g]) => {
    if (g > maxHGuests) { maxHGuests = g; topHotel = h; }
  });

  // Top region/state (for single structure view, excluding 'Non indicato' when possible)
  const regionEntriesValid = Object.entries(regionGuests).filter(([reg]) => reg && reg !== 'Non indicato').sort((a, b) => b[1] - a[1]);
  const topRegionEntry = regionEntriesValid[0] || Object.entries(regionGuests).sort((a, b) => b[1] - a[1])[0] || ['-', 0];

  // Top country
  const countryEntriesValid = Object.entries(countryGuests).filter(([c]) => c && c !== 'Non indicato').sort((a, b) => b[1] - a[1]);
  const topCountryEntry = countryEntriesValid[0] || Object.entries(countryGuests).sort((a, b) => b[1] - a[1])[0] || ['-', 0];
  const topCountry = topCountryEntry[0];
  const maxCGuests = topCountryEntry[1];
  const topCountryPct = totalGuests > 0 ? ((maxCGuests / totalGuests) * 100).toFixed(1) : '0.0';

  // Monthly avg (across active year-months, excluding N/D)
  const activeMonthsCount = Object.keys(monthGuests).filter(k => k !== 'N/D').length || 1;
  const monthlyAvg = Math.round(totalGuests / activeMonthsCount);

  // Update KPI Cards
  const kpiTot = document.getElementById('clientiKpiTotalGuests');
  if (kpiTot) kpiTot.textContent = formatNumber(totalGuests);

  const kpiTotSub = document.getElementById('clientiKpiTotalGuestsSub');
  if (kpiTotSub) {
    if (isSingleHotel) {
      const sharePct = groupTotalGuests > 0 ? ((totalGuests / groupTotalGuests) * 100).toFixed(1) : '0.0';
      kpiTotSub.textContent = _t('clienti.kpi_total_sub_hotel', { pct: sharePct });
    } else {
      kpiTotSub.textContent = _t('clienti.kpi_total_sub_group');
    }
  }

  const kpiTopHLabel = document.getElementById('clientiKpiTopHotelLabel');
  const kpiTopH = document.getElementById('clientiKpiTopHotel');
  const kpiTopHG = document.getElementById('clientiKpiTopHotelGuests');
  if (isSingleHotel) {
    if (kpiTopHLabel) kpiTopHLabel.textContent = _t('clienti.kpi2_hotel');
    if (kpiTopH) kpiTopH.textContent = topRegionEntry[0] === 'Non indicato' ? _t('not_specified') : topRegionEntry[0];
    if (kpiTopHG) kpiTopHG.textContent = `${formatNumber(topRegionEntry[1])} ${_t('guests_lower')} (${totalGuests > 0 ? ((topRegionEntry[1] / totalGuests) * 100).toFixed(1) : '0.0'}%)`;
  } else {
    if (kpiTopHLabel) kpiTopHLabel.textContent = _t('clienti.kpi2_group');
    if (kpiTopH) kpiTopH.textContent = topHotel;
    if (kpiTopHG) kpiTopHG.textContent = `${formatNumber(maxHGuests)} ${_t('guests_lower')} (${totalGuests > 0 ? ((maxHGuests / totalGuests) * 100).toFixed(1) : '0.0'}%)`;
  }

  const kpiTopC = document.getElementById('clientiKpiTopCountry');
  if (kpiTopC) kpiTopC.textContent = _tc(topCountry);

  const kpiTopCP = document.getElementById('clientiKpiTopCountryPct');
  if (kpiTopCP) kpiTopCP.textContent = _t('clienti.kpi_top_country_pct', { pct: topCountryPct });

  const kpiAvgM = document.getElementById('clientiKpiMonthlyAvg');
  if (kpiAvgM) kpiAvgM.textContent = `${formatNumber(monthlyAvg)} ${_t('clienti.per_month')}`;

  // Update dynamic chart headers & badges
  const c1Title = document.getElementById('chartHotelDistTitle');
  const c1Sub = document.getElementById('chartHotelDistSubtitle');
  const c1Badge = document.getElementById('chartHotelDistBadge');
  const logoBadgeHtml = '<img src="Loghi/Sombra marca nova sfondo trasparente senza testo.png" class="badge-icon-logo" alt="Sombra">';
  if (isSingleHotel) {
    if (c1Title) c1Title.textContent = _t('clienti.c1_title_hotel');
    if (c1Sub) c1Sub.textContent = _t('clienti.c1_sub_hotel', { hotel: state.hotelFilter });
    if (c1Badge) c1Badge.innerHTML = `${logoBadgeHtml} ${state.hotelFilter}`;
  } else {
    if (c1Title) c1Title.textContent = _t('clienti.c1_title_group');
    if (c1Sub) c1Sub.textContent = _t('clienti.c1_sub_group');
    if (c1Badge) c1Badge.innerHTML = `${logoBadgeHtml} ${_groupName()}`;
  }

  const c2Badge = document.getElementById('chartMonthlyTrendBadge');
  if (c2Badge) {
    if (state.yearFilter) c2Badge.textContent = _t('year_prefix', { year: state.yearFilter });
    else if (distinctYears.length > 1) c2Badge.textContent = `${distinctYears[0]}–${distinctYears[distinctYears.length - 1]}`;
    else if (distinctYears.length === 1) c2Badge.textContent = _t('year_prefix', { year: distinctYears[0] });
    else c2Badge.textContent = _t('clienti.exercise');
  }

  const c3Sub = document.getElementById('chartTopCitiesSubtitle');
  if (c3Sub) {
    c3Sub.textContent = isSingleHotel
      ? _t('clienti.c3_sub_hotel', { hotel: state.hotelFilter })
      : _t('clienti.c3_sub_group');
  }

  // Render Charts using Chart.js
  if (typeof Chart === 'undefined') return;

  // 1. Hotel Distribution Chart (Group mode) OR Top 10 Regions/States (Single structure mode)
  const ctxHotel = document.getElementById('chartHotelDistribution');
  if (ctxHotel) {
    if (state.charts.hotelDist) state.charts.hotelDist.destroy();
    const colors = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#083361', '#14b8a6', '#f97316', '#6366f1'];

    if (isSingleHotel) {
      const sortedRegions = regionEntriesValid.slice(0, 10);
      const rLabels = sortedRegions.map(([reg]) => reg);
      const rData = sortedRegions.map(([, val]) => val);

      state.charts.hotelDist = new Chart(ctxHotel, {
        type: 'bar',
        data: {
          labels: rLabels,
          datasets: [{
            label: _t('guests'),
            data: rData,
            backgroundColor: colors.slice(0, rLabels.length),
            borderRadius: 6
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => ` ${formatNumber(ctx.raw)} ${_t('guests')} (${totalGuests > 0 ? ((ctx.raw / totalGuests) * 100).toFixed(1) : '0.0'}%)`
              }
            }
          },
          scales: {
            x: {
              beginAtZero: true,
              grid: { color: '#f1f5f9' },
              ticks: { callback: v => formatNumber(v) }
            },
            y: { grid: { display: false } }
          }
        }
      });
    } else {
      const sortedHotels = Object.entries(hotelGuests).sort((a, b) => b[1] - a[1]);
      const hLabels = sortedHotels.map(([h]) => h);
      const hData = sortedHotels.map(([, val]) => val);

      state.charts.hotelDist = new Chart(ctxHotel, {
        type: 'bar',
        data: {
          labels: hLabels,
          datasets: [{
            label: _t('guests'),
            data: hData,
            backgroundColor: colors.slice(0, hLabels.length),
            borderRadius: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => ` ${formatNumber(ctx.raw)} ${_t('guests')} (${totalGuests > 0 ? ((ctx.raw / totalGuests) * 100).toFixed(1) : '0.0'}%)`
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              grid: { color: '#f1f5f9' },
              ticks: { callback: v => formatNumber(v) }
            },
            x: { grid: { display: false } }
          }
        }
      });
    }
  }

  // 2. Monthly Trend Chart
  const ctxMonth = document.getElementById('chartMonthlyTrend');
  if (ctxMonth) {
    if (state.charts.monthlyTrend) state.charts.monthlyTrend.destroy();
    const sortedMonths = Object.keys(monthGuests).filter(k => k !== 'N/D').sort((a, b) => {
      if (a.includes('-') && b.includes('-')) return a.localeCompare(b);
      return parseInt(a, 10) - parseInt(b, 10);
    });
    const mLabels = sortedMonths.map(k => {
      if (k.includes('-')) {
        const [yy, mm] = k.split('-');
        const mShort = _mn(mm, true) || `M${mm}`;
        return `${mShort} ${yy.slice(2)}`;
      }
      return _mn(k, false) || _t('month_label', { m: k });
    });
    const mData = sortedMonths.map(m => monthGuests[m]);

    state.charts.monthlyTrend = new Chart(ctxMonth, {
      type: 'line',
      data: {
        labels: mLabels,
        datasets: [{
          label: _t('clienti.monthly_series'),
          data: mData,
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.12)',
          fill: true,
          tension: 0.35,
          pointBackgroundColor: '#2563eb',
          pointRadius: 6,
          pointHoverRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => ` ${formatNumber(ctx.raw)} ${_t('guests')}`
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { callback: v => formatNumber(v) }
          },
          x: { grid: { display: false } }
        }
      }
    });
  }

  // 3. Top Cities Chart
  const ctxCities = document.getElementById('chartTopCities');
  if (ctxCities) {
    if (state.charts.topCities) state.charts.topCities.destroy();
    const sortedCities = Object.entries(cityGuests)
      .filter(([city]) => city && city !== 'N/D' && city !== 'Non indicato')
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);

    state.charts.topCities = new Chart(ctxCities, {
      type: 'bar',
      data: {
        labels: sortedCities.map(c => c[0]),
        datasets: [{
          axis: 'y',
          label: _t('guests'),
          data: sortedCities.map(c => c[1]),
          backgroundColor: '#3b82f6',
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => ` ${formatNumber(ctx.raw)} ${_t('guests')} (${totalGuests > 0 ? ((ctx.raw / totalGuests) * 100).toFixed(1) : 0}%)`
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { callback: v => formatNumber(v) }
          },
          y: { grid: { display: false } }
        }
      }
    });
  }
}

// ========================================================
// RENDER VIEW: CANALI & AGENZIE
// ========================================================
function renderCanaliPageView() {
  const filteredRows = getFilteredRows();
  const clientCol = state.columns.all.find(c => /clienti|ospiti|presenze|pernottamenti|vendite/i.test(c)) || state.activeMetric;
  const chCol = state.columns.channel || state.columns.all.find(c => /canali|prenotazione|provenienza|fonte|channel|tipo/i.test(c));
  const hCol = state.columns.hotel;

  const directGroup = { 'PRIVATI': 0, 'NON SPECIFICATO': 0 };
  const agencyGroup = {};
  const channelByHotel = {};

  let grandTotalGuests = 0;

  filteredRows.forEach(r => {
    const rawVal = r[clientCol];
    let gVal = 0;
    if (typeof rawVal === 'number') gVal = rawVal;
    else if (rawVal) {
      const p = parseFloat(String(rawVal).replace(',', '.'));
      if (!isNaN(p)) gVal = p;
    }
    grandTotalGuests += gVal;

    let rawCh = chCol ? r[chCol] : null;
    if (!rawCh) {
      for (let k of Object.keys(r)) {
        if (/canali|prenotazione|provenienza|channel|fonte|tipo/i.test(k) && r[k]) {
          rawCh = r[k];
          break;
        }
      }
    }
    rawCh = rawCh ? String(rawCh).trim() : '';
    const h = (hCol && r[hCol]) ? String(r[hCol]).trim() : 'Hotel';

    if (!channelByHotel[h]) channelByHotel[h] = { direct: 0, ota: 0 };

    if (!rawCh || rawCh === '' || /non specificato/i.test(rawCh) || /non indicato/i.test(rawCh)) {
      directGroup['NON SPECIFICATO'] += gVal;
      channelByHotel[h].direct += gVal;
    } else if (/privat|diret|direct|particular|motor de reservas|balc[aã]o|walk/i.test(rawCh)) {
      directGroup['PRIVATI'] += gVal;
      channelByHotel[h].direct += gVal;
    } else {
      const canonCh = canonicalizeChannelName(rawCh);
      agencyGroup[canonCh] = (agencyGroup[canonCh] || 0) + gVal;
      channelByHotel[h].ota += gVal;
    }
  });

  const totalDirect = directGroup['PRIVATI'] + directGroup['NON SPECIFICATO'];
  const totalAgencies = Object.values(agencyGroup).reduce((a, b) => a + b, 0);

  // Update KPIs
  const directPct = grandTotalGuests > 0 ? ((totalDirect / grandTotalGuests) * 100).toFixed(1) : '0.0';
  const otaPct = grandTotalGuests > 0 ? ((totalAgencies / grandTotalGuests) * 100).toFixed(1) : '0.0';

  let topChannelName = 'Privati', maxChGuests = totalDirect;
  Object.entries(agencyGroup).forEach(([ch, g]) => {
    if (g > maxChGuests) { maxChGuests = g; topChannelName = ch; }
  });

  const kpiDir = document.getElementById('canaliPageDirectGuests');
  if (kpiDir) kpiDir.textContent = formatNumber(totalDirect);
  const kpiDirPct = document.getElementById('canaliPageDirectPct');
  if (kpiDirPct) kpiDirPct.textContent = _t('canali.pct_total', { pct: directPct });

  const kpiOta = document.getElementById('canaliPageOtaGuests');
  if (kpiOta) kpiOta.textContent = formatNumber(totalAgencies);
  const kpiOtaPct = document.getElementById('canaliPageOtaPct');
  if (kpiOtaPct) kpiOtaPct.textContent = _t('canali.pct_total', { pct: otaPct });

  const kpiTopCh = document.getElementById('canaliPageTopChannel');
  if (kpiTopCh) kpiTopCh.textContent = topChannelName === 'Privati' ? _t('canali.direct') : topChannelName;
  const kpiTopChG = document.getElementById('canaliPageTopChannelGuests');
  if (kpiTopChG) kpiTopChG.textContent = _t('canali.guests_count', { n: formatNumber(maxChGuests) });

  // Compute sorted agencies once in function scope (used by both table and charts/modal)
  const sortedAgencies = Object.entries(agencyGroup).sort((a, b) => b[1] - a[1]);

  // Render Table
  const tbody = document.getElementById('canaliPageTableBody');
  if (tbody) {
    let rowsHtml = '';
    const renderRow = (icon, name, guests, badgeClass = 'badge-direct') => {
      const pct = grandTotalGuests > 0 ? (guests / grandTotalGuests) * 100 : 0;
      return `
        <tr>
          <td>
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="font-size:1.1rem;">${icon}</span>
              <strong style="color:#1e293b;">${name}</strong>
            </div>
          </td>
          <td style="text-align:right; font-weight:700; font-size:0.95rem;">${formatNumber(guests)}</td>
          <td style="text-align:right;">
            <div class="channel-pct-cell">
              <span class="channel-pct-text">${pct.toFixed(1)}%</span>
              <div class="channel-pct-bar">
                <div class="channel-pct-fill ${badgeClass}" style="width:${pct.toFixed(1)}%;"></div>
              </div>
            </div>
          </td>
        </tr>
      `;
    };

    if (directGroup['PRIVATI'] > 0) rowsHtml += renderRow('👤', _t('canali.direct_upper'), directGroup['PRIVATI'], 'badge-direct');
    if (directGroup['NON SPECIFICATO'] > 0) rowsHtml += renderRow('❓', _t('not_specified_upper'), directGroup['NON SPECIFICATO'], 'badge-direct');

    rowsHtml += `
      <tr class="subtotal-row">
        <td><div style="display:flex; align-items:center; gap:8px;"><span>📊</span><span>${_t('canali.total_direct')}</span></div></td>
        <td style="text-align:right;">${formatNumber(totalDirect)}</td>
        <td style="text-align:right;">${directPct}%</td>
      </tr>
    `;

    sortedAgencies.forEach(([agencyName, guests]) => {
      rowsHtml += renderRow(getChannelIcon(agencyName), agencyName, guests, getChannelBadgeClass(agencyName));
    });

    rowsHtml += `
      <tr class="subtotal-row" style="background:#eff6ff; color:#2563eb;">
        <td><div style="display:flex; align-items:center; gap:8px;"><span>🏨</span><span>${_t('canali.total_ota')}</span></div></td>
        <td style="text-align:right;">${formatNumber(totalAgencies)}</td>
        <td style="text-align:right;">${otaPct}%</td>
      </tr>
    `;

    tbody.innerHTML = rowsHtml;
    const footG = document.getElementById('canaliPageFooterTotalGuests');
    if (footG) footG.textContent = formatNumber(grandTotalGuests);
    const footP = document.getElementById('canaliPageFooterTotalPct');
    if (footP) footP.textContent = '100.0%';
  }

  // Render Charts
  if (typeof Chart === 'undefined') return;

  // Store latest stats for the "Tutti i Canali" modal doughnut chart
  state.lastChannelStats = {
    totalDirect,
    sortedAgencies,
    grandTotalGuests
  };

  // Helper to keep x-axis bar labels crisp and readable under each bar
  const shortChannelLabel = name => {
    const u = String(name || '').toUpperCase();
    if (u === 'PRIVATI' || u.startsWith('PRIVATI')) return 'Privati';
    if (u.includes('BOOKING')) return 'Booking';
    if (u.includes('EXPEDIA')) return 'Expedia';
    if (u.includes('ITAPARICA')) return 'Itaparica';
    if (u.includes('TOURMED')) return 'Tourmed';
    if (u.includes('HOME CLUB')) return 'Home Club';
    if (u.includes('DECOLAR')) return 'Decolar';
    if (u.includes('B.M TOUR') || u.includes('BM TOUR')) return 'B.M Tour';
    if (u.includes('AZUL') || u.includes('ATS')) return 'Azul / ATS';
    if (u.includes('CVC')) return 'CVC';
    if (u.includes('AIRBNB')) return 'Airbnb';
    const clean = String(name || '').trim();
    if (clean.length <= 16) return clean;
    return clean.slice(0, 15).trim() + '…';
  };

  // 1. Top Channels Bar Chart (Privati + top 5 agencies + Altre Agenzie)
  const ctxShare = document.getElementById('chartChannelShare');
  if (ctxShare) {
    if (state.charts.channelShare) state.charts.channelShare.destroy();

    const barItems = [];
    if (totalDirect > 0) {
      barItems.push({ label: _t('canali.direct'), fullName: _t('canali.direct_full'), value: totalDirect, color: '#10b981' });
    }
    const TOP_AGENCIES_COUNT = 5;
    const topAgencies = sortedAgencies.filter(([, g]) => g > 0).slice(0, TOP_AGENCIES_COUNT);
    const otherAgencies = sortedAgencies.filter(([, g]) => g > 0).slice(TOP_AGENCIES_COUNT);
    const agencyPalette = ['#2563eb', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

    topAgencies.forEach(([name, g], idx) => {
      barItems.push({
        label: shortChannelLabel(name),
        fullName: name,
        value: g,
        color: agencyPalette[idx % agencyPalette.length]
      });
    });

    const otherSum = otherAgencies.reduce((acc, [, g]) => acc + g, 0);
    if (otherSum > 0) {
      barItems.push({
        label: _t('canali.other_agencies'),
        fullName: _t('canali.other_agencies_full', { n: otherAgencies.length }),
        value: otherSum,
        color: '#94a3b8'
      });
    }

    const channelSharePctLabels = {
      id: 'channelSharePctLabels',
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        const data = chart.data.datasets[0].data;
        if (!meta || !meta.data) return;
        meta.data.forEach((bar, i) => {
          const val = Number(data[i]) || 0;
          if (!bar || !(val > 0)) return;
          const pct = grandTotalGuests > 0 ? (val / grandTotalGuests) * 100 : 0;
          const label = pct.toFixed(1) + '%';
          const barH = Math.abs(bar.base - bar.y);
          ctx.save();
          ctx.textAlign = 'center';
          if (barH >= 24) {
            ctx.font = '700 11.5px Outfit, sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, bar.x, bar.y + barH / 2);
          } else {
            ctx.font = '700 11px Outfit, sans-serif';
            ctx.fillStyle = '#0f172a';
            ctx.textBaseline = 'bottom';
            ctx.fillText(label, bar.x, bar.y - 5);
          }
          ctx.restore();
        });
      }
    };

    state.charts.channelShare = new Chart(ctxShare, {
      type: 'bar',
      data: {
        labels: barItems.map(i => i.label),
        datasets: [{
          label: _t('guests'),
          data: barItems.map(i => i.value),
          backgroundColor: barItems.map(i => i.color),
          borderRadius: 6,
          maxBarThickness: 56
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 20 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: items => {
                const idx = items[0] ? items[0].dataIndex : 0;
                return barItems[idx] ? barItems[idx].fullName : '';
              },
              label: ctx => ` ${formatNumber(ctx.raw)} ${_t('guests')} (${grandTotalGuests > 0 ? ((ctx.raw / grandTotalGuests) * 100).toFixed(1) : '0.0'}%)`
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { callback: v => formatNumber(v) }
          },
          x: {
            grid: { display: false },
            ticks: {
              font: { family: 'Outfit', size: 11, weight: '600' },
              color: '#334155',
              maxRotation: 20,
              minRotation: 0
            }
          }
        }
      },
      plugins: [channelSharePctLabels]
    });
  }

  // Refresh "Tutti i Canali" modal if currently open
  const allChModal = document.getElementById('allChannelsChartModal');
  if (allChModal && !allChModal.classList.contains('hidden')) {
    renderAllChannelsDonutModal();
  }

  // 2. Channel by Hotel Stacked Bar Chart
  const ctxHotel = document.getElementById('chartChannelByHotel');
  if (ctxHotel) {
    if (state.charts.channelByHotel) state.charts.channelByHotel.destroy();
    const hotels = Object.keys(channelByHotel);
    const directVals = hotels.map(h => channelByHotel[h].direct);
    const otaVals = hotels.map(h => channelByHotel[h].ota);
    const hotelTotals = hotels.map((_, idx) => (directVals[idx] || 0) + (otaVals[idx] || 0));

    const channelByHotelPctLabels = {
      id: 'channelByHotelPctLabels',
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        [0, 1].forEach(dsIdx => {
          if (!chart.isDatasetVisible(dsIdx)) return;
          const meta = chart.getDatasetMeta(dsIdx);
          const data = chart.data.datasets[dsIdx].data;
          if (!meta || !meta.data) return;
          meta.data.forEach((bar, i) => {
            const val = Number(data[i]) || 0;
            const tot = hotelTotals[i] || 0;
            if (!bar || !(val > 0) || !(tot > 0)) return;
            const pct = (val / tot) * 100;
            const label = pct.toFixed(1) + '%';
            const segH = Math.abs(bar.base - bar.y);
            ctx.save();
            ctx.textAlign = 'center';
            if (segH >= 13) {
              ctx.font = segH >= 18 ? '700 11.5px Outfit, sans-serif' : '700 10px Outfit, sans-serif';
              ctx.fillStyle = '#ffffff';
              ctx.textBaseline = 'middle';
              ctx.fillText(label, bar.x, (bar.y + bar.base) / 2);
            } else if (dsIdx === 1) {
              ctx.font = '700 10.5px Outfit, sans-serif';
              ctx.fillStyle = '#083361';
              ctx.textBaseline = 'bottom';
              ctx.fillText(label, bar.x, bar.y - 4);
            }
            ctx.restore();
          });
        });
      }
    };

    state.charts.channelByHotel = new Chart(ctxHotel, {
      type: 'bar',
      data: {
        labels: hotels,
        datasets: [
          { label: _t('canali.direct_full'), data: directVals, backgroundColor: '#10b981', borderRadius: 4 },
          { label: _t('canali.ota_agencies'), data: otaVals, backgroundColor: '#2563eb', borderRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 18 } },
        plugins: {
          legend: { position: 'top', labels: { boxWidth: 12, font: { family: 'Outfit', size: 12 } } },
          tooltip: {
            callbacks: {
              label: ctx => {
                const tot = (directVals[ctx.dataIndex] || 0) + (otaVals[ctx.dataIndex] || 0);
                const pct = tot > 0 ? ((ctx.raw / tot) * 100).toFixed(1) : '0.0';
                return ` ${ctx.dataset.label}: ${formatNumber(ctx.raw)} ${_t('guests')} (${pct}%)`;
              }
            }
          }
        },
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: {
            stacked: true,
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { callback: v => formatNumber(v) }
          }
        }
      },
      plugins: [channelByHotelPctLabels]
    });
  }
}

// ========================================================
// MODAL: TUTTI I CANALI DI PRENOTAZIONE (DOUGHNUT COMPLETO)
// ========================================================
function openAllChannelsModal() {
  const modal = document.getElementById('allChannelsChartModal');
  if (!modal) return;
  modal.classList.remove('hidden');
  renderAllChannelsDonutModal();
}

function closeAllChannelsModal() {
  const modal = document.getElementById('allChannelsChartModal');
  if (modal) modal.classList.add('hidden');
}

function renderAllChannelsDonutModal() {
  const canvas = document.getElementById('chartAllChannelsDonut');
  const subEl = document.getElementById('allChannelsModalSubtitle');
  if (!canvas || typeof Chart === 'undefined') return;

  if (!state.lastChannelStats) {
    renderCanaliPageView();
  }
  const stats = state.lastChannelStats || { totalDirect: 0, sortedAgencies: [], grandTotalGuests: 0 };
  const { totalDirect, sortedAgencies, grandTotalGuests } = stats;

  const items = [];
  if (totalDirect > 0) {
    items.push({ label: _t('canali.direct_full'), value: totalDirect, isDirect: true });
  }
  sortedAgencies.forEach(([name, g]) => {
    if (g > 0) {
      items.push({ label: name, value: g, isDirect: false });
    }
  });
  items.sort((a, b) => b.value - a.value);

  const labels = items.map(it => it.label);
  const data = items.map(it => it.value);

  if (subEl) {
    const scope = state.hotelFilter || _t('all_structures');
    const period = state.yearFilter ? _t('year_prefix', { year: state.yearFilter }) : _t('all_years');
    subEl.textContent = _t('canali.active_channels', { scope, period, n: items.length });
  }

  if (state.charts.allChannelsDonut) state.charts.allChannelsDonut.destroy();

  const palette = [
    '#10b981', '#2563eb', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4',
    '#083361', '#14b8a6', '#f97316', '#6366f1', '#84cc16', '#ef4444',
    '#0284c7', '#a855f7', '#eab308', '#64748b', '#0d9488', '#e11d48',
    '#3b82f6', '#d946ef', '#22c55e', '#fb923c', '#475569', '#0ea5e9'
  ];
  const bgColors = items.map((_, i) => palette[i % palette.length]);

  const donutChart = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: bgColors,
        borderWidth: 2,
        borderColor: '#ffffff'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.label}: ${formatNumber(ctx.raw)} ${_t('guests')} (${grandTotalGuests > 0 ? ((ctx.raw / grandTotalGuests) * 100).toFixed(1) : '0.0'}%)`
          }
        }
      },
      cutout: '58%'
    }
  });
  state.charts.allChannelsDonut = donutChart;

  // Render ordered scrollable list below doughnut chart
  const tbody = document.getElementById('allChannelsOrderedListBody');
  if (tbody) {
    const escapeHtml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const lang = window.getLang ? window.getLang() : 'it';
    const totalLabel = lang === 'pt' ? 'TOTAL GERAL' : (lang === 'en' ? 'GRAND TOTAL' : 'TOTALE GENERALE');

    let rowsHtml = items.map((item, i) => {
      const pct = grandTotalGuests > 0 ? (item.value / grandTotalGuests) * 100 : 0;
      const safeName = escapeHtml(item.label);
      return `
        <tr class="all-ch-row" data-idx="${i}">
          <td class="col-rank">${i + 1}</td>
          <td>
            <div class="all-ch-name-cell">
              <span class="all-ch-swatch" style="background:${bgColors[i]};"></span>
              <span class="all-ch-name" title="${safeName}">${safeName}</span>
            </div>
          </td>
          <td class="col-num all-ch-guests">${formatNumber(item.value)}</td>
          <td class="col-pct">
            <div class="all-ch-pct-cell">
              <span class="all-ch-pct-val">${pct.toFixed(1)}%</span>
              <div class="all-ch-pct-bar">
                <div class="all-ch-pct-fill" style="width:${Math.min(100, pct).toFixed(1)}%; background:${bgColors[i]};"></div>
              </div>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    rowsHtml += `
      <tr class="all-ch-total-row">
        <td class="col-rank"></td>
        <td>${totalLabel}</td>
        <td class="col-num">${formatNumber(grandTotalGuests)}</td>
        <td class="col-pct">
          <div class="all-ch-pct-cell">
            <span class="all-ch-pct-val">100.0%</span>
            <div class="all-ch-pct-bar" style="background:transparent;"></div>
          </div>
        </td>
      </tr>
    `;

    tbody.innerHTML = rowsHtml;

    tbody.onmouseover = e => {
      const row = e.target.closest('.all-ch-row');
      if (!row) return;
      const idx = parseInt(row.dataset.idx, 10);
      if (isNaN(idx) || !donutChart.getDataVisibility(idx)) return;
      donutChart.setActiveElements([{ datasetIndex: 0, index: idx }]);
      if (donutChart.tooltip) {
        donutChart.tooltip.setActiveElements([{ datasetIndex: 0, index: idx }]);
      }
      donutChart.update('none');
    };

    tbody.onmouseleave = () => {
      donutChart.setActiveElements([]);
      if (donutChart.tooltip) {
        donutChart.tooltip.setActiveElements([]);
      }
      donutChart.update('none');
    };

    tbody.onclick = e => {
      const row = e.target.closest('.all-ch-row');
      if (!row) return;
      const idx = parseInt(row.dataset.idx, 10);
      if (isNaN(idx)) return;
      donutChart.toggleDataVisibility(idx);
      donutChart.update();
      row.classList.toggle('is-muted', !donutChart.getDataVisibility(idx));
    };
  }
}

// ========================================================
// RENDER VIEW: DATABASE & DATI EXCEL
// ========================================================
function getVisibleDbHeaders() {
  const allHeaders = state.columns.all || [];
  // Togli la colonna WORLD, togli la colonna %, e togli l'ultima colonna 'clienti' se duplicata/ridondante
  let filtered = allHeaders.filter(h => {
    const hNorm = String(h).trim().toLowerCase();
    if (hNorm === 'world' || hNorm === '%' || hNorm === 'percentuale') return false;
    return true;
  });

  // Se ci sono più colonne chiamate 'clienti' (o simili), teniamo la prima e rimuoviamo l'ultima duplicata
  const clientiIndexes = [];
  filtered.forEach((h, idx) => {
    if (/^(clienti|ospiti|presenze|pernottamenti)$/i.test(String(h).trim())) {
      clientiIndexes.push(idx);
    }
  });

  if (clientiIndexes.length > 1) {
    const lastIdx = clientiIndexes[clientiIndexes.length - 1];
    filtered = filtered.filter((_, idx) => idx !== lastIdx);
  }

  return filtered;
}

let dbShowAllRows = false;

function renderDatabaseView() {
  const headers = getVisibleDbHeaders();
  const thead = document.getElementById('dbTableHeaderRow');
  const tbody = document.getElementById('dbTableBody');
  const countEl = document.getElementById('dbRowCount');
  const searchInput = document.getElementById('dbTableSearch');

  if (thead) {
    thead.innerHTML = headers.map(h => `<th>${h}</th>`).join('');
  }

  const query = (searchInput ? searchInput.value : '').toLowerCase().trim();
  const baseRows = getFilteredRows();
  const rows = baseRows.filter(r => {
    if (!query) return true;
    return Object.values(r).some(v => v !== null && v !== undefined && String(v).toLowerCase().includes(query));
  });

  if (countEl) countEl.textContent = formatNumber(rows.length);

  if (tbody) {
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${headers.length || 1}" style="text-align:center; padding:20px; color:#94a3b8;">Nessun record trovato</td></tr>`;
    } else {
      const MAX_PREVIEW = 300;
      const limit = dbShowAllRows ? rows.length : Math.min(rows.length, MAX_PREVIEW);
      const visibleRows = rows.slice(0, limit);
      let html = visibleRows.map(r => {
        const cells = headers.map(h => {
          let val = r[h];
          if (val === null || val === undefined || String(val).trim() === '') val = '-';
          else if (/^(anno|year|mese|month)$/i.test(String(h).trim())) {
            // Non formattare anno o mese con il punto delle migliaia (es. 2026, non 2.026)
            val = String(val);
          } else if (typeof val === 'number') {
            val = formatNumber(val);
          } else if (typeof val === 'string' && /^\d+([.,]\d+)?$/.test(val.trim())) {
            val = formatNumber(val);
          }
          return `<td>${val}</td>`;
        }).join('');
        return `<tr>${cells}</tr>`;
      }).join('');

      if (!dbShowAllRows && rows.length > MAX_PREVIEW) {
        html += `<tr><td colspan="${headers.length || 1}" style="text-align:center; padding:14px; background:#f8fafc; color:#475569;">${_t('db.preview_note', { max: formatNumber(MAX_PREVIEW), total: formatNumber(rows.length) })} <button type="button" class="btn btn-secondary btn-sm" style="margin-left:8px;" onclick="dbShowAllRows=true; renderDatabaseView();">${_t('db.show_all')}</button></td></tr>`;
      }
      tbody.innerHTML = html;
    }
  }
}

// Export Full Database Table to Excel
function exportDatabaseToExcel() {
  if (!window.hasUserPermission('export')) {
    showToast(_t('users.no_export_perm'));
    return;
  }
  try {
    if (!state.excelData || state.excelData.length === 0) {
      alert('Nessun dato da esportare.');
      return;
    }
    const visibleHeaders = getVisibleDbHeaders();
    const filteredDb = getFilteredRows();
    const sourceRows = (filteredDb && filteredDb.length > 0) ? filteredDb : state.excelData;
    const exportData = sourceRows.map(row => {
      const cleanRow = {};
      visibleHeaders.forEach(h => {
        cleanRow[h] = row[h];
      });
      return cleanRow;
    });
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, state.currentSheet || 'Database');
    const fileName = `Database_Hotel_${(state.currentSheet || 'Dati')}_${Date.now()}.xlsx`;
    XLSX.writeFile(wb, fileName);
    showToast(`Database esportato in '${fileName}'!`);
  } catch (err) {
    console.error('Errore esportazione database:', err);
    alert('Errore durante l\'esportazione del database: ' + err.message);
  }
}

// Event Listeners Setup
function setupEventListeners() {
  // Auth Event Listeners (Login form submit)
  setupAuthEventListeners();

  // 0. Navigation Sidebar (DASHBOARD_BRASIL Style)
  document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      const targetView = item.dataset.view;
      if (targetView) switchView(targetView);
    });
  });

  // 1. Hotel Filter Change & Custom Dropdown Toggle
  const hotelDropdownBtn = document.getElementById('hotelDropdownBtn');
  const hotelDropdownMenu = document.getElementById('hotelDropdownMenu');
  if (hotelDropdownBtn && hotelDropdownMenu) {
    hotelDropdownBtn.addEventListener('click', e => {
      e.stopPropagation();
      hotelDropdownMenu.classList.toggle('open');
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('#customHotelDropdown')) {
        hotelDropdownMenu.classList.remove('open');
      }
    });
  }

  const hotelEl = document.getElementById('hotelFilter');
  if (hotelEl) {
    hotelEl.addEventListener('change', e => {
      state.hotelFilter = e.target.value;
      syncSharedFiltersUI();
      renderAll();
    });
  }

  // Always-visible Global Filter Dock (delegated click handlers for both Operative & Finance modes)
  const globalStructPills = document.getElementById('globalStructurePills');
  if (globalStructPills) {
    globalStructPills.addEventListener('click', e => {
      const btn = e.target.closest('.structure-pill');
      if (!btn) return;
      const val = btn.dataset.value || '';
      if (FIN_DOCK_VIEWS.includes(state.activeView)) {
        if (typeof window.onFinDockHotelClick === 'function') window.onFinDockHotelClick(val);
      } else {
        state.hotelFilter = val;
        if (typeof window.syncFinStateFromOperative === 'function') window.syncFinStateFromOperative('hotel', val);
        syncSharedFiltersUI();
        renderAll();
      }
    });
  }

  const globalYearPills = document.getElementById('globalYearPills');
  if (globalYearPills) {
    globalYearPills.addEventListener('click', e => {
      const btn = e.target.closest('.period-pill');
      if (!btn) return;
      const val = btn.dataset.year !== undefined ? btn.dataset.year : '';
      if (FIN_DOCK_VIEWS.includes(state.activeView)) {
        if (typeof window.onFinDockYearClick === 'function') window.onFinDockYearClick(val || 'ALL');
      } else {
        state.yearFilter = val;
        if (typeof window.syncFinStateFromOperative === 'function') window.syncFinStateFromOperative('year', val);
        syncSharedFiltersUI();
        renderAll();
      }
    });
  }

  const globalMonthPills = document.getElementById('globalMonthPills');
  if (globalMonthPills) {
    globalMonthPills.addEventListener('click', e => {
      const btn = e.target.closest('.period-pill');
      if (!btn) return;
      if (FIN_DOCK_VIEWS.includes(state.activeView)) {
        const val = btn.dataset.period !== undefined ? btn.dataset.period : 'ALL';
        if (typeof window.onFinDockPeriodClick === 'function') window.onFinDockPeriodClick(val);
      } else {
        const val = btn.dataset.month !== undefined ? btn.dataset.month : '';
        state.monthFilter = val;
        if (typeof window.syncFinStateFromOperative === 'function') window.syncFinStateFromOperative('month', val);
        syncSharedFiltersUI();
        renderAll();
      }
    });
  }
  const btnClearGeo = document.getElementById('btnClearClientiGeoFilter');
  if (btnClearGeo) {
    btnClearGeo.addEventListener('click', () => {
      state.countryFilter = '';
      state.regionFilter = '';
      state.activeLevel = 'country';
      const cSelect = document.getElementById('countryFilter');
      if (cSelect) cSelect.value = '';
      document.querySelectorAll('.level-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.level === 'country');
      });
      updateRegionFilter();
      syncSharedFiltersUI();
      renderAll();
    });
  }

  // 2. Level Tabs
  document.querySelectorAll('.level-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.level-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeLevel = btn.dataset.level;
      
      if (state.activeLevel === 'country') {
        // Reset to world
        state.countryFilter = '';
        state.regionFilter = '';
        const cSelect = document.getElementById('countryFilter');
        if (cSelect) cSelect.value = '';
        updateRegionFilter();
      } else if (state.activeLevel === 'region' && !state.countryFilter) {
        // If clicking Regioni without a selected country, default to top country (BRASILE)
        state.countryFilter = getTopCountryInData();
        const cSelect = document.getElementById('countryFilter');
        if (cSelect) cSelect.value = state.countryFilter;
        updateRegionFilter();
      } else if (state.activeLevel === 'province' && !state.countryFilter) {
        const topCountry = getTopCountryInData();
        const normCountry = normalizeStr(topCountry);
        if (normCountry.includes('ita')) {
          state.countryFilter = 'ITALIA';
        } else if (normCountry.includes('bra')) {
          state.countryFilter = 'BRASILE';
        } else {
          state.countryFilter = topCountry;
        }
        const cSelect = document.getElementById('countryFilter');
        if (cSelect && state.countryFilter) cSelect.value = state.countryFilter;
        updateRegionFilter();
      }

      renderAll();
    });
  });

  // 3. Country Filter (Visione 2: Seleziona Stato da Esaminare)
  const countryEl = document.getElementById('countryFilter');
  if (countryEl) {
    countryEl.addEventListener('change', e => {
      const selectedVal = e.target.value;
      state.countryFilter = selectedVal;

      if (!selectedVal) {
        // Reset to World View
        state.activeLevel = 'country';
        state.regionFilter = '';
        document.querySelectorAll('.level-tab').forEach(t => {
          t.classList.toggle('active', t.dataset.level === 'country');
        });
      } else {
        // Switch to Region View of selected country
        state.activeLevel = 'region';
        state.regionFilter = '';
        document.querySelectorAll('.level-tab').forEach(t => {
          t.classList.toggle('active', t.dataset.level === 'region');
        });
      }

      updateRegionFilter();
      renderAll();
    });
  }

  // 4. Reset to World Button
  const btnWorld = document.getElementById('btnBackToWorld');
  if (btnWorld) {
    btnWorld.addEventListener('click', () => {
      state.countryFilter = '';
      state.regionFilter = '';
      state.activeLevel = 'country';
      
      const cSelect = document.getElementById('countryFilter');
      if (cSelect) cSelect.value = '';
      
      document.querySelectorAll('.level-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.level === 'country');
      });

      updateRegionFilter();
      renderAll();
    });
  }

  // 5. Region Filter
  const regEl = document.getElementById('regionFilter');
  if (regEl) {
    regEl.addEventListener('change', e => {
      state.regionFilter = e.target.value;
      renderAll();
    });
  }

  // 6. Year & Month Temporal Filters (Hotel Period)
  const yearEl = document.getElementById('yearFilter');
  if (yearEl) {
    yearEl.addEventListener('change', e => {
      state.yearFilter = e.target.value;
      renderAll();
    });
  }
  const monthEl = document.getElementById('monthFilter');
  if (monthEl) {
    monthEl.addEventListener('change', e => {
      state.monthFilter = e.target.value;
      renderAll();
    });
  }

  // 7. Metric & Aggregation Select
  const metricEl = document.getElementById('metricSelect');
  if (metricEl) {
    metricEl.addEventListener('change', e => {
      state.activeMetric = e.target.value;
      renderAll();
    });
  }
  const aggEl = document.getElementById('aggSelect');
  if (aggEl) {
    aggEl.addEventListener('change', e => {
      state.activeAgg = e.target.value;
      renderAll();
    });
  }

  // 8. Palette & BaseMap
  const palEl = document.getElementById('paletteSelect');
  if (palEl) {
    palEl.addEventListener('change', e => {
      state.activePalette = e.target.value;
      renderAll();
    });
  }
  const baseEl = document.getElementById('baseMapSelect');
  if (baseEl) {
    baseEl.addEventListener('change', e => {
      state.activeBaseMap = e.target.value;
      setBaseMap(e.target.value);
    });
  }

  // 9. Checkboxes
  const chkLabels = document.getElementById('chkPermanentLabels');
  if (chkLabels) {
    chkLabels.addEventListener('change', () => {
      renderAll();
    });
  }
  const chkRegion = document.getElementById('chkRegionBorder');
  if (chkRegion) {
    chkRegion.addEventListener('change', () => {
      renderAll();
    });
  }
  const chkFlou = document.getElementById('chkSpotlightFlou');
  if (chkFlou) {
    chkFlou.addEventListener('change', () => {
      renderAll();
    });
  }

  // 10. Sheet Select
  const sheetEl = document.getElementById('sheetSelector');
  if (sheetEl) {
    sheetEl.addEventListener('change', e => {
      fetchExcelData(e.target.value);
    });
  }

  // 11. Buttons
  const btnExport = document.getElementById('btnExportExcel');
  if (btnExport) btnExport.addEventListener('click', exportMapToExcel);
  document.getElementById('btnReload').addEventListener('click', () => {
    if (!window.hasUserPermission('edit')) {
      showToast(_t('users.no_edit_perm'));
      return;
    }
    fetchExcelData(state.currentSheet, true);
    if (typeof window.reloadFinanceData === 'function') window.reloadFinanceData();
  });

  // Channel Modal Controls
  const btnChannel = document.getElementById('btnChannelModal');
  if (btnChannel) btnChannel.addEventListener('click', openChannelModal);
  
  const btnCloseCh = document.getElementById('btnCloseChannelModal');
  if (btnCloseCh) btnCloseCh.addEventListener('click', closeChannelModal);
  
  const btnCloseChBtn = document.getElementById('btnCloseChannelModalBtn');
  if (btnCloseChBtn) btnCloseChBtn.addEventListener('click', closeChannelModal);

  const btnExportChXlsx = document.getElementById('btnExportChannelExcel');
  if (btnExportChXlsx) btnExportChXlsx.addEventListener('click', exportChannelTableToExcel);

  const btnExportChPdf = document.getElementById('btnExportChannelPdf');
  if (btnExportChPdf) btnExportChPdf.addEventListener('click', exportChannelTableToPdf);

  // Channels Page Export Buttons
  const btnExportChPageXlsx = document.getElementById('btnExportChannelPageExcel');
  if (btnExportChPageXlsx) btnExportChPageXlsx.addEventListener('click', exportChannelTableToExcel);

  const btnExportChPagePdf = document.getElementById('btnExportChannelPagePdf');
  if (btnExportChPagePdf) btnExportChPagePdf.addEventListener('click', exportChannelTableToPdf);

  // All Channels Doughnut Chart Modal Controls
  const btnAllCh = document.getElementById('btnAllChannelsChart');
  if (btnAllCh) btnAllCh.addEventListener('click', openAllChannelsModal);

  const btnCloseAllCh = document.getElementById('btnCloseAllChannelsModal');
  if (btnCloseAllCh) btnCloseAllCh.addEventListener('click', closeAllChannelsModal);

  const btnCloseAllChBtn = document.getElementById('btnCloseAllChannelsModalBtn');
  if (btnCloseAllChBtn) btnCloseAllChBtn.addEventListener('click', closeAllChannelsModal);

  const allChModal = document.getElementById('allChannelsChartModal');
  if (allChModal) {
    allChModal.addEventListener('click', e => {
      if (e.target === allChModal) closeAllChannelsModal();
    });
  }

  // Database Page Controls
  const btnExportDb = document.getElementById('btnExportDbExcel');
  if (btnExportDb) btnExportDb.addEventListener('click', exportDatabaseToExcel);

  const searchDb = document.getElementById('dbTableSearch');
  if (searchDb) searchDb.addEventListener('input', renderDatabaseView);

  const channelModal = document.getElementById('channelModal');
  if (channelModal) {
    channelModal.addEventListener('click', e => {
      if (e.target === channelModal) closeChannelModal();
    });
  }

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeChannelModal();
      closeAllChannelsModal();
      const drawer = document.getElementById('dataDrawer');
      if (drawer && !drawer.classList.contains('closed')) {
        drawer.classList.add('closed');
      }
      if (isMobileViewport() && !document.body.classList.contains('sidebar-collapsed')) {
        setSidebarCollapsed(true, false);
      }
    }
  });

  // 12. Drawer (if present)
  const btnToggleT = document.getElementById('btnToggleTable');
  if (btnToggleT) {
    btnToggleT.addEventListener('click', () => {
      const d = document.getElementById('dataDrawer');
      if (d) d.classList.toggle('closed');
    });
  }
  const btnCloseD = document.getElementById('btnCloseDrawer');
  if (btnCloseD) {
    btnCloseD.addEventListener('click', () => {
      const d = document.getElementById('dataDrawer');
      if (d) d.classList.add('closed');
    });
  }
  const tblFilter = document.getElementById('tableFilter');
  if (tblFilter) {
    tblFilter.addEventListener('input', () => {
      updateDataTable();
    });
  }

  // 13. Export PNG
  const btnPng = document.getElementById('btnExportPng');
  if (btnPng) {
    btnPng.addEventListener('click', () => {
      if (!window.hasUserPermission('export')) {
        showToast(_t('users.no_export_perm'));
        return;
      }
      showLoading('Generazione immagine PNG ad alta risoluzione...');
      const mapSection = document.getElementById('mapSection');
      html2canvas(mapSection, { useCORS: true, allowTaint: true }).then(canvas => {
        const link = document.createElement('a');
        link.download = `Mappa_Hotel_${state.activeLevel}_${Date.now()}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        hideLoading();
      }).catch(err => {
        console.error('Export failed:', err);
        hideLoading();
        alert('Errore durante l\'esportazione PNG.');
      });
    });
  }

  // 14. Drag and Drop
  window.addEventListener('dragover', e => {
    e.preventDefault();
    if (!window.hasUserPermission('edit')) return;
    const dz = document.getElementById('dropZone');
    if (dz) dz.classList.remove('hidden');
  });
  const dzEl = document.getElementById('dropZone');
  if (dzEl) {
    dzEl.addEventListener('dragleave', e => {
      e.preventDefault();
      dzEl.classList.add('hidden');
    });
    dzEl.addEventListener('drop', e => {
      e.preventDefault();
      dzEl.classList.add('hidden');
      if (!window.hasUserPermission('edit')) {
        showToast(_t('users.no_edit_perm'));
        return;
      }
      const file = e.dataTransfer.files[0];
      if (file) parseClientFile(file);
    });
  }
}

function parseClientFile(file) {
  if (!window.hasUserPermission('edit')) {
    showToast(_t('users.no_edit_perm'));
    return;
  }
  showLoading(`Caricamento file ${file.name}...`);
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const data = new Uint8Array(e.target.result);
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheet];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

      let bestRow = 0;
      jsonData.forEach((row, idx) => {
        if (row && row.some(cell => typeof cell === 'string' && /hotel|paese|stato|regione|provincia|clienti|sales|canale|provenienza/i.test(cell))) {
          bestRow = idx;
        }
      });

      const headers = jsonData[bestRow].map(h => String(h || '').trim());
      const detectedCols = {
        hotel: headers.find(h => /hotel|struttura|albergo|resort/i.test(h)) || null,
        year: headers.find(h => /anno|year/i.test(h)) || null,
        month: headers.find(h => /mese|month/i.test(h)) || null,
        country: headers.find(h => /^paese$|^country$|^nazione$/i.test(h)) || headers.find(h => /paese|country|nazione/i.test(h)) || headers.find(h => /^stato$/i.test(h)) || null,
        region: headers.find(h => /regione|region|estado/i.test(h)) || null,
        province: headers.find(h => /^provincia$|^province$/i.test(h)) || headers.find(h => /provincia|province/i.test(h) && !/citta|città/i.test(h)) || null,
        city: headers.find(h => /citta|città|city/i.test(h)) || null,
        channel: headers.find(h => /preovenienza|provenienza|canale|channel|fonte/i.test(h)) || null,
        metrics: headers.filter(h => !/hotel|struttura|albergo|resort|anno|mese|paese|stato|country|regione|region|provincia|citta|città|city|preovenienza|provenienza|canale|channel|fonte/i.test(h)),
        all: headers
      };

      const records = [];

      for (let i = bestRow + 1; i < jsonData.length; i++) {
        const row = jsonData[i];
        if (!row || row.length === 0) continue;
        const item = {};
        let isTotalRow = false;
        headers.forEach((h, cIdx) => {
          let val = row[cIdx];
          if (val !== undefined && val !== null) {
            if (typeof val === 'string') {
              val = val.trim();
              if (/^(totale|total|somma|grand total)$/i.test(val)) {
                isTotalRow = true;
              }
            }
            item[h] = val;
          } else {
            item[h] = null;
          }
        });

        const dimCols = [detectedCols.hotel, detectedCols.country, detectedCols.region, detectedCols.province, detectedCols.city].filter(Boolean);
        const hasDim = dimCols.some(d => item[d] !== null && item[d] !== undefined && String(item[d]).trim() !== '');

        if (hasDim && !isTotalRow) {
          records.push(item);
        }
      }

      state.excelData = records;
      state.columns = detectedCols;

      // Auto-enrich geographic data from city
      enrichGeographicData(state.excelData, state.columns);

      document.getElementById('excelFileName').textContent = file.name;
      document.getElementById('excelFileMeta').textContent = `Caricato da locale | ${records.length} righe`;

      setupControls();
      renderAll();
    } catch (err) {
      alert(`Errore nella lettura del file: ${err.message}`);
    } finally {
      hideLoading();
    }
  };
  reader.readAsArrayBuffer(file);
}

// Helpers
function showLoading(msg = 'Caricamento...') {
  document.getElementById('loadingMessage').textContent = msg;
  document.getElementById('loadingOverlay').classList.remove('hidden');
}

function hideLoading() {
  document.getElementById('loadingOverlay').classList.add('hidden');
}

// App Bootstrap
window.addEventListener('DOMContentLoaded', async () => {
  if (typeof window.applyStaticTranslations === 'function') {
    window.applyStaticTranslations();
  }
  loadPageVisibilityLocal();
  initAuth();
  initMap();
  setupEventListeners();
  initSidebarState();
  await Promise.all([loadUsersFromServer(), loadPageVisibilityFromServer(), loadGeoDatasets()]);
  if (currentUsername) applyRoleRestrictions();
  await fetchExcelData();
});
