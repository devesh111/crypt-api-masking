export const config = {
  baseUrl: process.env.SELVAS_BASE_URL || 'https://selapi.selvasportal.com:444',
  timeoutMs: Number(process.env.SELVAS_TIMEOUT_MS) || 30000,
  paths: {
    checkUserProfile: '/api/v1/kw/ooredoo/check_user_profile',
    sendOtp: '/api/service/send-otp',
    verifyOtp: '/api/service/verify-otp',
  },
  // Fixed values sent with send-otp and verify-otp
  campaign: {
    pub_id: 'Pub-CM',
    pub_campaignid: 'Camp-CM0',
    cpa: '4.50',
  },
};
