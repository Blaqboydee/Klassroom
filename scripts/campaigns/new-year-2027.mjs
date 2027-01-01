// scripts/campaigns/new-year-2027.mjs — New Year greeting + platform updates, Jan 2027.
// Sent to every confirmed account (students and instructors) by scripts/broadcast-everyone.mjs.

export const id = "new-year-2027";

const APP = "https://klassroom.cv";
const SIGN_OFF = "Dee, Klassroom";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const content = {
  student: {
    subject: "Happy New Year from Klassroom 🎉 + what's new",
    preview: "Compliments of the season. Here's what's changed before classes resume.",
    intro: "Compliments of the season, and a happy new year from all of us at Klassroom! We hope the holidays gave you time to rest and recharge. Happy resumption in advance. Here's to a year of learning, building and finishing strong.",
    lead: "While you were away, we've been busy making Klassroom better. Here's what's new:",
    sections: [
      ["🔐", "Your account is now more secure", "Every account now has a password, and new accounts confirm their email before signing in. If you used to sign in with just your email, you'll be asked to set a password the next time you log in. It only takes a minute, and your classes, submissions and streaks are all still there. Forgot your password? Use “Forgot password?” on the sign-in page."],
      ["📎", "Submit files, not just links", "Many assignments can now take files: images, PDFs, Word and Excel documents, code files, design files or a zipped project folder. If you're learning HTML and CSS, you can upload your files directly, with no GitHub or deploying needed. Your instructor decides what each assignment accepts."],
      ["📚", "Class notes in one place", "Your instructors can now share their class notes on Klassroom. Open Notes on your dashboard to read them in your browser or download them any time."],
      ["✏️", "A clearer submission record", "You can still edit a submission after you've handed it in. If you change it after the due date or after it's been graded, your instructor will see that, so the record stays fair for everyone."],
    ],
    cta: ["Go to Klassroom", `${APP}/login`],
    closing: "Thank you for learning with us. See you in class!",
  },
  admin: {
    subject: "Happy New Year from Klassroom 🎉 + new tools for your classes",
    preview: "Compliments of the season. Class notes, file submissions and more are ready for resumption.",
    intro: "Compliments of the season, and a happy new year from all of us at Klassroom! Thank you for everything you poured into your students last year. We hope the break was restful, and we wish you a happy resumption in advance.",
    lead: "We've used the holidays to make Klassroom a better tool for your classes. Here's what's new:",
    sections: [
      ["📚", "Share your class notes", "Upload your notes as PDFs from the new Notes page. Students in your class can read them on their dashboard. You can also schedule a note to appear on a set date, so you can upload ahead of time without spoiling the next lesson."],
      ["📎", "Assignments that accept files", "For each assignment, choose what students hand in: a link, files, or either. You also choose which file types: images, documents, code, design files or ZIP folders. This opens Klassroom up to design, UI/UX, data analysis and beginner web classes. For HTML/CSS work, click “Preview web page” to see the student's page rendered right inside Klassroom."],
      ["✏️", "Fairer grading records", "If a student changes their work after the due date or after you've graded it, you'll see an “edited late” or “changed after grade” flag. It shows in the submissions table, the grading view and the CSV export."],
      ["🔐", "Stronger account security", "Every account now needs a password, and new accounts confirm their email. Some of your students may not have set a password yet. Your dashboard shows how many, with one button to email them all a set-up link. We'd recommend doing this before your first class back."],
    ],
    cta: ["Open your dashboard", `${APP}/dashboard/admin`],
    closing: "Here's to a great year of teaching.",
  },
};

/**
 * The name as the person typed it. Full name, not a guessed "first name": many
 * people enter surname first, so splitting would greet them by their surname.
 * Only all-lowercase / ALL-CAPS names get their capitalisation tidied
 * ("adeyemi taiwo" → "Adeyemi Taiwo"). Falls back to "there".
 */
export function greetingName(fullName) {
  const name = String(fullName ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!name) return "there";
  if (name !== name.toLowerCase() && name !== name.toUpperCase()) return name;
  return name.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
}

export function build(user) {
  const c = content[user.role === "admin" ? "admin" : "student"];
  const name = greetingName(user.name);
  const sectionsHtml = c.sections.map(([icon, title, body]) => `
          <p style="margin:22px 0 4px;font-size:15px;font-weight:700;color:#1a1916">${icon} ${esc(title)}</p>
          <p style="margin:0;font-size:14px;line-height:1.65;color:#444">${esc(body)}</p>`).join("");
  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#f5f4f1;font-family:'Helvetica Neue',Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.preview)}</div>
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 16px">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#fff;border-radius:16px;border:1px solid #e5e3de;padding:36px 36px 32px">
        <tr><td>
          <p style="margin:0 0 28px;font-size:15px;font-weight:700;letter-spacing:0.04em;color:#00897b">Klassroom</p>
          <p style="margin:0 0 14px;font-size:15px;color:#1a1916">Hi ${esc(name)},</p>
          <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#444">${esc(c.intro)}</p>
          <p style="margin:0;font-size:14px;line-height:1.65;color:#444">${esc(c.lead)}</p>
          ${sectionsHtml}
          <a href="${c.cta[1]}" style="display:inline-block;margin-top:28px;padding:12px 22px;background:#00897b;color:#fff;border-radius:10px;text-decoration:none;font-size:14px;font-weight:600">${esc(c.cta[0])}</a>
          <p style="margin:28px 0 4px;font-size:14px;line-height:1.65;color:#444">${esc(c.closing)}</p>
          <p style="margin:0;font-size:14px;color:#1a1916;font-weight:600">${esc(SIGN_OFF)}</p>
          <hr style="margin:28px 0;border:none;border-top:1px solid #e5e3de">
          <p style="margin:0;font-size:11px;line-height:1.6;color:#aaa">You're receiving this one-time service update because you have a Klassroom account, and it includes changes to how you sign in. Questions? Just reply to this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  const text = [
    `Hi ${name},`, "", c.intro, "", c.lead, "",
    ...c.sections.flatMap(([icon, title, body]) => [`${icon} ${title}`, body, ""]),
    `${c.cta[0]}: ${c.cta[1]}`, "", c.closing, "", SIGN_OFF, "", "—",
    "You're receiving this one-time service update because you have a Klassroom account, and it includes changes to how you sign in. Questions? Just reply to this email.",
  ].join("\n");
  return { subject: c.subject, html, text };
}
