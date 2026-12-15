import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";

const ISSUER = "OPRL Admin";

export function newTotp(email: string, name: string) {
  const secret = new Secret({ size: 20 });
  const totp = new TOTP({
    issuer: ISSUER,
    label: `${ISSUER}:${email}`,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });
  void name;
  return { secret: secret.base32, totp };
}

export function totpFor(secretBase32: string, email: string) {
  return new TOTP({
    issuer: ISSUER,
    label: `${ISSUER}:${email}`,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  });
}

/** ±1 step window tolerates clock drift and a code typed at the boundary. */
export function verifyTotp(secretBase32: string, email: string, code: string): boolean {
  const clean = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  return totpFor(secretBase32, email).validate({ token: clean, window: 1 }) !== null;
}

export const qrDataUrl = (url: string) => QRCode.toDataURL(url, { margin: 1, width: 180 });
