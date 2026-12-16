const { rateLimit } = require("express-rate-limit");
const jwt = require("jsonwebtoken");

// Use X-Forwarded-For from Vercel's proxy as the client IP
const ipKey = (req) => {
  const forwarded = req.headers["x-forwarded-for"]?.split(",")[0].trim();
  return forwarded ?? req.socket?.remoteAddress ?? "unknown";
};

// All browser traffic arrives via the Next.js server, so an IP key would put
// every user (and every request on a page) into one shared bucket. Key signed-in
// requests by user instead; fall back to IP for anonymous ones.
const userOrIpKey = (req) => {
  const token = req.cookies?.accessToken;
  if (token) {
    try {
      const { userId } = jwt.verify(token, process.env.JWT_SECRET);
      if (userId) return `user:${userId}`;
    } catch {
      // expired/invalid token — fall through to IP
    }
  }
  return `ip:${ipKey(req)}`;
};

// Credential endpoints (signin, signup, change-password, OTP, password reset).
// All browser traffic reaches us through the Next.js server, so an IP key alone
// would let one attacker lock every user out. Limit per targeted account instead
// (stops password/OTP guessing on any one account), plus a looser per-IP cap.
// Token refresh and signout are routine and are covered by the API limiter.
const AUTH_UNLIMITED = new Set(["/refresh", "/signout"]);
const skipRoutine = (req) => AUTH_UNLIMITED.has(req.path);

const accountKey = (req) => {
  const b = req.body ?? {};
  const id = [b.username, b.email].find((v) => typeof v === "string" && v.trim());
  if (id) return `acct:${req.path}:${id.trim().toLowerCase()}`;
  // Signed-in actions (change-password) key by user; anything else by IP
  return userOrIpKey(req);
};

const authAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: accountKey,
  skip: skipRoutine,
  validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
  message: { message: "Too many attempts, please try again later." },
});

const authIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipKey,
  skip: skipRoutine,
  validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
  message: { message: "Too many attempts, please try again later." },
});

const authLimiter = [authIpLimiter, authAccountLimiter];

// A dashboard load makes ~10–15 calls, so allow normal browsing with headroom.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey,
  validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
  message: { message: "Too many requests, please try again later." },
});

module.exports = { authLimiter, apiLimiter };
