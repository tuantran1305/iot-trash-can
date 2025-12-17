const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));

class ThingsBoardClient {
  constructor({ baseUrl, username, password, deviceId }) {
    this.baseUrl = baseUrl;
    this.username = username;
    this.password = password;
    this.deviceId = deviceId;
    this.token = null;
    this.tokenExpiry = 0;
    this.deviceAccessToken = null;
  }

  async ensureToken() {
    const now = Date.now();
    if (this.token && now < this.tokenExpiry - 60000) return;
    const resp = await fetch(`${this.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: this.username, password: this.password })
    });
    if (!resp.ok) throw new Error('Login failed');
    const json = await resp.json();
    this.token = json.token;
    // ThingsBoard returns JWT with exp; if missing, fallback to 1h
    try {
      const [, payload] = this.token.split('.');
      const decoded = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
      if (decoded && decoded.exp) {
        this.tokenExpiry = decoded.exp * 1000;
      } else {
        this.tokenExpiry = now + 60 * 60 * 1000;
      }
    } catch {
      this.tokenExpiry = now + 60 * 60 * 1000;
    }
  }

  async getSharedAttributes(keys=[]) {
    // Try tenant REST first
    try {
      await this.ensureToken();
      // Your data is in telemetry (timeseries), fetch latest values for keys
      const keysParam = (keys && keys.length) ? keys.join(',') : 'id1,id2,id3';
      const url = `${this.baseUrl}/api/plugins/telemetry/DEVICE/${this.deviceId}/values/timeseries?keys=${encodeURIComponent(keysParam)}&limit=1`;
      const resp = await fetch(url, { headers: { 'X-Authorization': `Bearer ${this.token}` } });
      if (!resp.ok) {
        const txt = await resp.text();
        throw new Error(`REST timeseries fetch failed: ${resp.status} ${txt}`);
      }
      const json = await resp.json();
      // json like { id1: [{ts, value}], id2: [...], ... }
      const aggregate = {};
      for (const k of Object.keys(json)) {
        const arr = json[k];
        if (Array.isArray(arr) && arr.length > 0) {
          let v = arr[0].value;
          try { v = typeof v === 'string' ? JSON.parse(v) : v; } catch {}
          aggregate[k] = v;
        }
      }
      if (Object.keys(aggregate).length > 0) return aggregate;
      throw new Error('No telemetry found for requested keys');
    } catch (e) {
      // Fallback to device access token via HTTP API v1 (telemetry latest)
      try {
        await this.ensureToken();
        if (!this.deviceAccessToken) {
          // Get device credentials (requires proper tenant/customer permissions)
          const credUrl = `${this.baseUrl}/api/device/${this.deviceId}/credentials`;
          const credResp = await fetch(credUrl, { headers: { 'X-Authorization': `Bearer ${this.token}` } });
          if (!credResp.ok) {
            const t = await credResp.text();
            throw new Error(`Cannot read device credentials: ${credResp.status} ${t}`);
          }
          const creds = await credResp.json();
          this.deviceAccessToken = creds.credentialsId;
        }
        const v1Url = `${this.baseUrl}/api/v1/${this.deviceAccessToken}/telemetry`; // fetch last 24h telemetry, then pick latest keys
        const v1Resp = await fetch(v1Url);
        if (!v1Resp.ok) {
          const t = await v1Resp.text();
          throw new Error(`Device telemetry fetch failed: ${v1Resp.status} ${t}`);
        }
        const v1Json = await v1Resp.json();
        // v1 telemetry response may be an array of entries or object keyed by ts; normalize
        const desired = (keys && keys.length) ? keys : ['id1','id2','id3'];
        const out = {};
        const pushEntry = (entry) => {
          for (const k of desired) {
            if (entry[k] !== undefined && out[k] === undefined) {
              try {
                out[k] = typeof entry[k] === 'string' ? JSON.parse(entry[k]) : entry[k];
              } catch {
                out[k] = entry[k];
              }
            }
          }
        };
        if (Array.isArray(v1Json)) {
          // iterate newest first if possible
          for (let i = v1Json.length - 1; i >= 0; i--) pushEntry(v1Json[i]);
        } else if (typeof v1Json === 'object' && v1Json) {
          // entries keyed by timestamps
          const tsKeys = Object.keys(v1Json).sort((a,b)=>Number(a)-Number(b));
          for (let i = tsKeys.length - 1; i >= 0; i--) pushEntry(v1Json[tsKeys[i]]);
        }
        if (Object.keys(out).length === 0) {
          throw new Error('No telemetry found via device API v1');
        }
        return out;
      } catch (fallbackErr) {
        throw new Error(fallbackErr.message || e.message || 'Failed to fetch attributes');
      }
    }
  }

  async saveSharedAttributes(payload) {
    await this.ensureToken();
    const url = `${this.baseUrl}/api/plugins/telemetry/DEVICE/${this.deviceId}/attributes/SHARED_SCOPE`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Authorization': `Bearer ${this.token}`
      },
      body: JSON.stringify(payload)
    });
    if (!resp.ok) throw new Error('Failed to save attributes');
    return true;
  }
}

module.exports = { ThingsBoardClient };