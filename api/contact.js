const DEFAULT_RECIPIENT = "mushtaqsaliq@gmail.com";
const DEFAULT_SENDER = "Portfolio Contact <onboarding@resend.dev>";

function respond(res, status, body) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return respond(res, 405, { success: false, error: "Method not allowed." });
  }

  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return respond(res, 400, { success: false, error: "Invalid form submission." });
  }

  if (Buffer.byteLength(JSON.stringify(body), "utf8") > 10_000) {
    return respond(res, 413, { success: false, error: "The submitted message is too large." });
  }

  if (typeof body.company === "string" && body.company.trim()) {
    return respond(res, 200, { success: true });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!name || name.length > 100 || !email || email.length > 254 || !message || message.length > 5000) {
    return respond(res, 400, { success: false, error: "Please provide a name, valid email, and message within the allowed length." });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /[\r\n]/.test(email)) {
    return respond(res, 400, { success: false, error: "Please provide a valid email address." });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return respond(res, 503, { success: false, error: "The contact form is not configured yet. Please email me directly." });
  }

  let providerResponse;
  try {
    providerResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM_EMAIL || DEFAULT_SENDER,
        to: [process.env.CONTACT_EMAIL || DEFAULT_RECIPIENT],
        reply_to: email,
        subject: `Portfolio contact from ${name}`,
        text: `Name: ${name}\nEmail: ${email}\n\n${message}`
      })
    });
  } catch (error) {
    console.error("Contact email provider request failed:", error instanceof Error ? error.message : "Unknown error");
    return respond(res, 502, { success: false, error: "Email delivery is temporarily unavailable. Please try again later." });
  }

  if (!providerResponse.ok) {
    console.error("Contact email provider rejected the request with status:", providerResponse.status);
    return respond(res, 502, { success: false, error: "Email delivery failed. Please try again later or email me directly." });
  }

  return respond(res, 200, { success: true });
};
