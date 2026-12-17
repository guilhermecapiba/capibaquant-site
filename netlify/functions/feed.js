// GET /api/feed - Authenticated server-side proxy for capibaquant_feed.json
const { verifyActiveSubscriber } = require('./_auth');

exports.handler = async function (event) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store, max-age=0'
  };
  try {
    const auth = await verifyActiveSubscriber(event);
    if (!auth.ok) {
      return {
        statusCode: auth.statusCode,
        headers,
        body: JSON.stringify({ error: auth.error })
      };
    }

    const feedUrl =
      process.env.CAPIBAQUANT_FEED_URL ||
      'https://raw.githubusercontent.com/guilhermecapiba/capibaquant-data/main/capibaquant_feed.json';
    const ghToken = process.env.GITHUB_READ_TOKEN || '';

    const fetchHeaders = { 'Accept': 'application/json', 'User-Agent': 'CapibaQuant-Netlify-Proxy/1.0' };
    if (ghToken) {
      fetchHeaders['Authorization'] = 'token ' + ghToken;
    }

    const upstream = await fetch(feedUrl, { headers: fetchHeaders });
    if (!upstream.ok) {
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({ error: 'upstream_feed_unavailable', upstreamStatus: upstream.status })
      };
    }

    const rawJson = await upstream.text();
    return {
      statusCode: 200,
      headers,
      body: rawJson
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'internal_feed_proxy_error' })
    };
  }
};
