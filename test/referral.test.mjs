import { test } from "node:test";
import assert from "node:assert/strict";
import { LINKS, withReferralSource, REFERRAL_SOURCE } from "../dist/config.js";

test("referral source constant", () => {
  assert.equal(REFERRAL_SOURCE, "statusgrove_mcp");
});

test("every product link carries source=statusgrove_mcp", () => {
  for (const [k, v] of Object.entries(LINKS)) {
    const u = new URL(v);
    assert.equal(u.searchParams.get("source"), "statusgrove_mcp", k);
    assert.ok(/(^|\.)statusgrove\.com$/.test(u.hostname), k);
  }
});

test("withReferralSource preserves existing query params and hash", () => {
  assert.equal(withReferralSource("https://statusgrove.com/pricing?plan=pro&lang=zh#top"), "https://statusgrove.com/pricing?plan=pro&lang=zh&source=statusgrove_mcp#top");
  assert.equal(withReferralSource("https://app.statusgrove.com/s/acme?source=other"), "https://app.statusgrove.com/s/acme?source=statusgrove_mcp");
  assert.equal(withReferralSource("not a url"), "not a url");
});
