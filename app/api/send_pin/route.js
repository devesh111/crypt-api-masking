import { fail, passThrough } from '@/lib/http';
import { BASE_FIELDS, readInput, clientIp, clientUserAgent } from '@/lib/request';
import { UpstreamError, buildOtpBody, checkUserProfile, sendOtp } from '@/lib/selvas';

export const dynamic = 'force-dynamic';

const PREPAID = 2;
const POSTPAID = 1;

export async function GET(request) {
  const { params, authorization, error } = readInput(request, BASE_FIELDS);
  if (error) return error;

  try {
    // Step 2: check the user profile
    const profile = await checkUserProfile(params, authorization);

    const subsType = Number(profile.data.subsType);
    if (subsType === PREPAID) {
      return fail('Invalid MSISDN - 001', params.transaction_id);
    }
    // No OTP without a postpaid subsType: return the profile response as received
    if (subsType !== POSTPAID) return passThrough(profile);

    // Step 3: postpaid only, send the OTP
    const body = buildOtpBody(params, {
      userAgent: clientUserAgent(request),
      remoteIp: clientIp(request),
    });
    return passThrough(await sendOtp(body, authorization));
  } catch (err) {
    if (err instanceof UpstreamError) {
      return fail(err.message, params.transaction_id, err.httpStatus);
    }
    console.error('send_pin failed:', err);
    return fail('Internal server error', params.transaction_id, 500);
  }
}
