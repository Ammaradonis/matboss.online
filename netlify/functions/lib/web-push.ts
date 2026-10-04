import {
  createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign,
} from 'crypto';

// Minimal Web Push sender (RFC 8030 delivery, RFC 8291 aes128gcm payload
// encryption, RFC 8292 VAPID), built on Node's crypto so the Netlify bundle
// needs no extra dependency.

export interface VapidKeys {
  publicKey: string; // base64url, 65-byte uncompressed P-256 point
  privateKey: string; // base64url, 32-byte P-256 scalar
}

export interface PushSubscriptionKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushOptions {
  ttlSeconds?: number;
  urgency?: 'very-low' | 'low' | 'normal' | 'high';
  topic?: string;
  timeoutMs?: number;
}

const b64url = (value: Buffer) => value.toString('base64url');
const fromB64url = (value: string) => Buffer.from(value, 'base64url');

export function generateVapidKeys(): VapidKeys {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pub = publicKey.export({ format: 'jwk' });
  const priv = privateKey.export({ format: 'jwk' });
  return {
    publicKey: b64url(Buffer.concat([Buffer.from([4]), fromB64url(pub.x!), fromB64url(pub.y!)])),
    privateKey: priv.d!,
  };
}

export function isValidVapidKeys(keys: Partial<VapidKeys>): keys is VapidKeys {
  return typeof keys.publicKey === 'string' && fromB64url(keys.publicKey).length === 65
    && typeof keys.privateKey === 'string' && fromB64url(keys.privateKey).length === 32;
}

function vapidAuthorization(endpoint: string, keys: VapidKeys, subject: string): string {
  const point = fromB64url(keys.publicKey);
  const key = createPrivateKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', d: keys.privateKey, x: b64url(point.subarray(1, 33)), y: b64url(point.subarray(33, 65)) },
  });
  const header = b64url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(Buffer.from(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: subject,
  })));
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${header}.${claims}.${b64url(signature)}, k=${keys.publicKey}`;
}

/** Encrypts one payload for one subscription as a single aes128gcm record. */
export function encryptPayload(payload: Buffer, subscription: PushSubscriptionKeys): Buffer {
  const uaPublic = fromB64url(subscription.p256dh);
  const authSecret = fromB64url(subscription.auth);
  const ecdh = createECDH('prime256v1');
  const asPublic = ecdh.generateKeys();
  const sharedSecret = ecdh.computeSecret(uaPublic);
  const salt = randomBytes(16);

  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', sharedSecret, authSecret, keyInfo, 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));

  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  // 0x02 marks the last (only) record; no extra padding.
  const body = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);

  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096);
  return Buffer.concat([salt, recordSize, Buffer.from([asPublic.length]), asPublic, body]);
}

/** Delivers one message to the browser's push service. Returns the push service's HTTP status. */
export async function sendWebPush(
  subscription: PushSubscriptionKeys,
  payload: string,
  keys: VapidKeys,
  subject: string,
  options: PushOptions = {},
): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
  try {
    const res = await fetch(subscription.endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: vapidAuthorization(subscription.endpoint, keys, subject),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(options.ttlSeconds ?? 24 * 60 * 60),
        Urgency: options.urgency ?? 'high',
        ...(options.topic ? { Topic: options.topic } : {}),
      },
      body: new Uint8Array(encryptPayload(Buffer.from(payload, 'utf8'), subscription)),
    });
    await res.arrayBuffer().catch(() => undefined);
    return res.status;
  } finally {
    clearTimeout(timer);
  }
}
