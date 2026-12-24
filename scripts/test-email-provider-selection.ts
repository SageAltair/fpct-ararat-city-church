import assert from "node:assert/strict";
import {emailDeliveryConfigured,emailDeliverySupportsIdempotency} from "../src/lib/email/resend";
const saved={...process.env};
try{
 process.env.EMAIL_FROM="Church <updates@example.org>";
 delete process.env.SMTP_HOST;delete process.env.SMTP_USER;delete process.env.SMTP_PASS;delete process.env.RESEND_API_KEY;delete process.env.EMAIL_PROVIDER;
 assert.equal(emailDeliveryConfigured(),false);
 process.env.RESEND_API_KEY="re_test_key";
 assert.equal(emailDeliveryConfigured(),true);
 assert.equal(emailDeliverySupportsIdempotency(),true);
 process.env.SMTP_HOST="smtp.example.org";process.env.SMTP_USER="church";process.env.SMTP_PASS="test";
 assert.equal(emailDeliverySupportsIdempotency(),false,"SMTP remains the backward-compatible auto-selection when both providers exist");
 process.env.EMAIL_PROVIDER="resend";
 assert.equal(emailDeliverySupportsIdempotency(),true,"explicit Resend selection enables idempotency and webhook-compatible delivery");
 process.env.EMAIL_PROVIDER="smtp";
 assert.equal(emailDeliverySupportsIdempotency(),false);
 delete process.env.SMTP_PASS;
 assert.equal(emailDeliveryConfigured(),false,"explicit SMTP selection does not silently fall back to Resend");
 console.log("PASS: SMTP/Resend selection and idempotency policy.");
}finally{
 for(const key of Object.keys(process.env))if(!(key in saved))delete process.env[key];
 Object.assign(process.env,saved);
}
