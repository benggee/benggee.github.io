import { createHash, timingSafeEqual } from 'node:crypto';

const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function to64(value, count) {
  let output = '';
  let remaining = value;
  for (let i = 0; i < count; i += 1) {
    output += ITOA64[remaining & 0x3f];
    remaining >>= 6;
  }
  return output;
}

/**
 * Apache MD5 crypt (`$apr1$`), understood by nginx auth_basic_user_file.
 * Implemented from the published APR algorithm; see test vector in scripts/test.mjs.
 */
export function apr1(password, salt) {
  const pw = Buffer.from(String(password), 'utf8');
  const saltText = String(salt).slice(0, 8);
  const saltBytes = Buffer.from(saltText, 'utf8');
  const magic = Buffer.from('$apr1$');

  const initial = createHash('md5');
  initial.update(pw);
  initial.update(magic);
  initial.update(saltBytes);

  let alternate = createHash('md5').update(pw).update(saltBytes).update(pw).digest();
  for (let remaining = pw.length; remaining > 0; remaining -= 16) {
    initial.update(alternate.subarray(0, Math.min(remaining, 16)));
  }
  for (let i = pw.length; i > 0; i >>= 1) {
    initial.update(i & 1 ? Buffer.from([0]) : pw.subarray(0, 1));
  }

  let digest = initial.digest();
  for (let i = 0; i < 1000; i += 1) {
    const round = createHash('md5');
    if (i & 1) round.update(pw);
    else round.update(digest);
    if (i % 3) round.update(saltBytes);
    if (i % 7) round.update(pw);
    if (i & 1) round.update(digest);
    else round.update(pw);
    digest = round.digest();
  }

  const encoded = [
    to64((digest[0] << 16) | (digest[6] << 8) | digest[12], 4),
    to64((digest[1] << 16) | (digest[7] << 8) | digest[13], 4),
    to64((digest[2] << 16) | (digest[8] << 8) | digest[14], 4),
    to64((digest[3] << 16) | (digest[9] << 8) | digest[15], 4),
    to64((digest[4] << 16) | (digest[10] << 8) | digest[5], 4),
    to64(digest[11], 2),
  ].join('');

  return `$apr1$${saltText}$${encoded}`;
}

export function verifyApr1(password, encoded) {
  const match = /^\$apr1\$([^$]{1,8})\$([./0-9A-Za-z]{22})$/.exec(String(encoded || ''));
  if (!match) return false;
  const candidate = Buffer.from(apr1(password, match[1]));
  const expected = Buffer.from(encoded);
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}
