import { claimTrip } from "../services/chat/memory.mjs";
import { Router } from "express";
import { randomBytes, randomUUID } from "node:crypto";
import { transaction, ownerLock } from "../database.mjs";
import { AuthError, displayName, fields, hashPassword, verifyPassword } from "../services/auth.mjs";
import {
  cookie,
  cookieOptions,
  guestId,
  hashToken,
  renewGuest,
  requireLocalJsonWrite,
  requireUser,
} from "../middleware/visitor.mjs";
const ttl = 7 * 86400000;
export function authRoutes(db) {
  const router = Router();
  const publicUser = async (id) =>
    await db.one(
      'SELECT id,email,display_name AS "displayName",home_district AS "homeDistrict" FROM users WHERE id=$1',
      id,
    );
  function withErrors(fn) {
    return async (req, res, next) => {
      try {
        await fn(req, res);
      } catch (e) {
        if (e instanceof AuthError) {
          if (e.status === 429) res.set("Retry-After", "60");
          res.status(e.status).json({ error: e.message });
        } else next(e);
      }
    };
  }
  const throttleSQL =
    "INSERT INTO auth_throttle VALUES($1,1,$2) ON CONFLICT(bucket) DO UPDATE SET count=auth_throttle.count+1 WHERE auth_throttle.count<$3 RETURNING count";
  async function throttle(req, email, action) {
    const now = Date.now();
    const ok = await transaction(db, async (db) => {
      await db.run("DELETE FROM auth_throttle WHERE expires_at<=$1", now);
      for (const [subject, max] of [
        ["ip:" + req.ip, action === "register" ? 8 : 40],
        ["email:" + email, action === "register" ? 5 : 12],
      ]) {
        if (!(await db.one(throttleSQL, hashToken(action + subject), now + 15 * 60000, max)))
          return false;
      }
      return true;
    });
    if (!ok) throw new AuthError(429, "Too many attempts. Please try again later.");
  }
  async function start(db, req, id, token) {
    const now = Date.now(),
      old = cookie(req, "nelego_fresh_session"),
      guest = guestId(req);
    await db.run("DELETE FROM sessions WHERE expires_at<=$1", now);
    if (old) await db.run("DELETE FROM sessions WHERE token_hash=$1", hashToken(old));
    if (guest) {
      await ownerLock(db, guest);
      await ownerLock(db, "u:" + id);
      await claimTrip(db, guest, "u:" + id);
      await db.run(
        "INSERT INTO saved_places(visitor_id,destination_id,created_at) SELECT $1,destination_id,created_at FROM saved_places WHERE visitor_id=$2 ON CONFLICT DO NOTHING",
        "u:" + id,
        guest,
      );
      await db.run("DELETE FROM saved_places WHERE visitor_id=$1", guest);
    }
    await db.run(
      "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)",
      hashToken(token),
      id,
      now + ttl,
    );
  }
  function cookies(req, res, token) {
    res.cookie("nelego_fresh_session", token, { ...cookieOptions(req), maxAge: ttl });
    renewGuest(req, res);
  }
  router.get("/session", async (req, res) => {
    const editor = !!(
      req.user && (await db.one("SELECT 1 FROM catalog_editors WHERE user_id=$1", req.user.id))
    );
    res.set("Cache-Control", "private, no-store").json({ user: req.user || null, editor });
  });
  router.get("/me", requireUser, (req, res) => res.json({ user: req.user }));
  router.post(
    "/register",
    requireLocalJsonWrite,
    withErrors(async (req, res) => {
      const { email, password } = fields(req.body, true);
      const name = displayName(req.body.displayName);
      await throttle(req, email, "register");
      const hashed = await hashPassword(password),
        id = randomUUID(),
        token = randomBytes(32).toString("hex");
      await transaction(db, async (db) => {
        const row = await db.one(
          "INSERT INTO users(id,email,display_name,password_hash,created_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) DO NOTHING RETURNING id",
          id,
          email,
          name,
          hashed,
          Date.now(),
        );
        if (!row) throw new AuthError(409, "This account could not be created. Try signing in.");
        await start(db, req, id, token);
      });
      cookies(req, res, token);
      res.status(201).json({ user: await publicUser(id) });
    }),
  );
  router.post(
    "/login",
    requireLocalJsonWrite,
    withErrors(async (req, res) => {
      const { email, password } = fields(req.body, false);
      await throttle(req, email, "login");
      const u = await db.one("SELECT id,password_hash FROM users WHERE email=$1", email);
      if (!(await verifyPassword(password, u?.password_hash)))
        throw new AuthError(401, "The email or password is incorrect.");
      const token = randomBytes(32).toString("hex");
      await transaction(db, async (tx) => await start(tx, req, u.id, token));
      cookies(req, res, token);
      res.json({ user: await publicUser(u.id) });
    }),
  );
  router.patch(
    "/me",
    requireLocalJsonWrite,
    requireUser,
    withErrors(async (req, res) => {
      const b = req.body || {};
      if (
        !Object.keys(b).length ||
        Object.keys(b).some((k) => !["displayName", "homeDistrict"].includes(k))
      )
        throw new AuthError(400, "Choose a name or home district to update.");
      const name = b.displayName === undefined ? req.user.displayName : displayName(b.displayName);
      const home = b.homeDistrict === undefined ? req.user.homeDistrict : b.homeDistrict;
      if (
        home !== null &&
        (typeof home !== "string" || !(await db.one("SELECT 1 FROM districts WHERE id=$1", home)))
      )
        throw new AuthError(400, "Choose a listed district.");
      await db.run(
        "UPDATE users SET display_name=$1,home_district=$2 WHERE id=$3",
        name,
        home,
        req.user.id,
      );
      res.json({ user: await publicUser(req.user.id) });
    }),
  );
  router.post("/logout", requireLocalJsonWrite, async (req, res) => {
    const token = cookie(req, "nelego_fresh_session");
    if (token) {
      await db.run("DELETE FROM sessions WHERE token_hash=$1", hashToken(token));
      renewGuest(req, res);
    }
    res.clearCookie("nelego_fresh_session", cookieOptions(req));
    res.json({ user: null });
  });
  return router;
}
