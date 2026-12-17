// Up Bank webhooks: Up POSTs an event to our URL whenever a transaction is
// created, settled or deleted, signed with a per-webhook secret.
// Docs: https://developer.up.com.au/#webhooks
const crypto = require("crypto");
const User = require("../models/user");
const { decrypt } = require("./encrypt");

const UP_API = "https://api.up.com.au/api/v1";

/** The user's own Up token if saved, else the server-wide UP_API_KEY. */
async function resolveUpApiKey(userId) {
  const user = await User.findById(userId).select("upApiKey");
  if (user?.upApiKey) return decrypt(user.upApiKey);
  return process.env.UP_API_KEY ?? null;
}

/** Registers a webhook for `url`. Returns { id, secretKey }. */
async function createWebhook(apiKey, url) {
  const res = await fetch(`${UP_API}/webhooks`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ data: { attributes: { url, description: "Budgeting app auto-sync" } } }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = body.errors?.[0]?.detail;
    throw Object.assign(new Error(detail || `Up Bank returned ${res.status}`), { status: res.status });
  }
  return { id: body.data.id, secretKey: body.data.attributes.secretKey };
}

/** Deletes a webhook. A webhook that is already gone (404) counts as deleted. */
async function deleteWebhook(apiKey, id) {
  const res = await fetch(`${UP_API}/webhooks/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok && res.status !== 404) throw new Error(`Up Bank returned ${res.status}`);
}

/** True when `signature` is the hex HMAC-SHA256 of the raw body under `secret`. */
function isValidSignature(rawBody, signature, secret) {
  if (!rawBody || typeof signature !== "string" || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { UP_API, resolveUpApiKey, createWebhook, deleteWebhook, isValidSignature };
