jest.mock("../utils/mailer", () => ({ sendMail: jest.fn().mockResolvedValue(undefined) }));
jest.mock("../config/db", () => Object.assign(jest.fn().mockResolvedValue(undefined), { isReadOnly: () => false }));
jest.mock("../middleware/rateLimit", () => ({
  authLimiter: (req, res, next) => next(),
  apiLimiter: (req, res, next) => next(),
}));

const crypto = require("crypto");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../app");
const User = require("../models/user");
const Transaction = require("../models/transaction");
const { encrypt, decrypt } = require("../utils/encrypt");
const { connect, disconnect, clearCollections } = require("./testHelper");

const SECRET = "whsec-test";
const SPENDINGS = "acc-spendings";

beforeAll(connect);
afterAll(disconnect);
afterEach(async () => {
  await clearCollections();
  global.fetch.mockReset?.();
});

const realFetch = global.fetch;
beforeEach(() => {
  global.fetch = jest.fn();
});
afterAll(() => {
  global.fetch = realFetch;
});

const json = (status, body) => ({ ok: status < 400, status, json: async () => body });

function upTransaction({ id = "txn-1", account = SPENDINGS, status = "HELD", settledAt = null } = {}) {
  return {
    data: {
      id,
      attributes: {
        description: "Coffee Shop",
        status,
        createdAt: "2026-12-17T01:00:00+11:00",
        settledAt,
        amount: { currencyCode: "AUD", valueInBaseUnits: -550 },
      },
      relationships: {
        account: { data: { id: account } },
        category: { data: { id: "restaurants-and-cafes" } },
      },
    },
  };
}

/** Answers Up API calls the webhook handler makes. */
function mockUp(txn) {
  global.fetch.mockImplementation(async (url) => {
    if (url.includes("/accounts")) return json(200, { data: [{ id: SPENDINGS }] });
    if (url.includes("/transactions/")) return json(200, txn);
    throw new Error(`unexpected fetch ${url}`);
  });
}

async function makeUser() {
  return User.create({
    username: "alice",
    password: "x",
    upApiKey: encrypt("up:yeah:token"),
    upWebhookId: "wh-1",
    upWebhookSecret: encrypt(SECRET),
  });
}

function send(eventType, { transactionId = "txn-1", secret = SECRET, webhookId = "wh-1" } = {}) {
  const raw = JSON.stringify({
    data: {
      attributes: { eventType },
      relationships: {
        webhook: { data: { id: webhookId } },
        transaction: { data: { id: transactionId } },
      },
    },
  });
  const signature = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  return request(app)
    .post("/api/v1/transactions/up-webhook")
    .set("Content-Type", "application/json")
    .set("X-Up-Authenticity-Signature", signature)
    .send(raw);
}

describe("Up webhook receiver", () => {
  test("saves a new transaction from TRANSACTION_CREATED", async () => {
    const user = await makeUser();
    mockUp(upTransaction());
    await send("TRANSACTION_CREATED").expect(200);

    const saved = await Transaction.findOne({ userId: user._id, transactionId: "txn-1" });
    expect(saved.valueInCents).toBe(-550);
    expect(saved.status).toBe("HELD");
    expect(decrypt(saved.description)).toBe("Coffee Shop");
  });

  test("updates status on TRANSACTION_SETTLED without duplicating", async () => {
    await makeUser();
    mockUp(upTransaction());
    await send("TRANSACTION_CREATED").expect(200);
    mockUp(upTransaction({ status: "SETTLED", settledAt: "2026-12-18T09:00:00+11:00" }));
    await send("TRANSACTION_SETTLED").expect(200);

    const all = await Transaction.find({ transactionId: "txn-1" });
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe("SETTLED");
    expect(all[0].settleDate).toBeTruthy();
  });

  test("ignores transactions from other accounts", async () => {
    await makeUser();
    mockUp(upTransaction({ account: "acc-saver" }));
    await send("TRANSACTION_CREATED").expect(200);
    expect(await Transaction.countDocuments()).toBe(0);
  });

  test("removes the transaction on TRANSACTION_DELETED", async () => {
    await makeUser();
    mockUp(upTransaction());
    await send("TRANSACTION_CREATED").expect(200);
    await send("TRANSACTION_DELETED").expect(200);
    expect(await Transaction.countDocuments()).toBe(0);
  });

  test("rejects a bad signature and saves nothing", async () => {
    await makeUser();
    mockUp(upTransaction());
    await send("TRANSACTION_CREATED", { secret: "wrong" }).expect(401);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(await Transaction.countDocuments()).toBe(0);
  });

  test("rejects an unknown webhook", async () => {
    await makeUser();
    await send("TRANSACTION_CREATED", { webhookId: "wh-other" }).expect(404);
  });
});

describe("turning auto-sync on and off", () => {
  const cookie = (user) => `accessToken=${jwt.sign({ userId: user._id, username: user.username }, process.env.JWT_SECRET)}`;

  beforeEach(() => {
    process.env.PUBLIC_API_URL = "https://api.example.test";
  });
  afterEach(() => {
    delete process.env.PUBLIC_API_URL;
  });

  test("registers a webhook at Up and stores its secret encrypted", async () => {
    const user = await User.create({ username: "bob", password: "x", upApiKey: encrypt("up:yeah:token") });
    global.fetch.mockResolvedValue(json(201, { data: { id: "wh-new", attributes: { secretKey: "s3cret" } } }));

    await request(app).post("/api/v1/users/up-webhook").set("Cookie", cookie(user)).expect(200);

    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toBe("https://api.up.com.au/api/v1/webhooks");
    expect(JSON.parse(opts.body).data.attributes.url).toBe("https://api.example.test/api/v1/transactions/up-webhook");
    const stored = await User.findById(user._id).select("+upWebhookSecret");
    expect(stored.upWebhookId).toBe("wh-new");
    expect(decrypt(stored.upWebhookSecret)).toBe("s3cret");

    const status = await request(app).get("/api/v1/users/up-webhook").set("Cookie", cookie(user));
    expect(status.body.enabled).toBe(true);
    const profile = await request(app).get("/api/v1/users/profile").set("Cookie", cookie(user));
    expect(profile.body.user.upWebhookSecret).toBeUndefined();
  });

  test("turning it off deletes the webhook at Up", async () => {
    const user = await makeUser();
    global.fetch.mockResolvedValue(json(204, {}));

    await request(app).delete("/api/v1/users/up-webhook").set("Cookie", cookie(user)).expect(200);

    expect(global.fetch.mock.calls[0][0]).toBe("https://api.up.com.au/api/v1/webhooks/wh-1");
    expect(global.fetch.mock.calls[0][1].method).toBe("DELETE");
    expect((await User.findById(user._id)).upWebhookId).toBeUndefined();
  });
});
