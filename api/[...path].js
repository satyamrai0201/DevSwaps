// Vercel Functions expect a request handler, not a raw Node HTTP Server
// instance. Forward each invocation through the Express request listener so
// the same API routes and middleware run in production.
const { server } = require('../server/server');

module.exports = (req, res) => {
  server.emit('request', req, res);
};
