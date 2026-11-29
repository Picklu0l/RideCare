import test from "node:test";
import assert from "node:assert/strict";

import { effectiveSenderEmail, isPlaceholderEmail } from "@/lib/utils";
import { fetchAllPages } from "@/lib/supabase/paginate";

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

test("H2: fetchAllPages reads past PostgREST 1,000-row cap cleanly", async () => {
  const dataset = Array.from({ length: 2540 }, (_, i) => ({ id: i }));
  const calls: Array<[number, number]> = [];
  const res = await fetchAllPages(async (from, to) => {
    calls.push([from, to]);
    return { data: dataset.slice(from, to + 1), error: null };
  });
  assert.equal(res.error, null);
  assert.equal(res.data.length, 2540);
  assert.deepEqual(calls, [
    [0, 999],
    [1000, 1999],
    [2000, 2999],
  ]);

  const exact = Array.from({ length: 2000 }, (_, i) => ({ id: i }));
  const exactRes = await fetchAllPages(async (from, to) => ({
    data: exact.slice(from, to + 1),
    error: null,
  }));
  assert.equal(exactRes.data.length, 2000);

  const errRes = await fetchAllPages(async (from) =>
    from === 0
      ? { data: exact.slice(0, 1000), error: null }
      : { data: null, error: { message: "boom" } }
  );
  assert.equal(errRes.error?.message, "boom");
});
