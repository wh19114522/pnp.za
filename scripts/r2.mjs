#!/usr/bin/env node
/**
 * Minimal R2 / S3 client (hand-rolled SigV4, zero dependencies).
 *
 * Credentials (one of):
 *   - env: R2_ENDPOINT / R2_BUCKET / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY
 *   - file: .scratch/r2.env.json  (gitignored, never committed)
 *
 * Usage:
 *   node scripts/r2.mjs ls [prefix] [maxKeys]
 *   node scripts/r2.mjs head <key>
 *   node scripts/r2.mjs put <localFile> <key> [contentType]
 *   node scripts/r2.mjs del <key>
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const SELF = pathToFileURL(process.argv[1] || '').href;
const isMain = () => import.meta.url === SELF;

function loadEnv() {
  if (process.env.R2_ACCESS_KEY_ID) {
    return {
      endpoint: process.env.R2_ENDPOINT,
      bucket: process.env.R2_BUCKET,
      ak: process.env.R2_ACCESS_KEY_ID,
      sk: process.env.R2_SECRET_ACCESS_KEY,
    };
  }
  const p = '.scratch/r2.env.json';
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export const env = loadEnv();
if (!env && isMain()) {
  console.error('Missing credentials: set R2_* env vars or create .scratch/r2.env.json');
  process.exit(2);
}

const BUCKET = env?.bucket || '';
const HOST = env ? new URL(env.endpoint).host : '';
const ENDPOINT = env ? env.endpoint.replace(/\/$/, '') : '';

export const sha256hex = (b) => crypto.createHash('sha256').update(b).digest('hex');
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const encPath = (key) => key.split('/').map(encodeURIComponent).join('/');

/** Build a SigV4-signed request (url + headers). */
export function signRequest({
  method,
  key = '',
  query = {},
  body = Buffer.alloc(0),
  contentType,
  cacheControl,
  extraHeaders = {},
}) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256hex(body);

  const headers = {
    host: HOST,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    ...extraHeaders,
  };
  if (contentType) headers['content-type'] = contentType;
  if (cacheControl) headers['cache-control'] = cacheControl;

  const names = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const canonicalHeaders = names
    .map((n) => {
      const v = Object.entries(headers).find(([k]) => k.toLowerCase() === n)[1];
      return `${n}:${String(v).trim()}\n`;
    })
    .join('');
  const signedHeaders = names.join(';');
  const canonicalUri = '/' + BUCKET + (key ? '/' + encPath(key) : '/');
  const qs = Object.keys(query)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(query[k])}`)
    .join('&');
  const canonicalRequest = [method, canonicalUri, qs, canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256hex(canonicalRequest)].join('\n');

  const kSigning = hmac(hmac(hmac(hmac('AWS4' + env.sk, dateStamp), 'auto'), 's3'), 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const url = `${ENDPOINT}/${BUCKET}${key ? '/' + encPath(key) : '/'}${qs ? '?' + qs : ''}`;
  return {
    url,
    headers: {
      ...headers,
      authorization: `AWS4-HMAC-SHA256 Credential=${env.ak}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

async function send(opts, body, tries = 3) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const { url, headers } = signRequest({ ...opts, body: body || Buffer.alloc(0) });
      const res = await fetch(url, { method: opts.method, headers, body: opts.method === 'PUT' ? body : undefined });
      if (res.status >= 500) throw new Error('http ' + res.status);
      return res;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw lastErr;
}

export async function listObjects(prefix = '', maxKeys = 20) {
  const res = await send({ method: 'GET', query: { 'list-type': '2', prefix, 'max-keys': String(maxKeys) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`LIST ${res.status}: ${text.slice(0, 300)}`);
  const keys = [...text.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]);
  return { keys, truncated: /<IsTruncated>true<\/IsTruncated>/.test(text) };
}

export async function listAll(prefix = '') {
  const keys = [];
  let token = '';
  for (;;) {
    const query = { 'list-type': '2', prefix, 'max-keys': '1000' };
    if (token) query['continuation-token'] = token;
    const res = await send({ method: 'GET', query });
    const text = await res.text();
    if (!res.ok) throw new Error(`LIST ${res.status}: ${text.slice(0, 200)}`);
    for (const m of text.matchAll(/<Key>([^<]+)<\/Key>/g)) keys.push(m[1]);
    const t = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(text);
    if (!t || !/<IsTruncated>true<\/IsTruncated>/.test(text)) break;
    token = t[1];
  }
  return keys;
}

export async function headObject(key) {
  const res = await send({ method: 'HEAD', key });
  return { status: res.status, type: res.headers.get('content-type'), len: res.headers.get('content-length') };
}

export async function putObject(key, body, contentType = 'application/octet-stream', cacheControl) {
  const res = await send({ method: 'PUT', key, contentType, cacheControl }, body);
  if (!res.ok) throw new Error(`PUT ${key} -> ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.status;
}

export async function deleteObject(key) {
  const res = await send({ method: 'DELETE', key });
  return res.status;
}

/* ---------------- CLI ---------------- */
if (isMain()) {
  const [cmd, ...args] = process.argv.slice(2);
  try {
    if (cmd === 'ls') {
      const r = await listObjects(args[0] || '', Number(args[1] || 20));
      console.log(JSON.stringify(r, null, 1));
    } else if (cmd === 'head') {
      console.log(JSON.stringify(await headObject(args[0]), null, 1));
    } else if (cmd === 'put') {
      const [file, key, type] = args;
      console.log(await putObject(key, fs.readFileSync(file), type || 'application/octet-stream'));
    } else if (cmd === 'del') {
      console.log(await deleteObject(args[0]));
    } else {
      console.log('usage: ls|head|put|del ...');
    }
  } catch (e) {
    console.error('ERR', e.message);
    process.exit(1);
  }
}
