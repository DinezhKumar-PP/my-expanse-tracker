// Waits until something answers on a local port: node scripts/wait-for-port.mjs 8080

import { connect } from 'node:net';

const port = Number(process.argv[2]);

function attempt() {
  const socket = connect(port, '127.0.0.1');
  socket.once('connect', () => socket.destroy());
  socket.once('error', () => setTimeout(attempt, 500));
}

console.log(`Waiting for the backend on port ${port}...`);
attempt();
