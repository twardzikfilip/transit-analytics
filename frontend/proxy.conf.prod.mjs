// The dev server against the production backend (`npm run start:prod`): /api goes to the server named in TRANSIT_URL,
// e.g. TRANSIT_URL=https://transit.example.org (not in the repository), so its data and its logins are the server's.
// The browser sends Origin: http://localhost:4200, which the server doesn't allow; the proxy sends the server's own.
const url = process.env.TRANSIT_URL;
if (!url) {
  throw new Error(
    'Set TRANSIT_URL to the server, e.g. TRANSIT_URL=https://transit.example.org npm run start:prod',
  );
}
const target = new URL(url).origin;

export default {
  '/api': { target, secure: true, changeOrigin: true, headers: { Origin: target } },
  // Telemetry stays at home, as with the local backend.
  '/otlp': { target: 'http://localhost:4318', secure: false, pathRewrite: { '^/otlp': '' } },
};
