// Client-side Google Drive Auto-Sync using Google Identity Services (GIS)
// Scope: drive.file (minimal permission — can ONLY access momentum-fitness-sync.json created by this app)

window.MOMENTUM_DRIVE = (() => {
  const CFG_KEY = 'momentum_drive_config_v1';
  const FILE_NAME = 'momentum-fitness-sync.json';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';

  let accessToken = null;
  let tokenExpiresAt = 0;
  let tokenClient = null;
  let cachedFileId = null;
  let statusListeners = [];

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      return raw ? JSON.parse(raw) : { clientId: '', enabled: false, lastSyncAt: null };
    } catch {
      return { clientId: '', enabled: false, lastSyncAt: null };
    }
  }

  let config = loadConfig();

  function saveConfig() {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(config));
    } catch (_) {}
  }

  function notify(status, message) {
    statusListeners.forEach((fn) => fn({ status, message, lastSyncAt: config.lastSyncAt, connected: hasValidToken() }));
  }

  function onStatus(fn) {
    statusListeners.push(fn);
  }

  function getConfig() {
    return { ...config, connected: hasValidToken() };
  }

  function setClientId(clientId) {
    config.clientId = (clientId || '').trim();
    tokenClient = null;
    cachedFileId = null;
    saveConfig();
  }

  function hasValidToken() {
    return Boolean(accessToken && Date.now() < tokenExpiresAt - 30000);
  }

  function ensureGisReady() {
    return Boolean(window.google && window.google.accounts && window.google.accounts.oauth2);
  }

  function requestToken(interactive = true) {
    return new Promise((resolve, reject) => {
      if (hasValidToken()) return resolve(accessToken);
      if (!config.clientId) return reject(new Error('Missing Google Client ID'));
      if (!navigator.onLine) return reject(new Error('Offline'));
      if (!ensureGisReady()) return reject(new Error('Google Sign-In script still loading — try again in a second'));

      tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: config.clientId,
        scope: SCOPE,
        callback: (resp) => {
          if (resp.error) {
            reject(new Error(resp.error_description || resp.error));
            return;
          }
          accessToken = resp.access_token;
          tokenExpiresAt = Date.now() + (Number(resp.expires_in) || 3500) * 1000;
          config.enabled = true;
          saveConfig();
          resolve(accessToken);
        }
      });

      tokenClient.requestAccessToken({ prompt: interactive ? '' : 'none' });
    });
  }

  async function driveFetch(url, options = {}) {
    if (!hasValidToken()) throw new Error('Not signed in to Google Drive');
    const res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(options.headers || {})
      }
    });
    if (res.status === 401) {
      accessToken = null;
      tokenExpiresAt = 0;
      throw new Error('Session expired — tap Reconnect Drive');
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Drive error ${res.status}: ${txt.slice(0, 120)}`);
    }
    return res;
  }

  async function findFileId() {
    if (cachedFileId) return cachedFileId;
    const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,name,modifiedTime)`);
    const data = await res.json();
    if (data.files && data.files.length > 0) {
      cachedFileId = data.files[0].id;
      return cachedFileId;
    }
    return null;
  }

  async function downloadJson(fileId) {
    const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
    return res.json();
  }

  async function uploadJson(stateObj, existingFileId) {
    const jsonBody = JSON.stringify(stateObj, null, 2);
    if (existingFileId) {
      await driveFetch(`https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: jsonBody
      });
      return existingFileId;
    }

    // Create new file via multipart upload
    const boundary = 'momentum_sync_boundary_' + Date.now();
    const metadata = JSON.stringify({ name: FILE_NAME, mimeType: 'application/json' });
    const multipart =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${jsonBody}\r\n` +
      `--${boundary}--`;

    const res = await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipart
    });
    const created = await res.json();
    cachedFileId = created.id;
    return cachedFileId;
  }

  // Bidirectional sync: compares updatedAt timestamps between phone and Google Drive
  async function syncNow(localState, onApplyRemote, { interactive = false } = {}) {
    if (!config.clientId) return { ok: false, reason: 'no_client_id' };
    if (!navigator.onLine) {
      notify('offline', 'Offline — saved locally');
      return { ok: false, reason: 'offline' };
    }

    try {
      notify('syncing', 'Syncing with Google Drive…');
      await requestToken(interactive);
      const fileId = await findFileId();

      if (fileId) {
        const remote = await downloadJson(fileId);
        const remoteTs = remote && remote.updatedAt ? Date.parse(remote.updatedAt) : 0;
        const localTs = localState && localState.updatedAt ? Date.parse(localState.updatedAt) : 0;

        if (remote && remoteTs > localTs) {
          onApplyRemote(remote);
          config.lastSyncAt = new Date().toISOString();
          saveConfig();
          notify('synced', 'Restored newer backup from Drive');
          return { ok: true, direction: 'pulled' };
        }
      }

      await uploadJson(localState, fileId);
      config.lastSyncAt = new Date().toISOString();
      saveConfig();
      notify('synced', 'Synced to Google Drive');
      return { ok: true, direction: 'pushed' };
    } catch (err) {
      notify('error', err.message || 'Sync paused — tap Reconnect');
      return { ok: false, error: err.message };
    }
  }

  function disconnect() {
    if (accessToken && window.google && window.google.accounts && window.google.accounts.oauth2) {
      try { window.google.accounts.oauth2.revoke(accessToken); } catch (_) {}
    }
    accessToken = null;
    tokenExpiresAt = 0;
    cachedFileId = null;
    config.enabled = false;
    saveConfig();
    notify('idle', 'Disconnected from Google Drive');
  }

  return {
    getConfig,
    setClientId,
    onStatus,
    syncNow,
    disconnect,
    hasValidToken
  };
})();
