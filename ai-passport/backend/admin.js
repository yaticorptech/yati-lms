// Create an admin, or set a new password for an existing one.
// Run: cd backend && npm run admin        (asks for the email and password)
//      npm run admin -- manager@example.com nepal    → a Nepal office manager (signs in at /yatiadmin like
//      everyone, and sees the Nepal list only). These can also be made in the console: Nepal → Manager access.
import readline from 'node:readline';
import { MongoClient } from 'mongodb';
import { hashPassword, MIN_PASSWORD } from './admin-auth.js';
import { dbNameFrom } from './db-name.js';

const { MONGODB_URI = 'mongodb://127.0.0.1:27017' } = process.env;

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let muted = false;
rl._writeToOutput = (s) => {
  if (!muted) rl.output.write(s);
};
async function ask(question, hide = false) {
  process.stdout.write(question);
  muted = hide;
  const answer = await new Promise((resolve) => rl.question('', resolve));
  muted = false;
  if (hide) process.stdout.write('\n');
  return answer;
}

const email = String(process.argv[2] || (await ask('Admin email: '))).trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('That is not a valid email address.');
  process.exit(1);
}
const pw = await ask('New password (hidden): ', true);
if (pw.length < MIN_PASSWORD) {
  console.error(`Use at least ${MIN_PASSWORD} characters.`);
  process.exit(1);
}
if ((await ask('Type it again: ', true)) !== pw) {
  console.error('The two passwords do not match.');
  process.exit(1);
}
rl.close();

const client = new MongoClient(MONGODB_URI);
await client.connect();
const Admins = client.db(dbNameFrom(MONGODB_URI)).collection('admins');
await Admins.createIndex({ email: 1 }, { unique: true });
const nepal = String(process.argv[3] || '').toLowerCase() === 'nepal';
const r = await Admins.updateOne(
  { email },
  // a role is only ever set when asked for: changing a password never turns a super admin into a manager, or back
  { $set: { password: await hashPassword(pw), updatedAt: new Date(), ...(nepal ? { role: 'nepal' } : {}) }, $setOnInsert: { createdAt: new Date() } },
  { upsert: true },
);
console.log(r.upsertedCount ? `✓ ${nepal ? 'Nepal manager' : 'Admin'} created: ${email}` : `✓ Password changed for ${email}`);
await client.close();
