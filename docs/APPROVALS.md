# Go-live approvals & keys checklist

Everything runs locally with **mock** adapters. This list is what is needed, per module, before
real customers/money. Start the slow ones (marked ⏳) early. Verify current rules on the official
sites — requirements and fees change.

Legend: ☐ to do · ⏳ takes weeks/months · 🔑 gives env keys

## 1. Business basics (needed for everything)

| ☐    | Item                                                    | Why                                                                             | Where                            |
| ---- | ------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------- |
| ☐    | PAN + bank account of proprietor (Ravi Kumar)           | Razorpay, payouts, app stores                                                   | —                                |
| ☐ ⏳ | **GST registration**                                    | Mandatory for an e-commerce operator before the first sale; TCS on seller sales | https://www.gst.gov.in           |
| ☐    | Udyam (MSME) registration (optional, free)              | Business proof for KYC                                                          | https://udyamregistration.gov.in |
| ☐    | Domain (e.g. nextzenbazar.in) + business email          | Emails, SPF/DKIM, app links                                                     | any registrar                    |
| ☐    | Grievance officer named on site (E-Commerce Rules 2020) | Legal requirement                                                               | Terms/Contact pages              |
| ☐    | Terms, Privacy, Refund, Disclaimer reviewed by a lawyer | Legal                                                                           | drafts come in Step 48           |

## 2. Payments

| ☐       | Item                                                                   | Env keys                                                            |
| ------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ☐ ⏳ 🔑 | Razorpay account + KYC (proprietorship allowed) — https://razorpay.com | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| ☐ ⏳    | Razorpay **Route** activation (split payments / vendor payouts)        | same                                                                |

## 3. Messaging

| ☐       | Item                                                                                                           | Env keys                                                                                            |
| ------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| ☐ ⏳    | **DLT registration** (TRAI) — entity, sender ID, SMS templates (via Jio/Airtel/Vi DLT portal)                  | —                                                                                                   |
| ☐ 🔑    | MSG91 (or Twilio) account                                                                                      | `MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, `MSG91_OTP_TEMPLATE_ID`                                        |
| ☐ ⏳ 🔑 | **Meta Business verification** + WhatsApp Business number + approved templates — https://business.facebook.com | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` |
| ☐ 🔑    | Email: Gmail API OAuth app or SMTP provider; SPF + DKIM on domain                                              | `SMTP_*` or `GMAIL_*`                                                                               |
| ☐ 🔑    | Firebase project (push) — https://console.firebase.google.com                                                  | `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY`                                             |

## 4. Platform services

| ☐    | Item                                                                       | Env keys                                                               |
| ---- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| ☐ 🔑 | Google Cloud: OAuth client (Google login) + Maps (Places, Distance Matrix) | `GOOGLE_CLIENT_ID/SECRET`, `GOOGLE_MAPS_API_KEY`                       |
| ☐ 🔑 | Shiprocket (or Delhivery) account                                          | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`                              |
| ☐ 🔑 | Video calls: Daily.co (or Jitsi self-hosted / Zoom)                        | `DAILY_API_KEY`                                                        |
| ☐ 🔑 | AI: Anthropic, OpenAI, xAI, Google Gemini keys (any subset)                | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `XAI_API_KEY`, `GEMINI_API_KEY` |

## 5. Regulated modules (switch on only after these)

| Module           | ☐    | Requirement                                                                                                                                                        |
| ---------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pharmacy         | ☐ ⏳ | Drug licence (retail/wholesale, Form 20/21) + registered pharmacist — **or** tie-up with a licensed e-pharmacy partner                                             |
| Doctors          | ☐    | Only registered medical practitioners; follow Telemedicine Practice Guidelines 2020; verify NMC/State registration                                                 |
| Lab tests        | ☐    | Tie-up with NABL-accredited labs                                                                                                                                   |
| Trains           | ☐ ⏳ | IRCTC authorised agent (through a principal service provider)                                                                                                      |
| Flights / hotels | ☐ ⏳ | Travel-API partner (GDS/consolidator); IATA accreditation only if ticketing directly                                                                               |
| Bus / movies     | ☐ ⏳ | Aggregator partner agreements                                                                                                                                      |
| Govt documents   | ☐    | Assisted-service only; clear "not a government website" notice; authorised channels (e.g. PAN via NSDL/UTIITSL); Aadhaar biometric updates only at Aadhaar centres |
| Real estate      | ☐ ⏳ | RERA agent registration (Bihar RERA first) if brokering deals                                                                                                      |
| Vehicle rental   | ☐ ⏳ | Rent-a-cab / rent-a-motorcycle scheme permit (Bihar transport dept), commercial registration, insurance                                                            |

## 6. Data protection (DPDP Act 2023 + Rules)

| ☐   | Item                                                                    |
| --- | ----------------------------------------------------------------------- |
| ☐   | Consent notices in Hindi + English; purpose-limited data collection     |
| ☐   | Data-access / correction / deletion requests handled (built in Step 48) |
| ☐   | KYC and health documents encrypted at rest; access audit-logged         |
| ☐   | Breach response process + contact for grievances                        |

## 7. App stores

| ☐   | Item                                                                    |
| --- | ----------------------------------------------------------------------- |
| ☐   | Google Play developer account (one-time fee)                            |
| ☐   | Apple Developer Program (yearly fee)                                    |
| ☐   | Expo account for EAS cloud builds                                       |
| ☐   | Privacy-policy URL, app icons, screenshots, health/finance declarations |
