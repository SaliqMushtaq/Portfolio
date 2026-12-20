const DEFAULT_RECIPIENT = "mushtaqsaliq9@gmail.com";
const DEFAULT_SENDER = "Portfolio Contact <onboarding@resend.dev>";
const RESEND_URL = "https://api.resend.com/emails";

async function sendEmail({ apiKey, name, email, message }) {
  let response;
  try {
    response = await fetch(RESEND_URL, {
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
    return false;
  }

  if (!response.ok) {
    console.error("Contact email provider rejected the request with status:", response.status);
    return false;
  }

  return true;
}

async function saveToGoogleSheet({ url, secret, name, email, message }) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, name, email, message })
    });
  } catch (error) {
    console.error("Google Sheets contact request failed:", error instanceof Error ? error.message : "Unknown error");
    return false;
  }

  if (!response.ok) {
    console.error("Google Sheets endpoint rejected the request with status:", response.status);
    return false;
  }

  let result;
  try {
    result = await response.json();
  } catch {
    console.error("Google Sheets endpoint returned an invalid response.");
    return false;
  }

  if (!result || result.success !== true) {
    console.error("Google Sheets endpoint did not confirm the save.");
    return false;
  }

  return true;
}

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
  const sheetUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
  const webhookSecret = process.env.CONTACT_WEBHOOK_SECRET;
  const emailConfigured = Boolean(apiKey);
  const sheetConfigured = Boolean(sheetUrl && webhookSecret);

  if (!emailConfigured && !sheetConfigured) {
    return respond(res, 503, { success: false, error: "The contact form is not configured yet. Please email me directly." });
  }

  const [emailSent, sheetSaved] = await Promise.all([
    emailConfigured ? sendEmail({ apiKey, name, email, message }) : false,
    sheetConfigured ? saveToGoogleSheet({ url: sheetUrl, secret: webhookSecret, name, email, message }) : false
  ]);

  if (emailSent && sheetSaved) {
    return respond(res, 200, { success: true, message: "Message sent by email and saved to Google Sheets." });
  }

  if (sheetSaved) {
    return respond(res, 200, { success: true, message: "Message saved to Google Sheets, but email delivery failed." });
  }

  if (emailSent) {
    return respond(res, 200, { success: true, message: "Email sent, but the message could not be saved to Google Sheets." });
  }

  return respond(res, 502, { success: false, error: "The message could not be delivered. Please try again or email me directly." });
};
