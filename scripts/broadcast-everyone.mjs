// scripts/broadcast-everyone.mjs — one-off email to EVERY confirmed Klassroom account
// (students and instructors), regardless of notification settings. For important
// service updates only. Content lives in scripts/campaigns/<id>.mjs.
//
//   Dry run (counts recipients, sends nothing):
//     node --env-file=.env.local scripts/broadcast-everyone.mjs new-year-2027
//   Preview files (writes student + instructor HTML to ./broadcast-preview/):
//     node --env-file=.env.local scripts/broadcast-everyone.mjs new-year-2027 --preview
//   Test (both versions to one address, nothing recorded):
//     node --env-file=.env.local scripts/broadcast-everyone.mjs new-year-2027 --test you@example.com
//   Send for real:
//     node --env-file=.env.local scripts/broadcast-everyone.mjs new-year-2027 --send
//
// Every successful send is logged in the `broadcastLog` collection, so re-running
// --send (e.g. after hitting Resend's daily limit) only emails people who haven't
// had it yet. Unconfirmed accounts (emailVerified: false) are skipped.

import fs from "fs";
import path from "path";
import { MongoClient } from "mongodb";
import { Resend } from "resend";

const FROM = "Dee from Klassroom <notifications@klassroom.cv>";
const REPLY_TO = process.env.BROADCAST_REPLY_TO || "support@klassroom.cv";

const args = process.argv.slice(2);
const campaignId = args[0];
const flag = (f) => args.includes(f);
const testTo = flag("--test") ? args[args.indexOf("--test") + 1] : null;

if (!campaignId || campaignId.startsWith("--")) {
  console.error("Usage: node --env-file=.env.local scripts/broadcast-everyone.mjs <campaign> [--preview | --test <email> | --send]");
  process.exit(1);
}
const campaign = await import(new URL(`./campaigns/${campaignId}.mjs`, import.meta.url)).catch(() => null);
if (!campaign) { console.error(`No campaign file scripts/campaigns/${campaignId}.mjs`); process.exit(1); }
if (!process.env.MONGODB_URI) { console.error("Missing MONGODB_URI — pass --env-file=.env.local"); process.exit(1); }
if ((testTo || flag("--send")) && !process.env.RESEND_API_KEY) {
  console.error("Missing RESEND_API_KEY in .env.local — needed to send (dry run and --preview work without it).");
  process.exit(1);
}

const mask = (e) => e.replace(/^(.{2}).*(@.*)$/, "$1***$2");

// Obvious typos of common providers — mail to these bounces and hurts deliverability.
const TYPO_DOMAIN = /@(g?mail\.co[mn]?[a-z]*|gmai[lp]?\.[a-z]+|gmial\.[a-z]+|gamil\.[a-z]+|yahoo\.(con|cm|om|co)|yaho\.[a-z]+|hotmail\.(con|cm)|outlook\.(con|cm))$/i;
const KNOWN_GOOD = /@(gmail\.com|yahoo\.com|hotmail\.com|outlook\.com)$/i;
const looksMistyped = (email) => !KNOWN_GOOD.test(email) && TYPO_DOMAIN.test(email);

if (flag("--preview")) {
  const dir = path.resolve("broadcast-preview");
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, user] of [["student.html", { name: "ada okafor", role: "student" }], ["instructor.html", { name: "Tunde Bakare", role: "admin" }]]) {
    fs.writeFileSync(path.join(dir, file), campaign.build(user).html);
  }
  console.log(`Wrote ${dir}/student.html and instructor.html`);
  process.exit(0);
}

if (testTo) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  for (const role of ["student", "admin"]) {
    const msg = campaign.build({ name: "Dee", role });
    const { error } = await resend.emails.send({ from: FROM, replyTo: REPLY_TO, to: testTo, subject: `[TEST ${role === "admin" ? "instructor" : "student"}] ${msg.subject}`, html: msg.html, text: msg.text });
    console.log(error ? `FAILED ${role}: ${error.message}` : `sent ${role} version to ${testTo}`);
    await new Promise((r) => setTimeout(r, 600));
  }
  process.exit(0);
}

const client = await new MongoClient(process.env.MONGODB_URI).connect();
try {
  const db = client.db();
  const users = await db.collection("users")
    .find({ email: { $type: "string", $ne: "" }, emailVerified: { $ne: false } }, { projection: { name: 1, email: 1, role: 1 } })
    .toArray();
  const unconfirmed = await db.collection("users").countDocuments({ emailVerified: false });
  const already = new Set((await db.collection("broadcastLog").find({ campaign: campaign.id }, { projection: { userId: 1 } }).toArray()).map((d) => d.userId));
  const mistyped = users.filter((u) => looksMistyped(u.email));
  const pending = users.filter((u) => !already.has(u._id.toHexString()) && !looksMistyped(u.email));

  const byRole = (list, r) => list.filter((u) => (r === "admin" ? u.role === "admin" : u.role !== "admin")).length;
  console.log(`Campaign: ${campaign.id}`);
  console.log(`Recipients: ${users.length} (${byRole(users, "student")} students, ${byRole(users, "admin")} instructors)`);
  console.log(`Skipped: ${unconfirmed} unconfirmed account(s), ${mistyped.length} mistyped address(es)`);
  for (const u of mistyped) console.log(`  ✗ mistyped: ${u.name} <${u.email.replace(/^(.{2})[^@]*/, "$1***")}>`);
  console.log(`Already sent: ${already.size} · Still to send: ${pending.length}`);
  for (const u of pending) console.log(`  ${u.role === "admin" ? "instructor" : "student   "}  ${campaign.greetingName(u.name).padEnd(28)} ${mask(u.email)}`);

  if (!flag("--send")) { console.log("\nDry run — nothing sent. Re-run with --send to deliver."); process.exit(0); }

  const resend = new Resend(process.env.RESEND_API_KEY);
  let ok = 0, failed = 0;
  for (const u of pending) {
    const msg = campaign.build(u);
    const { error } = await resend.emails.send({ from: FROM, replyTo: REPLY_TO, to: u.email, subject: msg.subject, html: msg.html, text: msg.text });
    if (error) {
      failed++;
      console.error(`  FAILED ${mask(u.email)}: ${error.message}`);
      if (/daily|quota|limit/i.test(error.message)) { console.error("Looks like Resend's sending limit — stopping. Re-run --send later to continue."); break; }
    } else {
      ok++;
      await db.collection("broadcastLog").insertOne({ campaign: campaign.id, userId: u._id.toHexString(), email: u.email, sentAt: new Date() });
      console.log(`  sent   ${mask(u.email)}`);
    }
    await new Promise((r) => setTimeout(r, 600)); // Resend allows ~2 requests/second
  }
  console.log(`\nDone: ${ok} sent, ${failed} failed, ${pending.length - ok - failed} not attempted.`);
} finally {
  await client.close();
}
