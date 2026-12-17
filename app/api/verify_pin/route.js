import { fail, passThrough } from '@/lib/http';
import { BASE_FIELDS, readInput, clientIp, clientUserAgent } from '@/lib/request';
import { UpstreamError, buildOtpBody, verifyOtp } from '@/lib/selvas';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { params, authorization, error } = readInput(request, [...BASE_FIELDS, 'otp']);
  if (error) return error;

  try {
    const body = {
      ...buildOtpBody(params, {
        userAgent: clientUserAgent(request),
        remoteIp: clientIp(request),
      }),
      otp: params.otp,
    };
    return passThrough(await verifyOtp(body, authorization));
  } catch (err) {
    if (err instanceof UpstreamError) {
      return fail(err.message, params.transaction_id, err.httpStatus);
    }
    console.error('verify_pin failed:', err);
    return fail('Internal server error', params.transaction_id, 500);
  }
}
