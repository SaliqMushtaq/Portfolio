# Portfolio

## Contact form email setup

The contact form sends messages through the Vercel serverless endpoint in `api/contact.js` and the Resend email API.

1. Create a Resend API key in your Resend account.
2. In Vercel, open the `saliq-portfolio` project and add `RESEND_API_KEY` under **Settings > Environment Variables** for Production (and Preview/Development if needed).
3. Optionally add `CONTACT_EMAIL` to set the destination inbox. It defaults to `mushtaqsaliq@gmail.com`.
4. For a custom sender, verify your domain with Resend and set `CONTACT_FROM_EMAIL` to an address on that domain. Without it, the endpoint uses Resend's `onboarding@resend.dev` test sender, which may only deliver to a verified recipient.
5. Redeploy after adding or changing environment variables.

The API key is read only on the server and must never be added to client-side JavaScript or committed to the repository.

If automatic email delivery is unavailable, the form displays a direct email link prefilled with the visitor's form details.