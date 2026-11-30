// Vercel reliably exposes this explicit function path at /api/index. The
// project rewrites API URLs here and passes the original route in a private
// query parameter; restore it before dispatching through Express.
const { server } = require('../server/server');

module.exports = (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const routePath = url.searchParams.get('__devswap_path') || '';
  url.searchParams.delete('__devswap_path');
  const query = url.searchParams.toString();
  req.url = `/api/${routePath}${query ? `?${query}` : ''}`;
  server.emit('request', req, res);
};
