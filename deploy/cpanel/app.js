// Start file for cPanel's "Setup Node.js App".
try {
  new WebAssembly.Memory({ initial: 1 });
} catch {
  // Node reserves several GB of address space for this, more than shared hosting allows.
  console.error(
    'NextZen cannot start: in "Setup Node.js App" add the variable NODE_OPTIONS with the value --disable-wasm-trap-handler, then press Restart.',
  );
  process.exit(1);
}
process.env.TOKIO_WORKER_THREADS ??= '2'; // few threads for the database engine
require('./apps/api/dist/main.js');
