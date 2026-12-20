const assert = require("node:assert/strict");
const test = require("node:test");
const handler = require("../api/contact");

const deliveryConfig = {
  RESEND_API_KEY: "test-api-key",
  GOOGLE_APPS_SCRIPT_URL: "https://script.google.com/macros/s/test/exec",
  CONTACT_WEBHOOK_SECRET: "test-webhook-secret"
};
const deliveryEnvNames = Object.keys(deliveryConfig);

function setDeliveryConfig(t, values) {
  const original = {};
  for (const name of deliveryEnvNames) {
    original[name] = process.env[name];
    if (values[name]) {
      process.env[name] = values[name];
    } else {
      delete process.env[name];
    }
  }
  t.after(() => {
    for (const name of deliveryEnvNames) {
      if (original[name] === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = original[name];
      }
    }
  });
}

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

test("reports missing delivery configuration instead of success", async (t) => {
  setDeliveryConfig(t, {});

  const res = await invoke("POST", { name: "Saliq", email: "visitor@example.com", message: "Hello" });

  assert.equal(res.statusCode, 503);
  assert.equal(res.body.success, false);
});

test("sends a validated message to email and Google Sheets", async (t) => {
  setDeliveryConfig(t, deliveryConfig);
  const requests = [];
  t.mock.method(global, "fetch", async (url, options) => {
    requests.push({ url, options });
    return {
      ok: true,
      status: 200,
      json: async () => ({ success: true })
    };
  });

  const res = await invoke("POST", { name: "Saliq", email: "visitor@example.com", message: "Hello" });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(requests.length, 2);
  const emailRequest = requests.find((request) => request.url === "https://api.resend.com/emails");
  assert.equal(emailRequest.options.headers.Authorization, "Bearer test-api-key");
  assert.equal(JSON.parse(emailRequest.options.body).to[0], "mushtaqsaliq9@gmail.com");
  assert.equal(JSON.parse(emailRequest.options.body).reply_to, "visitor@example.com");
  const sheetRequest = requests.find((request) => request.url === deliveryConfig.GOOGLE_APPS_SCRIPT_URL);
  assert.deepEqual(JSON.parse(sheetRequest.options.body), {
    secret: "test-webhook-secret",
    name: "Saliq",
    email: "visitor@example.com",
    message: "Hello"
  });
});

test("saves to Google Sheets when email is not configured", async (t) => {
  setDeliveryConfig(t, {
    GOOGLE_APPS_SCRIPT_URL: deliveryConfig.GOOGLE_APPS_SCRIPT_URL,
    CONTACT_WEBHOOK_SECRET: deliveryConfig.CONTACT_WEBHOOK_SECRET
  });
  let requestUrl;
  t.mock.method(global, "fetch", async (url) => {
    requestUrl = url;
    return { ok: true, status: 200, json: async () => ({ success: true }) };
  });

  const res = await invoke("POST", { name: "Saliq", email: "visitor@example.com", message: "Hello" });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(requestUrl, deliveryConfig.GOOGLE_APPS_SCRIPT_URL);
  assert.match(res.body.message, /saved to Google Sheets/);
  assert.match(res.body.message, /email delivery failed/);
});

test("reports partial success when Sheets saves but email is rejected", async (t) => {
  setDeliveryConfig(t, deliveryConfig);
  t.mock.method(global, "fetch", async (url) => {
    if (url === "https://api.resend.com/emails") {
      return { ok: false, status: 401 };
    }
    return { ok: true, status: 200, json: async () => ({ success: true }) };
  });
  t.mock.method(console, "error", () => {});

  const res = await invoke("POST", { name: "Saliq", email: "visitor@example.com", message: "Hello" });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.match(res.body.message, /saved to Google Sheets/);
  assert.match(res.body.message, /email delivery failed/);
});

test("reports failure when both delivery providers reject the message", async (t) => {
  setDeliveryConfig(t, deliveryConfig);
  t.mock.method(global, "fetch", async () => ({ ok: false, status: 401 }));
  t.mock.method(console, "error", () => {});

  const res = await invoke("POST", { name: "Saliq", email: "visitor@example.com", message: "Hello" });

  assert.equal(res.statusCode, 502);
  assert.equal(res.body.success, false);
});

test("silently acknowledges honeypot submissions without sending email", async (t) => {
  setDeliveryConfig(t, {});
  t.mock.method(global, "fetch", async () => {
    throw new Error("Honeypot submission should not send a request");
  });

  const res = await invoke("POST", { company: "Spam Inc." });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
});
