jest.mock("../utils/mailer", () => ({ sendMail: jest.fn().mockResolvedValue(undefined) }));
jest.mock("../config/db", () => Object.assign(jest.fn().mockResolvedValue(undefined), { isReadOnly: () => false }));
jest.mock("../middleware/rateLimit", () => ({
  authLimiter: (req, res, next) => next(),
  apiLimiter: (req, res, next) => next(),
}));

const request = require("supertest");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const app = require("../app");
const User = require("../models/user");
const { sendMail } = require("../utils/mailer");
const { connect, disconnect, clearCollections } = require("./testHelper");

beforeAll(connect);
afterAll(disconnect);
afterEach(async () => {
  await clearCollections();
  sendMail.mockClear();
});

async function makeUser(fields = {}) {
  return User.create({
    username: "alice",
    password: await bcrypt.hash("password123", 4),
    email: "alice@example.com",
    emailVerified: true,
    ...fields,
  });
}

const cookieFor = (user) => `accessToken=${jwt.sign({ userId: user._id, username: user.username }, process.env.JWT_SECRET)}`;
const lastCode = () => sendMail.mock.calls.at(-1)[2].match(/(\d{6})/)[1];

describe("link email", () => {
  test("a code sent to one address cannot link a different address", async () => {
    const user = await makeUser({ email: undefined });
    await request(app).post("/api/v1/users/link-email/send-otp").set("Cookie", cookieFor(user)).send({ email: "mine@example.com" }).expect(200);

    const res = await request(app)
      .post("/api/v1/users/link-email/verify-otp")
      .set("Cookie", cookieFor(user))
      .send({ email: "victim@example.com", otp: lastCode() });

    expect(res.status).toBe(400);
    expect((await User.findById(user._id)).email).toBeUndefined();
  });

  test("links the address the code was sent to", async () => {
    const user = await makeUser({ email: undefined });
    await request(app).post("/api/v1/users/link-email/send-otp").set("Cookie", cookieFor(user)).send({ email: "Mine@Example.com" }).expect(200);
    await request(app)
      .post("/api/v1/users/link-email/verify-otp")
      .set("Cookie", cookieFor(user))
      .send({ email: "mine@example.com", otp: lastCode() })
      .expect(200);
    expect((await User.findById(user._id)).email).toBe("mine@example.com");
  });
});

describe("password reset", () => {
  test("the code is destroyed after 5 wrong guesses", async () => {
    await makeUser();
    await request(app).post("/api/v1/auth/forgot-password").send({ email: "alice@example.com" }).expect(200);
    const code = lastCode();
    const wrong = code === "000000" ? "111111" : "000000";

    for (let i = 0; i < 5; i++) {
      await request(app).post("/api/v1/auth/reset-password").send({ email: "alice@example.com", otp: wrong, newPassword: "newpass123" });
    }
    const res = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ email: "alice@example.com", otp: code, newPassword: "newpass123" });

    expect(res.status).toBe(400);
    expect(await bcrypt.compare("password123", (await User.findOne({ username: "alice" })).password)).toBe(true);
  });

  test("a correct code resets the password and signs out existing sessions", async () => {
    await makeUser({ refreshToken: "old-session" });
    await request(app).post("/api/v1/auth/forgot-password").send({ email: "alice@example.com" }).expect(200);
    await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ email: "alice@example.com", otp: lastCode(), newPassword: "newpass123" })
      .expect(200);

    const user = await User.findOne({ username: "alice" });
    expect(await bcrypt.compare("newpass123", user.password)).toBe(true);
    expect(user.refreshToken).toBeFalsy();
  });

  test("repeated requests within a minute send only one email", async () => {
    await makeUser();
    await request(app).post("/api/v1/auth/forgot-password").send({ email: "alice@example.com" });
    await request(app).post("/api/v1/auth/forgot-password").send({ email: "alice@example.com" });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});

describe("signin input", () => {
  test("rejects query operators instead of strings", async () => {
    await makeUser();
    const res = await request(app).post("/api/v1/auth/signin").send({ username: { $ne: null }, password: "password123" });
    expect(res.status).toBe(400);
  });
});
