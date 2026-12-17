/** Our own failure response, in the same shape as the Selvas responses. */
export function fail(message, transactionId = '', httpStatus = 200) {
  return Response.json(
    { status: 'fail', code: 1, message, transaction_id: transactionId },
    { status: httpStatus, headers: { 'Cache-Control': 'no-store' } },
  );
}

/** Returns the Selvas response to the caller with the same body and HTTP status. */
export function passThrough({ httpStatus, data }) {
  return Response.json(data, {
    status: httpStatus,
    headers: { 'Cache-Control': 'no-store' },
  });
}
