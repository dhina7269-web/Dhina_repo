# Twilio (text messages)

The site uses Twilio for two things:

1. **Sign-in codes by text.** Each staff member adds their mobile number under
   **Account → Text message codes**, confirms it with a texted code, and can turn
   on "Use text codes at sign-in". After the password, they get a 6-digit code by
   text. If they also use an authenticator app, the app is asked for first and
   "Text me a code instead" is offered as a backup.
2. **SMS alerts for new enquiries.** Every number in `ALERT_SMS_TO` gets a short
   text (who, what product, their phone and a link to the enquiry) as well as
   the existing alert email.

## Where the details go

In the `.env` file next to `.env.example`: on your computer for testing, and
on the live server. Never commit `.env` or paste the values into code.
The TwiML App SID is only for phone calls, which this site does not use, so it is not needed.

| Twilio console name | `.env` setting |
| --- | --- |
| Account SID | `TWILIO_ACCOUNT_SID` |
| Auth Token | `TWILIO_AUTH_TOKEN` |
| API Key SID | `TWILIO_API_KEY_SID` |
| API Key Secret | `TWILIO_API_KEY_SECRET` |
| Phone number (caller number) | `TWILIO_CALLER_NUMBER` (e.g. `+14155550100`) |

When the API key pair is filled in, it is used instead of the auth token. Restart the
server after editing `.env`.

For testing without sending real texts, set `TWILIO_ACCOUNT_SID=log`. Each
text then appears in the server log.

## Things to know

- **Indian mobile numbers.** Indian rules (TRAI DLT) require business texts to
  Indian numbers to use a registered sender and message template. Depending on
  your Twilio number and account, texts to +91 numbers may be blocked or arrive
  from a random sender until that is done. Send yourself a test first: add your
  number under Account and see if the code arrives.
- **Trial accounts** can only text numbers verified in the Twilio console, and
  add a "Sent from a Twilio trial account" prefix.
- **Lost phone / no signal.** An admin can switch off a colleague's two-factor
  (app and text) from **Logins**; on the server, `scripts/create-admin.ts` can do
  it for any login.
- Each text costs money. Sign-in texts are limited to 5 per login per 15
  minutes, and one every 30 seconds.
