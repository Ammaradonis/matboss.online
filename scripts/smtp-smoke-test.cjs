const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;

  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const separator = line.indexOf('=');
    if (separator === -1) continue;

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"'))
      || (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadDotEnv(path.join(process.cwd(), '.env'));

const required = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error(`Missing required SMTP env vars: ${missing.join(', ')}`);
  process.exit(1);
}

const port = Number(process.env.SMTP_PORT || '587');
const secure = process.env.SMTP_SECURE
  ? process.env.SMTP_SECURE.toLowerCase() === 'true'
  : port === 465;
const requireTLS = process.env.SMTP_REQUIRE_TLS
  ? process.env.SMTP_REQUIRE_TLS.toLowerCase() === 'true'
  : !secure;
const authMethod = process.env.SMTP_AUTH_METHOD?.trim() || 'PLAIN';
const to = process.argv[2] || process.env.SMTP_TEST_TO || 'info@matboss.online';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST.trim(),
  port,
  secure,
  requireTLS,
  auth: {
    user: process.env.SMTP_USER.trim(),
    pass: process.env.SMTP_PASS,
  },
  authMethod,
});

async function main() {
  await transporter.verify();
  const result = await transporter.sendMail({
    from: process.env.SMTP_FROM?.trim() || 'MatBoss <info@matboss.online>',
    to,
    subject: 'MatBoss Postal SMTP smoke test',
    text: 'Postal SMTP is configured for MatBoss.',
  });

  console.log(`SMTP verified and test email queued: ${result.messageId || 'no message id returned'}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
