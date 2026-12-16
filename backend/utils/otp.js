const crypto = require("crypto");
const User = require("../models/user");

const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;

/** Seconds until another code may be sent, or 0 if it can be sent now. */
function resendWait(user) {
  if (!user?.otpLastSentAt) return 0;
  const left = RESEND_COOLDOWN_MS - (Date.now() - user.otpLastSentAt.getTime());
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

function sameCode(stored, input) {
  const a = Buffer.from(String(stored ?? "").padEnd(6, "\0").slice(0, 6));
  const b = Buffer.from(String(input ?? "").trim().padEnd(6, "\0").slice(0, 6));
  return String(input ?? "").trim().length === String(stored ?? "").length && crypto.timingSafeEqual(a, b);
}

/**
 * Checks a one-time code for `user`, counting the attempt atomically.
 * After MAX_ATTEMPTS wrong guesses the code is destroyed, so a 6-digit code
 * cannot be brute-forced. Returns { ok: true } or { ok: false, status, error }.
 */
async function verifyOtp(user, input) {
  const invalid = { ok: false, status: 400, error: "Invalid or expired code. Please request a new one." };
  if (!user || !user.otp || !user.otpExpiry || user.otpExpiry < new Date()) return invalid;
  if (typeof input !== "string" && typeof input !== "number") return invalid;

  const updated = await User.findOneAndUpdate(
    { _id: user._id, otp: user.otp },
    { $inc: { otpAttempts: 1 } },
    { returnDocument: "after" }
  );
  if (!updated) return invalid;

  if (sameCode(updated.otp, input)) return { ok: true, user: updated };

  if (updated.otpAttempts >= MAX_ATTEMPTS) {
    await User.updateOne({ _id: user._id }, { $unset: { otp: 1, otpExpiry: 1, pendingEmail: 1 }, $set: { otpAttempts: 0 } });
    return { ok: false, status: 429, error: "Too many incorrect codes. Please request a new one." };
  }
  return { ok: false, status: 400, error: "Invalid code", attemptsLeft: MAX_ATTEMPTS - updated.otpAttempts };
}

module.exports = { verifyOtp, resendWait, MAX_ATTEMPTS };
