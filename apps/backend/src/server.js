import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

import { createCoreProcess } from './core/coreProcess.js';
import { createSpeiRouter } from './routes/spei.js';

const app = express();
app.use(express.json());

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const coreExecutablePath = path.join(
  __dirname,
  '..',
  '..',
  '..',
  'packages',
  'core',
  'bin',
  'spei_core.exe'
);

const coreClient = createCoreProcess({ executablePath: coreExecutablePath });

app.use('/v1/spei', createSpeiRouter({ coreClient }));
app.use((req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

const port = Number(process.env.PORT) || 4020;
app.listen(port, () => {
  process.stdout.write(`Backend listening on http://localhost:${port}\n`);
});

