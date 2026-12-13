const crypto = require('crypto');
const User = require('../models/User');

let cachedAccessToken = null;
let cachedTokenExpiryMs = 0;

function getServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw || typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) return null;
    return parsed;
  } catch (err) {
    console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON:', err.message);
    return null;
  }
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getAccessToken(sa) {
  const now = Date.now();
  if (cachedAccessToken && now < cachedTokenExpiryMs - 60_000) {
    return cachedAccessToken;
  }

  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${unsigned}.${signature}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`FCM OAuth token error (${res.status}): ${text}`);
  }
  const data = await res.json();
  cachedAccessToken = data.access_token;
  cachedTokenExpiryMs = now + (Number(data.expires_in) || 3600) * 1000;
  return cachedAccessToken;
}

/**
 * Sends a Firebase Cloud Messaging HTTP v1 push notification to all registered tokens
 * for [userId]. Safe no-op if FIREBASE_SERVICE_ACCOUNT_JSON is not configured.
 */
async function sendPushToUser({ userId, title, body, data = {} }) {
  const sa = getServiceAccount();
  if (!sa || !userId) return;

  try {
    const user = await User.findById(userId).select('fcmTokens').lean();
    const tokens = Array.isArray(user?.fcmTokens) ? user.fcmTokens.filter(Boolean) : [];
    if (tokens.length === 0) return;

    const accessToken = await getAccessToken(sa);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
    const staleTokens = [];

    const stringData = {};
    for (const [k, v] of Object.entries(data || {})) {
      if (v !== undefined && v !== null) stringData[k] = String(v);
    }

    await Promise.all(
      tokens.map(async (token) => {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token,
              notification: { title, body },
              data: stringData,
              android: { priority: 'high' },
            },
          }),
          signal: AbortSignal.timeout(10_000),
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          if (errText.includes('UNREGISTERED') || errText.includes('INVALID_ARGUMENT')) {
            staleTokens.push(token);
          } else {
            console.error(`FCM send failed (${res.status}):`, errText);
          }
        }
      })
    );

    if (staleTokens.length > 0) {
      await User.updateOne(
        { _id: userId },
        { $pull: { fcmTokens: { $in: staleTokens } } }
      ).catch(() => {});
    }
  } catch (err) {
    console.error('FCM dispatch error:', err.message);
  }
}

module.exports = { sendPushToUser };
