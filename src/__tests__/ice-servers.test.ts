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

test('rotation reuses the exact active label and returns only TURN credentials', async () => {
  process.env.METERED_APP = 'taxmate-test';
  process.env.METERED_SECRET_KEY = 'private-key';
  global.fetch = jest.fn().mockImplementationOnce(async (url: string) => {
    const label = new URL(url).searchParams.get('label');
    expect(label).toMatch(/^taxmate-[0-9a-f]{24}$/);
    return Response.json({data:[
      {label:'different',expired:false,apiKey:'wrong'},
      {label,expired:true,apiKey:'expired'},
      {label,expired:false,apiKey:'active'},
    ]});
  }).mockResolvedValueOnce(Response.json([{urls:'turns:global.relay.metered.ca:443',username:'user',credential:'temporary'}]));
  const servers = await getIceServers(Date.now()+1000);
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(global.fetch).toHaveBeenLastCalledWith(expect.stringContaining('apiKey=active'),expect.anything());
  expect(servers[1].credential).toBe('temporary');
  expect(JSON.stringify(servers)).not.toMatch(/private-key|active/);
});

test('cron rejects anonymous use and coalesces concurrent rotations', async () => {
  process.env.CRON_SECRET = 'cron';
  process.env.METERED_APP = 'taxmate-test';
  process.env.METERED_SECRET_KEY = 'private-key';
  const {GET} = await import('@/app/api/cron/relay/route');
  global.fetch = jest.fn().mockResolvedValueOnce(Response.json({data:[]}))
    .mockResolvedValueOnce(Response.json({apiKey:'private'}));
  const url = 'https://example.org/api/cron/relay';
  expect((await GET(new Request(url))).status).toBe(401);
  const run = () => GET(new Request(url,{headers:{Authorization:'Bearer cron'}}));
  expect((await Promise.all([run(),run()])).map(r=>r.status)).toEqual([204,204]);
  expect(global.fetch).toHaveBeenCalledTimes(2);
  expect(global.fetch).toHaveBeenLastCalledWith(expect.anything(),expect.objectContaining({
    body:expect.stringContaining('"expiryInSeconds":172800')
  }));
});
