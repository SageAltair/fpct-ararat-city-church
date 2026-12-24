import { createHmac, timingSafeEqual } from "node:crypto";
const MAX_CLOCK_SKEW_SECONDS=300;
const TRACKED=new Set(["email.sent","email.delivered","email.delivery_delayed","email.bounced","email.complained","email.opened","email.clicked","email.failed","email.suppressed"]);
export type ResendCampaignEvent={type:string;created_at?:string;data?:{email_id?:string;to?:string|string[];created_at?:string;click?:{link?:string}}};
export function verifyResendWebhook(rawBody:string,headers:Headers,secret:string|undefined,nowSeconds=Math.floor(Date.now()/1000)):ResendCampaignEvent{
 if(!secret||!secret.startsWith("whsec_"))throw new Error("Webhook verification is not configured.");
 const id=headers.get("svix-id"),timestamp=headers.get("svix-timestamp"),signatures=headers.get("svix-signature");
 if(!id||!timestamp||!signatures||!/^\d+$/.test(timestamp))throw new Error("Missing webhook signature headers.");
 const ts=Number(timestamp);if(!Number.isSafeInteger(ts)||Math.abs(nowSeconds-ts)>MAX_CLOCK_SKEW_SECONDS)throw new Error("Webhook timestamp is outside the allowed window.");
 const key=Buffer.from(secret.slice(6),"base64");if(!key.length)throw new Error("Webhook signing secret is invalid.");
 const expected=createHmac("sha256",key).update(id+"."+timestamp+"."+rawBody).digest("base64");
 const valid=signatures.split(" ").some(entry=>{const [version,value]=entry.split(",",2);if(version!=="v1"||!value)return false;const a=Buffer.from(value),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b)});
 if(!valid)throw new Error("Invalid webhook signature.");
 const event=JSON.parse(rawBody) as ResendCampaignEvent;
 if(!event||typeof event.type!=="string"||typeof event.data?.email_id!=="string")throw new Error("Invalid email event payload.");
 if(!TRACKED.has(event.type))throw new Error("Unsupported webhook event.");
 return event;
}
export function getResendEventRecipient(value:string|string[]|undefined):string|null{const v=Array.isArray(value)?value[0]:value;return typeof v==="string"&&v.includes("@")?v.trim().toLowerCase():null}
export function getResendEventOccurredAt(event:ResendCampaignEvent):string{const v=event.data?.created_at??event.created_at;return v&&!Number.isNaN(Date.parse(v))?new Date(v).toISOString():new Date().toISOString()}
export function getResendClickHost(event:ResendCampaignEvent):string|null{const v=event.data?.click?.link;if(!v)return null;try{return new URL(v).host.slice(0,255)}catch{return null}}
