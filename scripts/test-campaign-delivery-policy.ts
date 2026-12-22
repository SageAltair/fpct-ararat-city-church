import assert from "node:assert/strict";
import { isAmbiguousDeliveryFailure } from "../src/modules/communication/application/delivery-policy";

assert.equal(isAmbiguousDeliveryFailure(new Error("socket timeout"), false), true, "SMTP timeout requires manual provider review");
assert.equal(isAmbiguousDeliveryFailure({ responseCode: 550 }, false), false, "SMTP rejection with a response code can be safely retried");
assert.equal(isAmbiguousDeliveryFailure(new Error("network timeout"), true), false, "idempotent provider timeout can be retried with its key");
assert.equal(isAmbiguousDeliveryFailure(null, false), true, "unknown provider failure is treated conservatively");
console.log("PASS: 4 campaign delivery retry policy assertions.");
