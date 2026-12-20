# Signora AI contact delivery

Both the homepage and /contact render the same form. The previous POST /contact handler always returned 503 without reading the body. The new form posts to /api/contact. The legacy POST route uses the same validation and delivery handler. No browser script receives a provider credential.

## Configure the sender

1. Add a sending domain or subdomain you control in [Resend Domains](https://resend.com/domains). Publish the DNS records shown by Resend, including SPF and DKIM, and wait for the verified status. Use a real address on that domain for the From field. The Gmail address is the destination, not the sending domain.
2. In a dedicated Resend workspace, create a server-only [API key](https://resend.com/api-keys) that can both send and retrieve sent email. Choose Full access for this implementation. Sending-only access cannot perform delivery checks. Keep it in the hosting secret manager or an untracked local .env. Do not paste it into chat, browser code, CI output or a repository.
3. For local development, copy .env.example to .env beside server.js and set the values below. Existing process variables take precedence. Use Node 24 or newer with node:sqlite enabled. Run npm ci, npm run build, npm run lint, then npm start. Windows PowerShell can use npm.cmd. Restart after configuration changes.
4. In production run npm start as one long-lived Node service with outbound HTTPS access to api.resend.com, a private writable persistent volume and HTTPS at the public edge. Use the provider's port assignment. Static hosting, ephemeral functions and multiple replicas require a shared durable queue, shared rate limiter and coordinated workers before use.

| Variable | Setting |
| --- | --- |
| RESEND_API_KEY | Required server secret with send and read access |
| CONTACT_FROM_EMAIL | Required verified-domain mailbox only, without a display name |
| CONTACT_RECIPIENT_EMAIL | workwithsignora@gmail.com, also the default if unset |
| CONTACT_PUBLIC_ORIGIN | Exact production HTTPS origin, including any nonstandard port, without a trailing slash. Leave blank for local HTTP on localhost or 127.0.0.1. |
| CONTACT_DATA_DIR | Directory for contact.sqlite outside the public web root. Defaults to .contact-data in the project. Mount this directory on persistent private storage. |
| CONTACT_TRUST_PROXY | Default 0 uses the connection address. Set 1 only if a trusted proxy overwrites X-Real-IP with the validated client IP and direct access to the process is blocked. |
| PORT | Default 3000 |

Require a canonical hostname at the proxy. Disable logging of request and response bodies, Authorization headers and email data in proxy and monitoring tools. Allow only the service account to read secrets and the database. Apply an edge rate limit or bot challenge for distributed abuse. Review the pre-launch privacy page and email retention policy before publishing.

## What happens on submit

- POST /api/contact accepts same-origin JSON or form data up to 24 KiB. Full name, work email, service, project description and consent are required. Company, phone, industry and budget are optional. The server restricts fields, rejects control characters and the honeypot, and escapes HTML. Only the configured team mailbox receives the submitted message. The customer receives fixed acknowledgment text.
- Initial limits are 12 submissions per ten minutes per IP, 30 per minute per process, three distinct inquiries per customer per hour and 180 status checks per IP per minute. In-memory counters reset on restart.
- Resend returns a message ID on [send](https://resend.com/docs/api-reference/emails/send-email). HTTP 202 means pending. The browser posts an opaque reference to /api/contact/status. It polls for about 45 seconds, then offers a new check. Repeated identical submissions use the same reference and provider [idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys) for up to 24 hours. After a confirmed terminal failure, an unchanged form can start a new attempt after a minute.
- The worker [retrieves the business email](https://resend.com/docs/api-reference/emails/retrieve-email) and verifies its recipient and Reply-To. Only delivered, opened or clicked events allow HTTP 200 and the success message. Delivery means acceptance by the receiving mail server. It cannot guarantee inbox placement. The worker sends the customer acknowledgment only after this check. Its separate delivery state never causes a duplicate team email.
- SQLite retains random references, timestamps, provider IDs, keyed fingerprints and retry metadata for approximately 24 hours. The application does not persist raw form contents, email addresses or IPs to disk. Resend and the recipient mailboxes process and retain the messages. The worker retries status lookups and acknowledgment sends with backoff while the record exists. A failed initial send requires customer retry because the original form is not stored. When rotating the API key, first drain pending jobs because the key also authenticates the fingerprints.
- Missing configuration or unavailable private storage returns 503. Invalid data, cross-origin requests and rate limits are rejected. On network failure the browser retains the form in the current tab. JavaScript is required for inline feedback and polling. The direct POST fallback returns JSON.

## Verify before launch

Run npm run test:contact and npm test. Automated tests validate input, inspect the two email templates and exercise rejection and failure paths. They do not manufacture successful provider events or send test email.

With the production settings installed, submit a unique inquiry using a real customer inbox you control. Check the reference on the success screen and run the following read-only command on the same host within 24 hours, replacing SIG-REFERENCE with that reference.

    npm run contact:verify -- SIG-REFERENCE

The command queries Resend for both real provider records and reports only routing and delivery checks. It exits nonzero for incomplete checks. If pending, retry after the worker has processed both events. Check the Resend dashboard for API permission, sender verification, bounce, suppression or quota issues. If the first email was delivered and the acknowledgment failed, investigate the acknowledgment separately without resubmitting the business inquiry.

Confirm the actual message in workwithsignora@gmail.com, inspect all fields, open Reply to Customer and confirm the draft recipient matches the submitted work email. Confirm the acknowledgment in the customer inbox and check spam folders. Do not label delivery verified until both mailboxes have been checked.
