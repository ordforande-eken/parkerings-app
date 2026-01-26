import express from 'express';
import { handleOfferResponse } from '../services/offer.js';

const router = express.Router();

/**
 * Webhook för att ta emot SMS-svar från 46elks
 * 
 * Förväntat format på svar:
 * - "JA XXXXXX" för att acceptera (där XXXXXX är verifieringskoden)
 * - "NEJ XXXXXX" för att tacka nej
 * 
 * Allt annat ignoreras för säkerhet.
 */
router.post('/webhook', async (req, res) => {
  try {
    const { from, message } = req.body;

    console.log(`📨 SMS mottaget från ${from}: ${message}`);

    if (!from || !message) {
      return res.status(400).json({ error: 'Missing from or message' });
    }

    // Hantera svaret via offer-tjänsten
    const result = await handleOfferResponse(from, message);

    console.log(`📋 Resultat: ${result.action} - ${result.message}`);

    // Returnera alltid 200 till 46elks för att bekräfta mottagning
    res.status(200).json({ 
      success: result.success, 
      action: result.action,
      message: result.message 
    });

  } catch (error) {
    console.error('❌ Error processing SMS webhook:', error);
    // Returnera 200 ändå så 46elks inte försöker igen
    res.status(200).json({ error: 'Error processing SMS' });
  }
});

export default router;
