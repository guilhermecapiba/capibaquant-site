// GET /api/session - Validates Bearer JWT + active status in public.assinantes
const { verifyActiveSubscriber } = require('./_auth');

exports.handler = async function (event) {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'private, no-store, max-age=0'
  };
  try {
    const res = await verifyActiveSubscriber(event);
    return {
      statusCode: res.statusCode,
      headers,
      body: JSON.stringify(res)
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ ok: false, error: 'internal_session_error' })
    };
  }
};
