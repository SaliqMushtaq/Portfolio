const HEADERS = ["Timestamp", "Name", "Email", "Message"];

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ success: false, error: "Invalid request." });
    }

    const data = JSON.parse(e.postData.contents);
    const properties = PropertiesService.getScriptProperties();
    const expectedSecret = properties.getProperty("CONTACT_WEBHOOK_SECRET");
    if (!expectedSecret || data.secret !== expectedSecret) {
      return jsonResponse({ success: false, error: "Unauthorized." });
    }

    const name = typeof data.name === "string" ? data.name.trim() : "";
    const email = typeof data.email === "string" ? data.email.trim() : "";
    const message = typeof data.message === "string" ? data.message.trim() : "";
    if (!name || name.length > 100 || !email || email.length > 254 || !message || message.length > 5000) {
      return jsonResponse({ success: false, error: "Invalid form submission." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /[\r\n]/.test(email)) {
      return jsonResponse({ success: false, error: "Invalid email address." });
    }

    const spreadsheetId = properties.getProperty("CONTACT_SPREADSHEET_ID");
    if (!spreadsheetId) {
      return jsonResponse({ success: false, error: "Spreadsheet is not configured." });
    }

    const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    const sheetName = properties.getProperty("CONTACT_SHEET_NAME") || "Contact Messages";
    const sheet = spreadsheet.getSheetByName(sheetName) || spreadsheet.insertSheet(sheetName);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
    }
    sheet.appendRow([new Date(), safeCell(name), safeCell(email), safeCell(message)]);

    return jsonResponse({ success: true });
  } catch (error) {
    console.error("Unable to save contact submission:", error);
    return jsonResponse({ success: false, error: "Unable to save submission." });
  }
}

function safeCell(value) {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

function jsonResponse(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
