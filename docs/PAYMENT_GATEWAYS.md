# Payment gateway configuration

All provider credentials are **server-only**. Never prefix these variables with `NEXT_PUBLIC_`, commit real values, or paste secret keys into chat.

## Required server environment

```env
NEXT_PUBLIC_SITE_URL=https://hosting.everestai.cloud
SUPABASE_SERVICE_ROLE_KEY=<Supabase service role secret>
ESEWA_ENVIRONMENT=sandbox
ESEWA_PRODUCT_CODE=<eSewa merchant product code>
ESEWA_SECRET_KEY=<eSewa signing secret>
KHALTI_ENVIRONMENT=sandbox
KHALTI_SECRET_KEY=<Khalti test secret>
```

The application uses the Supabase publishable key in the browser and server session client. The service role secret is used only by the payment callback routes for trusted settlement. Keep it in the VPS environment, never in GitHub source or browser configuration.

## eSewa

- Start with the merchant sandbox credentials and `ESEWA_ENVIRONMENT=sandbox`.
- Configure the merchant product code and signing secret issued for the same eSewa merchant account.
- Success callback: `https://hosting.everestai.cloud/api/payments/esewa/success`
- Failure callback: `https://hosting.everestai.cloud/dashboard/instances/new?checkout=cancelled`
- The callback verifies the signed response and then queries eSewa's transaction-status endpoint before settling the order.
- Switch to `production` only after eSewa merchant onboarding and a successful sandbox test.

## Khalti

- Start with the Khalti test secret and `KHALTI_ENVIRONMENT=sandbox`.
- Return URL: `https://hosting.everestai.cloud/api/payments/khalti/return` (the intent ID is appended by the application).
- The return handler performs a server-to-server lookup with Khalti before settling the order.
- Switch to `production` only after merchant approval and successful sandbox tests.

## Manual payment

Manual payment requires no provider API key. The application atomically creates a pending plan order, payment request, and billing ticket record, then displays the payment reference and sends the customer to:

https://discord.gg/vSwJ6dKgws

The customer must open a ticket in the billing/payment category and provide the payment reference. Staff approval marks the plan order approved; it does not credit the wallet. Rejection marks the order rejected. Never ask customers to send passwords, OTPs, recovery codes, or full card details.

## Important launch limits

- eSewa and Khalti checkout currently accept NPR only.
- Hourly checkout charges/reserves an initial 24-hour estimate. This is **not** live hourly metering.
- A successful payment approves the plan order but does not provision compute. The host agent, isolation, quotas, lifecycle controls, and health checks remain a separate launch gate.
- Test duplicate callbacks, wrong amounts, expired intents, failed/cancelled payments, and repeated manual approval/rejection before production activation.
