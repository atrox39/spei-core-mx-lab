import { Router } from 'express';
import crypto from 'crypto';

function validateClabe(clabe) {
  return typeof clabe === 'string' && clabe.length === 18;
}

export function createSpeiRouter({ coreClient }) {
  const router = Router();

  router.post('/outbound', async (req, res) => {
    const { originClabe, destinationClabe, amount } = req.body;

    if (!validateClabe(originClabe) || !validateClabe(destinationClabe)) {
      return res.status(400).json({ error: 'Invalid CLABE format (must be 18 digits).' });
    }

    const destinationBank = destinationClabe.substring(0, 3);
    const amountCentsText = Math.round(Number(amount) * 100)
      .toString()
      .padStart(10, '0');

    const frame = `${originClabe}${destinationBank}${amountCentsText}`;
    const trackingKey = crypto.randomInt(1000000, 9999999).toString();

    let coreResponseRaw;
    try {
      coreResponseRaw = await coreClient.sendFrame(frame);
    } catch (err) {
      if (err?.code === 'CORE_BUSY') {
        return res.status(503).json({ error: 'The core is currently processing another request.' });
      }
      return res.status(500).json({ error: 'Core execution failed.' });
    }

    const coreParts = coreResponseRaw.split(':');
    const banxicoCode = coreParts[0];
    const transactionState = coreParts[1] ?? '';
    const balanceCents = coreParts[2] ?? '';
    const balance = Number(balanceCents) / 100;

    if (banxicoCode === 'ERR') {
      return res.status(500).json({
        trackingKey,
        status: 'SYSTEM_ERROR',
        reason: transactionState || 'DB2_CONNECTION_FAILED'
      });
    }

    if (banxicoCode === 'H2') {
      return res.status(404).json({
        trackingKey,
        status: 'REJECTED',
        banxicoCode,
        reason: transactionState || 'ORIGIN_ACCOUNT_NOT_FOUND'
      });
    }

    if (banxicoCode === '00') {
      return res.status(200).json({
        trackingKey,
        status: 'SETTLED',
        architecture: 'COBOL_MASTER_DATABASE_PERSISTENCE',
        banxicoCode,
        remainingBalanceDb2: balance
      });
    }

    return res.status(400).json({
      trackingKey,
      status: 'RETURNED',
      banxicoCode,
      reason: transactionState,
      currentBalanceDb2: balance
    });
  });

  return router;
}

