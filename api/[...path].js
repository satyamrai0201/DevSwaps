// Vercel invokes the exported Node HTTP server for both API requests and
// WebSocket upgrades routed through the project-level rewrites.
module.exports = require('../server/server').server;
