import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseStatusPage, looksLikeStatusPage, resolveStatusPage } from "../dist/statuspage.js";
import { isPrivateAddress } from "../dist/net.js";

const fixture = (n) => readFileSync(new URL("./fixtures/" + n, import.meta.url), "utf8");

test("parses English demo status page", () => {
  const html = fixture("status-page-demo-en.html");
  assert.equal(looksLikeStatusPage(html), true);
  const s = parseStatusPage(html);
  assert.equal(s.name, "Harbor demo");
  assert.equal(s.overall, "operational");
  assert.equal(s.overallLabel, "Operational");
  assert.equal(s.isDemo, true);
  assert.equal(s.components.length, 4);
  const checkout = s.components.find((c) => c.name === "Checkout");
  assert.equal(checkout.url, "https://example.com/checkout");
  assert.equal(checkout.status, "operational");
  assert.equal(checkout.statusLabel, "Operational");
  assert.equal(checkout.uptime30d, "96.8%");
  assert.equal(checkout.history30d.down, 1);
  assert.equal(s.incidents.length, 1);
  assert.equal(s.incidents[0].title, "Checkout was not responding");
  assert.deepEqual(s.incidents[0].updates.map((u) => u.stage), ["Investigating", "Identified", "Monitoring", "Resolved"]);
});

test("parses Chinese demo status page", () => {
  const s = parseStatusPage(fixture("status-page-demo-zh.html"));
  assert.equal(s.locale, "zh-CN");
  assert.equal(s.overall, "operational");
  assert.equal(s.isDemo, true);
  assert.equal(s.components.length, 4);
  assert.equal(s.components[0].status, "operational");
  assert.equal(s.incidents[0].updates.length, 4);
});

test("404 page is not a status page", () => {
  assert.equal(looksLikeStatusPage(fixture("status-page-404.html")), false);
});

test("resolves slugs and URLs", () => {
  assert.deepEqual(resolveStatusPage("acme", "https://app.statusgrove.com"), { slug: "acme", url: "https://app.statusgrove.com/s/acme" });
  assert.deepEqual(resolveStatusPage("/s/acme", "https://app.statusgrove.com"), { slug: "acme", url: "https://app.statusgrove.com/s/acme" });
  assert.deepEqual(resolveStatusPage("https://statusgrove.com/s/acme/", "https://app.statusgrove.com"), { slug: "acme", url: "https://statusgrove.com/s/acme" });
  assert.throws(() => resolveStatusPage("Bad Slug", "https://app.statusgrove.com"));
  assert.throws(() => resolveStatusPage("https://example.com/foo", "https://app.statusgrove.com"));
});

test("private address detection", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.1.1", "172.16.0.1", "169.254.169.254", "::1", "fd00::1"]) assert.equal(isPrivateAddress(ip), true, ip);
  for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700::1111"]) assert.equal(isPrivateAddress(ip), false, ip);
});
