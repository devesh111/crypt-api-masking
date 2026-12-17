// End-to-end tests against a local mock of the Selvas API. Run `npm run build` first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';

const APP_PORT = 3999;
const AUTH = 'Bearer test-token';
let mock, app, calls = [], reply;

before(async () => {
  mock = http.createServer({ maxHeaderSize: 1048576 }, async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const url = new URL(req.url, 'http://mock');
    const call = {
      method: req.method,
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      auth: req.headers.authorization,
      body: raw ? JSON.parse(raw) : null,
    };
    calls.push(call);
    const { status = 200, body } = reply(call);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  });
  await new Promise((ok) => mock.listen(0, '127.0.0.1', ok));

  app = spawn(
    process.execPath,
    ['--max-http-header-size=1048576', 'node_modules/next/dist/bin/next', 'start', '-p', String(APP_PORT)],
    {
      env: { ...process.env, SELVAS_BASE_URL: `http://127.0.0.1:${mock.address().port}` },
      stdio: 'ignore',
    },
  );
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`http://127.0.0.1:${APP_PORT}/`);
      return;
    } catch {
      await new Promise((ok) => setTimeout(ok, 200));
    }
  }
  throw new Error('app did not start');
});

after(() => {
  app?.kill();
  mock?.close();
});

const input = {
  service_id: '7578267d-6aee',
  msisdn: '+965 1234&5=6#7?%',
  partner_id: 'ünï-çødé/\\"\'<>',
  transaction_id: 'abc+123 ==',
};

async function get(path, params, headers = { Authorization: AUTH, 'User-Agent': 'TestAgent/1.0' }) {
  calls = [];
  const res = await fetch(`http://127.0.0.1:${APP_PORT}${path}?${new URLSearchParams(params)}`, { headers });
  return { status: res.status, data: await res.json() };
}

const ok = (message) => ({ status: 'success', code: 0, message, transaction_id: 'x' });
const bad = (message) => ({ status: 'fail', code: 1, message, transaction_id: 'x' });
const profile = (subsType) => (call) =>
  call.method === 'GET'
    ? { body: { ...ok('New User'), subsType } }
    : { body: ok('OTP sent successfully') };

test('postpaid: checks profile, then sends OTP', async () => {
  reply = profile(1);
  const res = await get('/api/send_pin', input);
  assert.deepEqual(res, { status: 200, data: ok('OTP sent successfully') });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].path, '/api/v1/kw/ooredoo/check_user_profile');
  assert.deepEqual(calls[0].query, input);
  assert.equal(calls[0].auth, AUTH);
  assert.equal(calls[1].path, '/api/service/send-otp');
  assert.equal(calls[1].auth, AUTH);
  assert.deepEqual(calls[1].body, {
    ...input,
    transaction_id: `T-${input.transaction_id}`,
    user_agent: 'TestAgent/1.0',
    remote_ip: '127.0.0.1',
    pub_id: 'Pub-CM',
    pub_campaignid: 'Camp-CM0',
    cpa: '4.50',
    click_id: input.transaction_id,
  });
});

test('prepaid: Invalid MSISDN - 001 and no OTP', async () => {
  reply = profile(2);
  const res = await get('/api/send_pin', input);
  assert.deepEqual(res.data, {
    status: 'fail', code: 1, message: 'Invalid MSISDN - 001', transaction_id: input.transaction_id,
  });
  assert.equal(calls.length, 1);
});

test('profile failure is returned unchanged', async () => {
  reply = () => ({ body: bad('Already Subscribed') });
  const res = await get('/api/send_pin', input);
  assert.deepEqual(res.data, bad('Already Subscribed'));
  assert.equal(calls.length, 1);
});

test('send-otp failure keeps body and HTTP status', async () => {
  reply = (call) =>
    call.method === 'GET' ? profile(1)(call) : { status: 400, body: bad('Invalid MSISDN') };
  assert.deepEqual(await get('/api/send_pin', input), { status: 400, data: bad('Invalid MSISDN') });
});

test('verify_pin: success and failure are returned unchanged', async () => {
  for (const body of [{ ...ok('OTP Validated Successfully'), extra: 'kept' }, bad('Invalid OTP')]) {
    reply = () => ({ body });
    const res = await get('/api/verify_pin', { ...input, otp: '0042' });
    assert.deepEqual(res.data, body);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].path, '/api/service/verify-otp');
    assert.equal(calls[0].body.otp, '0042');
    assert.equal(calls[0].body.transaction_id, `T-${input.transaction_id}`);
  }
});

test('long values are accepted', async () => {
  reply = profile(1);
  const long = { ...input, service_id: 'a'.repeat(100_000) };
  const res = await get('/api/send_pin', long);
  assert.equal(res.status, 200);
  assert.equal(calls[1].body.service_id.length, 100_000);
});

test('missing header or parameter is rejected before calling Selvas', async () => {
  const noHeader = await get('/api/send_pin', input, {});
  assert.equal(noHeader.status, 200);
  assert.equal(noHeader.data.message, 'Missing: Authorization header');
  const noOtp = await get('/api/verify_pin', input);
  assert.equal(noOtp.status, 200);
  assert.equal(noOtp.data.message, 'Missing: otp');
  assert.equal(calls.length, 0);
});

test('non-JSON upstream response gives a 502 fail response', async () => {
  reply = () => ({ status: 500, body: '<html>error</html>' });
  const res = await get('/api/send_pin', input);
  assert.equal(res.status, 502);
  assert.equal(res.data.status, 'fail');
});
