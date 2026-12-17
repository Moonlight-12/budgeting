const express = require("express");
const router = express.Router();
const User = require("../models/user");
const authMiddleware = require("../middleware/auth");
const { encrypt, decrypt } = require("../utils/encrypt");
const { randomInt } = require("crypto");
const { sendMail } = require("../utils/mailer");
const { verifyOtp, resendWait } = require("../utils/otp");
const { resolveUpApiKey, createWebhook, deleteWebhook } = require("../utils/upWebhook");

// PUT: update preferred display currency
router.put("/preference", authMiddleware, async (req, res) => {
  try {
    const { preferredCurrency, billingStartDay } = req.body;
    const update = {};

    if (preferredCurrency !== undefined) {
      if (!["AUD", "IDR"].includes(preferredCurrency)) {
        return res.status(400).json({ message: "Invalid currency. Must be AUD or IDR" });
      }
      update.preferredCurrency = preferredCurrency;
    }

    if (billingStartDay !== undefined) {
      const d = parseInt(billingStartDay);
      if (!Number.isInteger(d) || d < 1 || d > 28) {
        return res.status(400).json({ message: "billingStartDay must be between 1 and 28" });
      }
      update.billingStartDay = d;
    }

    if (Object.keys(update).length === 0) {
      return res.status(400).json({ message: "No valid preference fields provided" });
    }

    const user = await User.findByIdAndUpdate(req.user.userId, update, { returnDocument: "after" });
    res.json({ message: "Preference updated", preferredCurrency: user.preferredCurrency, billingStartDay: user.billingStartDay });
  } catch (error) {
    console.error("Error updating preference:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

router.get("/profile", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;

    const user = await User.findById(userId).select("-password -refreshToken -otp -otpExpiry -upApiKey -upWebhookSecret");

    if (!user) {
      return res.status(404).json({ message: "User Not Found" });
    }
    res.json({ user });
  } catch (error) {
    console.error("Error Fetching User Information", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

router.post("/change-username", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.userId;
    if (!req.body.newUsername || typeof req.body.newUsername !== "string") {
      return res.status(400).json({ message: "New Username Required" });
    }
    const trimmed = req.body.newUsername.trim();
    if (trimmed.length < 3 || trimmed.length > 30) {
      return res.status(400).json({ message: "Username must be 3-30 characters" });
    }
    if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
      return res.status(400).json({ message: "Username can only contain letters, numbers, and underscores" });
    }
    const user = await User.findOne({ _id: userId });

    if (!user) {
      return res.status(404).json({ message: "User Not Found" });
    }

    const exists = await User.findOne({ username: req.body.newUsername });
    if (exists) {
      return res.status(409).json({ message: "Username is Taken" });
    }

    user.username = req.body.newUsername;
    await user.save();

    return res.status(200).json({ message: "Username Change Successfull" });
  } catch (error) {
    console.error("Fail to Change Username", error);
    return res.status(500).json({ message: " Internal Server Error" });
  }
});

// GET: check if Up Bank token is set (returns masked version, never the raw key)
router.get("/up-token", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select("upApiKey");
    const raw = user?.upApiKey ? decrypt(user.upApiKey) : null;
    res.json({
      hasToken: !!raw,
      maskedToken: raw ? `up:yeah:${"*".repeat(Math.max(0, raw.length - 8))}${raw.slice(-4)}` : null,
    });
  } catch (error) {
    console.error("Error fetching Up token:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// PUT: save/replace Up Bank token
router.put("/up-token", authMiddleware, async (req, res) => {
  try {
    const { upApiKey } = req.body;
    if (!upApiKey || typeof upApiKey !== "string") {
      return res.status(400).json({ message: "upApiKey is required" });
    }

    const pingRes = await fetch("https://api.up.com.au/api/v1/util/ping", {
      headers: { Authorization: `Bearer ${upApiKey}` },
    });
    if (!pingRes.ok) {
      return res.status(400).json({ message: "Invalid Up Bank API key. Check your token and try again." });
    }

    // A webhook belongs to the token that created it, so the old one goes with the old token.
    await removeUpWebhook(req.user.userId);
    await User.findByIdAndUpdate(req.user.userId, { upApiKey: encrypt(upApiKey) });
    res.json({
      message: "Up Bank token saved",
      maskedToken: `up:yeah:${"*".repeat(Math.max(0, upApiKey.length - 8))}${upApiKey.slice(-4)}`,
    });
  } catch (error) {
    console.error("Error saving Up token:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// ─── Automatic sync (Up Bank webhook) ─────────────────────────────────────────

/** Deletes the user's webhook at Up (best effort) and forgets it. */
async function removeUpWebhook(userId) {
  const user = await User.findById(userId).select("upWebhookId");
  if (!user?.upWebhookId) return;
  try {
    const apiKey = await resolveUpApiKey(userId);
    if (apiKey) await deleteWebhook(apiKey, user.upWebhookId);
  } catch (err) {
    console.error("Couldn't delete Up webhook:", err.message);
  }
  await User.updateOne({ _id: userId }, { $unset: { upWebhookId: 1, upWebhookSecret: 1 } });
}

router.get("/up-webhook", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select("upWebhookId");
    res.json({ enabled: !!user?.upWebhookId });
  } catch (error) {
    console.error("Error reading auto-sync status:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

router.post("/up-webhook", authMiddleware, async (req, res) => {
  try {
    const apiKey = await resolveUpApiKey(req.user.userId);
    if (!apiKey) return res.status(400).json({ message: "Connect Up Bank first." });

    // PUBLIC_API_URL is this backend's public https address; Up must be able to reach it.
    const base = (process.env.PUBLIC_API_URL || `https://${req.get("host")}`).replace(/\/$/, "");
    if (!base.startsWith("https://") || /localhost|127\.0\.0\.1/.test(base)) {
      return res.status(400).json({ message: "Automatic sync only works on the deployed site." });
    }

    await removeUpWebhook(req.user.userId);
    let webhook;
    try {
      webhook = await createWebhook(apiKey, `${base}/api/v1/transactions/up-webhook`);
    } catch (err) {
      return res.status(502).json({ message: `Up Bank refused: ${err.message}` });
    }
    await User.updateOne(
      { _id: req.user.userId },
      { upWebhookId: webhook.id, upWebhookSecret: encrypt(webhook.secretKey) }
    );
    res.json({ enabled: true });
  } catch (error) {
    console.error("Error enabling auto-sync:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

router.delete("/up-webhook", authMiddleware, async (req, res) => {
  try {
    await removeUpWebhook(req.user.userId);
    res.json({ enabled: false });
  } catch (error) {
    console.error("Error disabling auto-sync:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// POST: send OTP to email for linking
router.post("/link-email/send-otp", authMiddleware, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ message: "A valid email is required" });
    }
    const normalizedEmail = email.trim().toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail, _id: { $ne: req.user.userId } });
    if (existing) {
      return res.status(409).json({ message: "Email already linked to another account" });
    }

    const me = await User.findById(req.user.userId);
    if (!me) return res.status(404).json({ message: "User not found" });
    const wait = resendWait(me);
    if (wait > 0) return res.status(429).json({ message: `Please wait ${wait}s before requesting another code` });

    const otp = randomInt(100000, 1000000).toString();
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Remember which address the code was sent to; verification links only that address
    await User.findByIdAndUpdate(req.user.userId, {
      otp, otpExpiry, pendingEmail: normalizedEmail, otpAttempts: 0, otpLastSentAt: new Date(),
    });

    await sendMail(
      normalizedEmail,
      "Your verification code",
      `Your verification code is: ${otp}\n\nThis code expires in 10 minutes.`,
      `<p>Your verification code is: <strong>${otp}</strong></p><p>This code expires in 10 minutes.</p>`
    );

    res.json({ message: "OTP sent" });
  } catch (error) {
    console.error("Error sending OTP:", error);
    res.status(500).json({ message: "Failed to send OTP" });
  }
});

// POST: verify OTP and link email
router.post("/link-email/verify-otp", authMiddleware, async (req, res) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp || typeof email !== "string") {
      return res.status(400).json({ message: "Email and OTP are required" });
    }

    const found = await User.findById(req.user.userId);
    if (!found) return res.status(404).json({ message: "User not found" });

    // The code only proves ownership of the address it was sent to
    if (!found.pendingEmail || found.pendingEmail !== email.trim().toLowerCase()) {
      return res.status(400).json({ message: "Invalid or expired code. Please request a new one." });
    }
    const check = await verifyOtp(found, otp);
    if (!check.ok) return res.status(check.status).json({ message: check.error, attemptsLeft: check.attemptsLeft });

    const taken = await User.findOne({ email: found.pendingEmail, _id: { $ne: found._id } });
    if (taken) return res.status(409).json({ message: "Email already linked to another account" });

    const user = check.user;
    user.email = found.pendingEmail;
    user.pendingEmail = undefined;
    user.otp = undefined;
    user.otpExpiry = undefined;
    user.otpAttempts = 0;
    await user.save();

    res.json({ message: "Email linked successfully", email: user.email });
  } catch (error) {
    console.error("Error verifying OTP:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

// POST: link Google account to current user
router.post("/link-google", authMiddleware, async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential || typeof credential !== "string") return res.status(400).json({ message: "Credential required" });

    const tokenInfoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    const payload = await tokenInfoRes.json();

    if (!tokenInfoRes.ok || payload.error) {
      return res.status(401).json({ message: "Invalid Google credential" });
    }
    if (payload.aud !== process.env.GOOGLE_CLIENT_ID) {
      return res.status(401).json({ message: "Token audience mismatch" });
    }

    const { sub: googleId, email } = payload;

    const existing = await User.findOne({ googleId, _id: { $ne: req.user.userId } });
    if (existing) {
      return res.status(409).json({ message: "Google account already linked to another user" });
    }

    // Only take the Google address if Google has verified it and nobody else uses it
    const verifiedEmail = email && String(payload.email_verified) === "true" ? email.toLowerCase() : null;
    const emailTaken = verifiedEmail && (await User.findOne({ email: verifiedEmail, _id: { $ne: req.user.userId } }));
    await User.findByIdAndUpdate(req.user.userId, { googleId, ...(verifiedEmail && !emailTaken ? { email: verifiedEmail } : {}) });
    res.json({ message: "Google account linked", email });
  } catch (error) {
    console.error("Error linking Google:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

module.exports = router;
