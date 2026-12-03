// Serving the student app to a phone on the same Wi-Fi: the app's own Vite settings, opened to the network, with the
// API reached through this server (/api and /socket.io are passed on to localhost:5000) so the phone never has to
// reach "localhost" itself and the API sees a local request.
import { mergeConfig } from 'vite';
import base from './vite.config.js';
const local = (proxy) => { proxy.on('proxyReq', (req) => req.setHeader('origin', 'http://localhost:5180')); proxy.on('proxyReqWs', (req) => req.setHeader('origin', 'http://localhost:5180')); };
export default (env) => mergeConfig(typeof base === 'function' ? base(env) : base, {
  server: {
    host: true, port: 5180, strictPort: true,
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true, configure: local },
      '/socket.io': { target: 'http://localhost:5000', changeOrigin: true, ws: true, configure: local },
    },
  },
});
