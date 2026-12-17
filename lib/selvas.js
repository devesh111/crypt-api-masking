import { config } from './config.js';

export class UpstreamError extends Error {
  constructor(message, httpStatus) {
    super(message);
    this.httpStatus = httpStatus;
  }
}

async function call(url, options) {
  let response;
  let text;
  try {
    response = await fetch(url, {
      ...options,
      cache: 'no-store',
      signal: AbortSignal.timeout(config.timeoutMs),
    });
    text = await response.text();
  } catch (error) {
    // Log the cause only: never log headers or parameters here.
    console.error('Selvas request failed:', url.pathname, error.name, error.cause?.code ?? '');
    if (error.name === 'TimeoutError') {
      throw new UpstreamError('Upstream request timed out', 504);
    }
    throw new UpstreamError('Unable to reach upstream service', 502);
  }

  // Debug log (Authorization is not logged, otp is masked). Remove after debugging.
  console.log(
    '[selvas]', options.method, url.href,
    options.body ?? '',
    '->', response.status, text.slice(0, 2000),
  );

  try {
    const data = JSON.parse(text);
    if (data && typeof data === 'object') {
      return { httpStatus: response.status, data };
    }
  } catch {
    // handled below
  }
  console.error('Selvas returned a non-JSON response:', url.pathname, response.status);
  throw new UpstreamError(`Invalid response from upstream service (HTTP ${response.status})`, 502);
}

function postJson(path, body, authorization) {
  return call(new URL(path, config.baseUrl), {
    method: 'POST',
    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function checkUserProfile(params, authorization) {
  return postJson(config.paths.checkUserProfile, params, authorization);
}

/** Body shared by send-otp and verify-otp. */
export function buildOtpBody(params, { userAgent, remoteIp }) {
  return {
    service_id: params.service_id,
    msisdn: params.msisdn,
    partner_id: params.partner_id,
    transaction_id: `T-${params.transaction_id}`,
    user_agent: userAgent,
    remote_ip: remoteIp,
    ...config.campaign,
    click_id: params.transaction_id,
  };
}

export function sendOtp(body, authorization) {
  return postJson(config.paths.sendOtp, body, authorization);
}

export function verifyOtp(body, authorization) {
  return postJson(config.paths.verifyOtp, body, authorization);
}