import { randomBytes, scrypt as derive, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const scrypt = promisify(derive);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const dummy = "s1:" + "00".repeat(16) + ":" + "00".repeat(64);
let active = 0;
export class AuthError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
async function key(password, salt) {
  if (active >= 4) throw new AuthError(429, "Sign-in is busy. Try again shortly.");
  active++;
  try {
    return await scrypt(password, salt, 64, options);
  } finally {
    active--;
  }
}
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const result = await key(password, salt);
  return "s1:" + salt.toString("hex") + ":" + result.toString("hex");
}
export async function verifyPassword(password, stored) {
  const encoded = stored || dummy;
  const [v, salt, hex] = encoded.split(":");
  if (v !== "s1" || salt?.length !== 32 || hex?.length !== 128) return false;
  const actual = await key(password, Buffer.from(salt, "hex"));
  const equal = timingSafeEqual(actual, Buffer.from(hex, "hex"));
  return Boolean(stored) && equal;
}
export function fields(body, registration) {
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = body?.password;
  if (
    email.length > 254 ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
    typeof password !== "string" ||
    password.length > 256 ||
    !password.length
  )
    throw new AuthError(400, "Enter a valid email and password.");
  if (registration && [...password].length < 15)
    throw new AuthError(400, "Choose a password of at least 15 characters.");
  return { email, password };
}
export function displayName(value) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > 80 ||
    /[\x00-\x1f]/.test(value)
  )
    throw new AuthError(400, "Enter a name of 1–80 characters.");
  return value.trim();
}
