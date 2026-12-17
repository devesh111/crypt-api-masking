import { fail } from './http.js';

export const BASE_FIELDS = ['service_id', 'msisdn', 'partner_id', 'transaction_id'];

/**
 * Reads the query parameters and Authorization header.
 * Values are not validated or altered beyond normal URL decoding.
 * Returns either { params, authorization } or { error: Response }.
 */
export function readInput(request, fields) {
  const query = new URL(request.url).searchParams;
  const transactionId = query.get('transaction_id') ?? '';

  const authorization = request.headers.get('authorization');
  const missing = fields.filter((name) => !query.get(name));
  if (!authorization) missing.unshift('Authorization header');
  if (missing.length > 0) {
    return { error: fail(`Missing: ${missing.join(', ')}`, transactionId) };
  }

  const params = Object.fromEntries(fields.map((name) => [name, query.get(name)]));
  return { params, authorization };
}

export function clientUserAgent(request) {
  return request.headers.get('user-agent') ?? '';
}

/**
 * Client IP. Next.js fills x-forwarded-for from the socket when no proxy sets it.
 * These headers can be spoofed unless a trusted proxy in front overwrites them.
 */
export function clientIp(request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    '';
  return ip.replace(/^::ffff:/, '');
}
