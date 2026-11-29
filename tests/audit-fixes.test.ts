import test from "node:test";
import assert from "node:assert/strict";

import { effectiveSenderEmail, isPlaceholderEmail } from "@/lib/utils";

test("H1: seeded placeholder sender_email is ignored and falls back to GMAIL_USER", () => {
  assert.equal(isPlaceholderEmail(""), true);
  assert.equal(isPlaceholderEmail("ridecare.motors@gmail.com"), true);
  assert.equal(isPlaceholderEmail("foo@example.com"), true);
  assert.equal(isPlaceholderEmail("biswajitpowerhub@gmail.com"), false);

  assert.equal(
    effectiveSenderEmail("ridecare.motors@gmail.com", "biswajitpowerhub@gmail.com"),
    "biswajitpowerhub@gmail.com"
  );
  assert.equal(
    effectiveSenderEmail("", "biswajitpowerhub@gmail.com"),
    "biswajitpowerhub@gmail.com"
  );
  assert.equal(
    effectiveSenderEmail("owner@showroom.in", "biswajitpowerhub@gmail.com"),
    "owner@showroom.in"
  );
  assert.equal(effectiveSenderEmail("ridecare.motors@gmail.com", ""), "");
});
