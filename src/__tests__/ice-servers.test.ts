/** @jest-environment node */
import {getIceServers} from '@/lib/backend/ice-servers';

const env = process.env;
const originalFetch = global.fetch;
beforeEach(() => { process.env = {} as NodeJS.ProcessEnv; });
afterEach(() => { process.env = env; global.fetch = originalFetch; jest.restoreAllMocks(); });

test('unconfigured servers support direct calls', async () => {
  expect(await getIceServers(Date.now())).toEqual([{urls:expect.stringMatching(/^stun:/)}]);
});
test('coturn generates distinct temporary credentials and filters unsafe addresses', async () => {
  process.env.TURN_SHARED_SECRET = 'server-only-secret';
  process.env.TURN_URLS = 'https://other,turns:relay.example:443?transport=tcp,turn:relay.example:53';
  const a = (await getIceServers(Date.now() + 10000000))[1];
  const b = (await getIceServers(Date.now() + 10000000))[1];
  expect(a.urls).toEqual(['turns:relay.example:443?transport=tcp']);
  expect(a.credential).not.toBe(b.credential);
  expect(JSON.stringify(a)).not.toContain(process.env.TURN_SHARED_SECRET);
  expect(Number(a.username?.split(':')[0])).toBeLessThanOrEqual(Date.now()/1000+7200);
});
test('cloud relay returns only usable ephemeral values', async () => {
  process.env.TURN_KEY_ID = 'demo';
  process.env.TURN_API_TOKEN = 'provider-secret';
  global.fetch = jest.fn().mockResolvedValue(Response.json({iceServers:[
    {urls:['turn:relay.net:53?transport=udp','turn:relay.net:3478'],username:'u',credential:'c',other:'secret'},
  ]}));
  expect((await getIceServers(Date.now()+1000))[1]).toEqual({urls:['turn:relay.net:3478'],username:'u',credential:'c'});
  expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/demo/credentials/'),expect.objectContaining({body:'{"ttl":60}',cache:'no-store'}));
});
test('provider outage still permits a direct call', async () => {
  process.env.TURN_KEY_ID = 'demo';
  process.env.TURN_API_TOKEN = 'token';
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  global.fetch = jest.fn().mockRejectedValue(new Error());
  expect(await getIceServers(Date.now())).toHaveLength(1);
});

test('metered exposes only temporary credentials and supports TURN over TLS', async () => {
  process.env.METERED_APP = 'taxmate-test';
  process.env.METERED_SECRET_KEY = 'private-key';
  global.fetch = jest.fn().mockResolvedValueOnce(Response.json({apiKey:'other-key'}))
    .mockResolvedValueOnce(Response.json([{urls:'turns:standard.relay.metered.ca:443?transport=tcp',username:'session',credential:'temporary'}]));
  const servers = await getIceServers(Date.now()+1000);
  expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('taxmate-test.metered.live/'),expect.objectContaining({body:'{"expiryInSeconds":60}'}));
  expect(servers[1].credential).toBe('temporary');
  expect(servers[1].urls).toContain('turns:standard.relay.metered.ca:443?transport=tcp');
  expect(JSON.stringify(servers)).not.toMatch(/private-key|other-key/);
});

test('a rejoin uses only an active credential for the same appointment', async () => {
  process.env.METERED_APP = 'taxmate-test';
  process.env.METERED_SECRET_KEY = 'private-key';
  global.fetch = jest.fn().mockImplementationOnce(async (url: string) => {
    const label = new URL(url).searchParams.get('label');
    expect(label).toMatch(/^tm-[0-9a-f]{32}$/);
    return Response.json({data:[
      {label:'different',expired:false,apiKey:'wrong-room'},
      {label,expired:true,apiKey:'expired'},
      {label,expired:false,apiKey:'active'},
    ]});
  }).mockResolvedValueOnce(Response.json([{urls:'turn:global.relay.metered.ca:80',username:'session',credential:'temporary'}]));
  const servers = await getIceServers(Date.now()+1000,'private-room');
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(global.fetch).toHaveBeenLastCalledWith(expect.stringContaining('apiKey=active'),expect.anything());
  expect(servers[1].credential).toBe('temporary');
});
