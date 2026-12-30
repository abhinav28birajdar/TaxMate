import { createHmac, randomUUID } from 'node:crypto';

const stun = { urls: 'stun:stun.l.google.com:19302' };
const validRelay = (url: unknown): url is string =>
  typeof url === 'string' && /^turns?:(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::(?!53(?:\?|$))\d{1,5})?(?:\?transport=(?:tcp|udp))?$/i.test(url);

// Only issue relay credentials after checking appointment membership and time.
export async function getIceServers(expires: number): Promise<RTCIceServer[]> {
  const ttl = Math.min(7200, Math.max(60, Math.ceil((expires - Date.now()) / 1000)));
  const { TURN_KEY_ID, TURN_API_TOKEN, TURN_KEY_API_TOKEN, TURN_URLS, TURN_SHARED_SECRET } = process.env;
  const token = TURN_KEY_API_TOKEN || TURN_API_TOKEN;
  const urls = TURN_URLS?.split(',').map(s => s.trim()).filter(validRelay);
  if (urls?.length && TURN_SHARED_SECRET) {
    const username = String(Math.floor(Date.now() / 1000) + ttl) + ':' + randomUUID();
    const credential = createHmac('sha1', TURN_SHARED_SECRET).update(username).digest('base64');
    return [stun, { urls, username, credential }];
  }
  const { METERED_APP, METERED_SECRET_KEY } = process.env;
  if (METERED_APP && METERED_SECRET_KEY && /^[a-z0-9][a-z0-9-]{0,61}$/i.test(METERED_APP)) {
    try {
      // The provider's API uses a query parameter. Never log a request URL or error.
      const endpoint = 'https://' + METERED_APP + '.metered.live/api/v1/turn/credential';
      const res = await fetch(endpoint + '?secretKey=' + encodeURIComponent(METERED_SECRET_KEY), {
        method:'POST', headers:{'Content-Type':'application/json'}, redirect:'error',
        cache:'no-store', signal:AbortSignal.timeout(4500), body:JSON.stringify({expiryInSeconds:ttl}),
      });
      if (!res.ok) throw new Error();
      const {apiKey} = await res.json();
      if (typeof apiKey !== 'string' || !apiKey) throw new Error();
      // Metered assigns different hosts by plan and region. Use the ICE list
      // bound to this short-lived credential, never the workspace key.
      const ice = await fetch(endpoint+'s?apiKey='+encodeURIComponent(apiKey),{
        cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4500)
      });
      if (!ice.ok) throw new Error();
      const servers: RTCIceServer[]=[];
      for (const {urls,username,credential} of await ice.json()){
        const list=(Array.isArray(urls)?urls:[urls]).filter(validRelay);
        if(list.length && typeof username==='string' && username && typeof credential==='string' && credential){
          servers.push({urls:list,username,credential});
        }
      }
      if(!servers.length) throw new Error();
      return [stun,...servers];
    } catch {
      console.warn('TURN unavailable. Falling back to direct connections.');
      return [stun];
    }
  }
  if (!TURN_KEY_ID || !token) return [stun];
  try {
    const res = await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/' +
      encodeURIComponent(TURN_KEY_ID) + '/credentials/generate-ice-servers', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl }), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) throw new Error();
    const { iceServers } = await res.json();
    const relays: RTCIceServer[] = [];
    for (const {urls, username, credential} of iceServers) {
      const filtered = (Array.isArray(urls) ? urls : [urls]).filter(validRelay);
      if (filtered.length && typeof username === 'string' && username && typeof credential === 'string' && credential) {
        relays.push({ urls: filtered, username, credential });
      }
    }
    if (relays.length) return [stun, ...relays];
    throw new Error();
  } catch {
    console.warn('TURN unavailable. Falling back to direct connections.');
    return [stun];
  }
}
