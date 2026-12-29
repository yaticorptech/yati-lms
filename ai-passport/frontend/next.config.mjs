// Next.js builds the site as plain static files (out/), which the backend (backend/server.js) and Vercel serve
// exactly as before. In development, /api is passed to the backend on :8787.
const dev = process.env.NODE_ENV !== 'production';
// public settings, read from NEXT_PUBLIC_* or the older VITE_* names so existing .env files and host settings keep working
const pick = (k) => process.env[`NEXT_PUBLIC_${k}`] ?? process.env[`VITE_${k}`] ?? '';

// the LMS apps' dev servers (yaticorp-lms-student and yaticorp-lms-admin, started with --mode site)
const LMS_STUDENT_DEV = process.env.LMS_STUDENT_DEV || 'http://localhost:5173';
const LMS_ADMIN_DEV = process.env.LMS_ADMIN_DEV || 'http://localhost:5174';

/** @type {import('next').NextConfig} */
export default {
  output: dev ? undefined : 'export',
  turbopack: { root: import.meta.dirname },
  reactStrictMode: false, // the page scripts must start exactly once
  devIndicators: false, // no Next.js badge in the corner while running `npm run dev` (it never shows on the live site)
  // `npm run dev` only: a phone or tablet on the same Wi-Fi can open the site at http://<this computer's IP>:3000 with
  // all its scripts (smooth scrolling, animations). Without this, Next.js blocks them for any address but localhost.
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*'],
  images: { unoptimized: true },
  env: {
    APP_TRACK_API: pick('TRACK_API'),
    APP_TRACK_URL: pick('TRACK_URL'),
    APP_RAZORPAY_KEY_ID: pick('RAZORPAY_KEY_ID'),
  },
  // `npm run dev` only. /api goes to this site's own server. The rest is the combined website (../../DEPLOYMENT.md),
  // so one address works in development as it does live: /admin is the LMS admin's dev server, and any address that
  // is not a page or file of this site (/login, /dashboard, …) is the LMS student app's.
  ...(dev && {
    rewrites: async () => ({
      afterFiles: [
        { source: '/api/:path*', destination: 'http://localhost:8787/api/:path*' },
        { source: '/admin', destination: `${LMS_ADMIN_DEV}/admin/` },
        { source: '/admin/:path*', destination: `${LMS_ADMIN_DEV}/admin/:path*` },
      ],
      fallback: [{ source: '/:path*', destination: `${LMS_STUDENT_DEV}/:path*` }],
    }),
  }),
};
