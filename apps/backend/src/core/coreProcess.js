import { spawn } from 'child_process';

export function createCoreProcess({ executablePath }) {
  const coreProcess = spawn(executablePath);

  let pendingRequestResolver = null;

  coreProcess.stdout.on('data', (data) => {
    const output = data.toString().trim();

    if (!output.includes('COBOL_SPEI_RESP:') || !pendingRequestResolver) return;

    const parts = output.split(':');
    const payloadParts = parts.slice(1);

    pendingRequestResolver(payloadParts.join(':'));
    pendingRequestResolver = null;
  });

  coreProcess.stderr.on('data', (data) => {
    if (!pendingRequestResolver) return;
    pendingRequestResolver(`ERR:${data.toString().trim()}`);
    pendingRequestResolver = null;
  });

  return {
    sendFrame(frame) {
      if (pendingRequestResolver) {
        const error = new Error('Core is currently processing another request.');
        error.code = 'CORE_BUSY';
        throw error;
      }

      return new Promise((resolve) => {
        pendingRequestResolver = resolve;
        coreProcess.stdin.write(`${frame}\n`);
      });
    }
  };
}
