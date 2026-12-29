// Builds the combined website into site-dist/: one folder, one address.
//
//   /                      the Yaticorp X3 website            (ai-passport/frontend → out/)
//   /login, /dashboard, …  the LMS student app                (yaticorp-lms-student → dist/, its page as lms-app.html)
//   /admin                 the LMS admin                      (yaticorp-lms-admin → dist/, built under /admin/)
//   /yatiadmin             the X3 orders console, part of the website
//
// The website's files go in last, so where two apps have a file of the same name (/privacy, /terms, the icons) the
// website's is the one served. vercel.json sends every other address to the student app. See DEPLOYMENT.md.
//
//   node scripts/build-site.mjs            build the three apps, then put them together
//   node scripts/build-site.mjs --assemble put together what is already built
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const at = (...p) => path.join(root, ...p);
const run = (cmd, cwd) => {
  console.log(`\n▶ ${path.relative(root, cwd) || '.'}: ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit' });
};

if (!process.argv.includes('--assemble')) {
  run('npm run build', at('ai-passport/frontend'));
  run('npm run build -- --mode site', at('yaticorp-lms-student'));
  run('npm run build -- --mode site', at('yaticorp-lms-admin'));
}

const site = at('ai-passport/frontend/out');
const student = at('yaticorp-lms-student/dist');
const admin = at('yaticorp-lms-admin/dist');
for (const [dir, what] of [[site, 'the X3 website'], [student, 'the student app'], [admin, 'the admin']]) {
  if (!fs.existsSync(path.join(dir, 'index.html'))) throw new Error(`build-site: ${what} is not built (${path.relative(root, dir)}/index.html is missing)`);
}
// The admin must have been built for /admin/, or its scripts would be asked for at the root and never found.
if (!fs.readFileSync(path.join(admin, 'index.html'), 'utf8').includes('"/admin/assets/')) {
  throw new Error('build-site: the admin was not built with --mode site (its files are not under /admin/)');
}

const out = at('site-dist');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(student, out, { recursive: true });
fs.renameSync(path.join(out, 'index.html'), path.join(out, 'lms-app.html'));
fs.cpSync(admin, path.join(out, 'admin'), { recursive: true });

// Said out loud, so nobody is surprised which app answers an address both have.
const shared = fs.readdirSync(site).filter((f) => fs.existsSync(path.join(out, f)) && fs.statSync(path.join(site, f)).isFile());
fs.cpSync(site, out, { recursive: true });
if (shared.length) console.log(`\nBoth the website and the student app have: ${shared.join(', ')} — the website's are served.`);
console.log(`\n✓ site-dist/ is ready: the X3 website at /, the student app at /login, the admin at /admin.`);
