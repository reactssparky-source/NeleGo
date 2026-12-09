import { randomUUID, createHash } from "node:crypto";
export const hashToken = (value) => createHash("sha256").update(value).digest("hex");
export function cookie(req, name) {
  return (req.headers.cookie || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(name + "="))
    ?.slice(name.length + 1);
}
export function cookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: req.app.locals.production || req.secure,
    path: "/",
  };
}
export function guestId(req) {
  const id = cookie(req, "nelego_fresh_visitor");
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id || "") ? id : null;
}
export function renewGuest(req, res) {
  const id = randomUUID();
  res.cookie("nelego_fresh_visitor", id, { ...cookieOptions(req), maxAge: 365 * 86400000 });
  return id;
}
export function sessionIdentity(db) {
  const sessionSQL =
    'SELECT u.id,u.email,u.display_name AS \"displayName\",u.home_district AS \"homeDistrict\" FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=$1 AND expires_at>$2';
  return async (req, _res, next) => {
    const token = cookie(req, "nelego_fresh_session");
    req.user = /^[a-f0-9]{64}$/.test(token || "")
      ? (await db.one(sessionSQL, hashToken(token), Date.now())) || null
      : null;
    next();
  };
}
export function identifyVisitor(req, res, next) {
  req.visitorId = req.user ? "u:" + req.user.id : guestId(req) || renewGuest(req, res);
  next();
}
export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Sign in to access your profile." });
  next();
}
export function requireLocalJsonWrite(req, res, next) {
  const origin = req.get("origin"),
    expected = req.app.locals.publicOrigin;
  let allowed = true;
  if (origin) {
    try {
      const u = new URL(origin);
      const expectedLocal = new URL(req.protocol + "://" + req.get("host"));
      allowed = expected
        ? u.origin === expected
        : u.origin === expectedLocal.origin ||
          (!req.app.locals.production &&
            ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) &&
            ["127.0.0.1", "localhost", "[::1]"].includes(expectedLocal.hostname));
    } catch {
      allowed = false;
    }
  }
  if (!allowed || req.get("sec-fetch-site") === "cross-site" || !req.is("application/json"))
    return res.status(403).json({ error: "Please submit from NeleGo." });
  next();
}
