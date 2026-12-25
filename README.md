# Portfolio

## Resume

The portfolio's **Download My Resume** button links to [`images/my-cv.pdf`](./images/my-cv.pdf) and downloads it as `AI_Engineering-resume.pdf`. The resume lists `mushtaqsaliq9@gmail.com` as the contact email.

## Contact form delivery

The Vercel serverless endpoint in `api/contact.js` sends each valid submission to both Resend and Google Sheets. If one destination succeeds and the other fails, the form reports which one received the message.

### Configure email delivery

1. Create a Resend API key.
2. In Vercel, open the `saliq-portfolio` project and add `RESEND_API_KEY` under **Settings > Environment Variables**. Use a fresh key if an older one was exposed.
3. Optionally add `CONTACT_EMAIL` to set the destination inbox. It defaults to `mushtaqsaliq9@gmail.com`.
4. For a custom sender, verify your domain with Resend and set `CONTACT_FROM_EMAIL` to an address on that domain. Resend's default `onboarding@resend.dev` sender may only deliver to a verified recipient.

### Configure Google Sheets

1. Open the spreadsheet and choose **Extensions > Apps Script**.
2. Copy the contents of [`google-apps-script/Code.gs`](./google-apps-script/Code.gs) into the Apps Script editor and save.
3. In Apps Script, open **Project Settings > Script Properties** and add:
   - `CONTACT_SPREADSHEET_ID`: the ID between `/d/` and `/edit` in the spreadsheet URL.
   - `CONTACT_WEBHOOK_SECRET`: a long, random secret. Do not put it in website code or commit it.
   - Optionally, `CONTACT_SHEET_NAME`: the tab name to write to. It defaults to `Contact Messages`; the script creates this tab if needed.
4. Choose **Deploy > New deployment > Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**, then deploy and authorize it. The script checks the shared secret before writing. Copy the deployed URL ending in `/exec`.
5. In Vercel, add these environment variables:
   - `GOOGLE_APPS_SCRIPT_URL`: the deployed `/exec` URL.
   - `CONTACT_WEBHOOK_SECRET`: the exact same secret set in Apps Script.
6. Save the variables and redeploy the Vercel project. Keep the spreadsheet's sharing permissions restricted; the script writes using your account.

The API key, web app URL, and webhook secret must stay server-side in Vercel environment variables, never in `index.html`. If email delivery is unavailable but Sheets is configured, submissions are still saved to the sheet and the form displays a warning. If Apps Script code changes later, create a new web app deployment version.

If automatic email delivery is unavailable, the form also displays a direct email link prefilled with the visitor's form details.
