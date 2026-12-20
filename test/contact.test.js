const assert = require("node:assert/strict");
const test = require("node:test");
const handler = require("../api/contact");

async function invoke(method, body) {
  const res = {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    }
  };

  await handler({ method, body }, res);
  return res;
}

test("rejects unsupported methods", async () => {
  const res = await invoke("GET", {});

  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, "POST");
});

test("validates the message before attempting delivery", async () => {
  const res = await invoke("POST", { name: "", email: "not-an-email", message: "" });

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

test("reports missing email configuration instead of success", async (t) => {
  const originalApiKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  t.after(() => {
    if (originalApiKey === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = originalApiKey;
    }
  });

  const res = await invoke("POST", { name: "Saliq", email: "visitor@example.com", message: "Hello" });

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.success, false);
});

test("sends a validated message to Resend and returns success only when accepted", async (t) => {
  const originalApiKey = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "test-api-key";
  t.after(() => {
    if (originalApiKey === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = originalApiKey;
    }
  });
  let request;
  t.mock.method(global, "fetch", async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200 };
  });

  const res = await invoke("POST", { name: "Saliq", email: "visitor@example.com", message: "Hello" });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(request.url, "https://api.resend.com/emails");
  assert.equal(request.options.headers.Authorization, "Bearer test-api-key");
  assert.equal(JSON.parse(request.options.body).to[0], "mushtaqsaliq@gmail.com");
  assert.equal(JSON.parse(request.options.body).reply_to, "visitor@example.com");
});

test("does not report success when the provider rejects delivery", async (t) => {
  const originalApiKey = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "test-api-key";
  t.after(() => {
    if (originalApiKey === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = originalApiKey;
    }
  });
  t.mock.method(global, "fetch", async () => ({ ok: false, status: 401 }));
  t.mock.method(console, "error", () => {});

  const res = await invoke("POST", { name: "Saliq", email: "visitor@example.com", message: "Hello" });

  assert.equal(res.statusCode, 502);
  assert.equal(res.body.success, false);
});

test("silently acknowledges honeypot submissions without sending email", async (t) => {
  const originalApiKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  t.after(() => {
    if (originalApiKey === undefined) {
      delete process.env.RESEND_API_KEY;
    } else {
      process.env.RESEND_API_KEY = originalApiKey;
    }
  });
  t.mock.method(global, "fetch", async () => {
    throw new Error("Honeypot submission should not send a request");
  });

  const res = await invoke("POST", { company: "Spam Inc." });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
});
