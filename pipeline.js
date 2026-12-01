#!/usr/bin/env node
"use strict";

/* Ozentime Feedback Pipeline v0.1
   Validates and normalizes feedback, then saves a private JSON record.
   It does not publish content or send replies automatically.
*/
const fs = require("fs");
const crypto = require("crypto");

function fail(message) { console.error(`Pipeline error: ${message}`); process.exit(1); }
function readInput() {
  const file = process.argv[2];
  if (file && file !== "-") return JSON.parse(fs.readFileSync(file, "utf8"));
  if (!process.stdin.isTTY) {
    const raw = fs.readFileSync(0, "utf8");
    if (raw.trim()) return JSON.parse(raw);
  }
  fail("Provide a JSON file argument or pipe JSON to stdin.");
}
function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}
const input = readInput();
const customer = cleanText(input.customer, 120);
const email = cleanText(input.email, 254);
const subject = cleanText(input.subject, 200);
const feedback = cleanText(input.feedback, 5000);
const category = cleanText(input.category, 40) || "general";
if (!subject) fail("subject is required.");
if (!feedback) fail("feedback is required.");
if (!["general", "bug", "feature", "security", "performance", "other"].includes(category)) fail("Invalid category.");
if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("email format appears invalid.");
const now = new Date();
const id = "FB-" + now.toISOString().slice(0, 10).replace(/-/g, "") + "-" + crypto.randomBytes(3).toString("hex").toUpperCase();
const record = {
  id, createdAt: now.toISOString(), customer: customer || "Anonymous", email: email || null,
  subject, feedback, category, status: "received", publicDisplay: false,
  reply: null, internalNotes: "", pipelineVersion: "0.1"
};
const outDir = process.env.OZENTIME_OUTPUT_DIR || "./output";
fs.mkdirSync(outDir, { recursive: true });
const outPath = `${outDir}/${id}.json`;
fs.writeFileSync(outPath, JSON.stringify(record, null, 2), { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify({ success: true, id, status: record.status, publicDisplay: record.publicDisplay, outputFile: outPath }, null, 2));
