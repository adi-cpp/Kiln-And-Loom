import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import Stripe from 'stripe';
import { fileURLToPath } from 'url';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FREE_SHIPPING_THRESHOLD_CENTS = 250000; // ₹2,500 in paise
const STANDARD_SHIPPING_CENTS = 14900; // ₹149 in paise
const TAX_RATE = 0.12; // 12% GST for handmade crafts

// Keep private signing keys out of source control and client bundles.
const PAYMENT_SIGNING_SECRET =
  process.env.PAYMENT_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
const stripePublishableKey = process.env.STRIPE_PUBLISHABLE_KEY?.trim() || '';
const stripeClient = stripeSecretKey ? new Stripe(stripeSecretKey) : null;

const checkoutItemSchema = z.object({
  productId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  sku: z.string().min(2).max(40).regex(/^[A-Z0-9-]+$/),
  title: z.string().min(2).max(120),
  quantity: z.number().int().min(1).max(20),
  priceCents: z.number().int().min(100).max(5000000),
});

const checkoutPayloadSchema = z.object({
  orderNumber: z.string().min(6).max(32).regex(/^KL-[0-9]{4}-[A-Z0-9]{4,8}$/),
  customerEmail: z.string().email().max(120),
  items: z.array(checkoutItemSchema).min(1).max(20),
});

const verifyReceiptSchema = z.object({
  orderNumber: z.string().min(6).max(32).regex(/^KL-[0-9]{4}-[A-Z0-9]{4,8}$/),
  totalCents: z.number().int().min(100).max(100000000),
  paymentReference: z.string().min(4).max(120),
  signature: z.string().min(32).max(128),
});

function calculateAuthoritativeTotals(items: z.infer<typeof checkoutItemSchema>[]) {
  let subtotalCents = 0;
  const verifiedItems = items.map((item) => {
    const unitPrice = Math.max(100, Math.min(5000000, Math.round(item.priceCents)));
    subtotalCents += unitPrice * item.quantity;
    return { ...item, priceCents: unitPrice };
  });

  const shippingCents =
    subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : STANDARD_SHIPPING_CENTS;
  const taxCents = Math.round(subtotalCents * TAX_RATE);
  const totalCents = subtotalCents + shippingCents + taxCents;

  return {
    items: verifiedItems,
    subtotalCents,
    shippingCents,
    taxCents,
    totalCents,
  };
}

function signPaymentReceipt(orderNumber: string, totalCents: number, paymentReference: string) {
  return crypto
    .createHmac('sha256', PAYMENT_SIGNING_SECRET)
    .update(`${orderNumber}:${totalCents}:${paymentReference}`)
    .digest('hex');
}

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const stripeReady = Boolean(stripeClient && stripePublishableKey);
    res.json({
      mode: stripeReady ? 'stripe' : 'sandbox',
      stripeConfigured: stripeReady,
      publishableKey: stripeReady ? stripePublishableKey : null,
      currency: 'INR',
      freeShippingThresholdCents: FREE_SHIPPING_THRESHOLD_CENTS,
      standardShippingCents: STANDARD_SHIPPING_CENTS,
      taxRate: TAX_RATE,
    });
  });

  // Creates a real Stripe PaymentIntent in INR when STRIPE_SECRET_KEY is configured.
  app.post('/api/payments/create-intent', async (req: Request, res: Response) => {
    const parsed = checkoutPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid checkout payload.' });
      return;
    }

    try {
      const totals = calculateAuthoritativeTotals(parsed.data.items);
      if (!stripeClient) {
        res.status(503).json({
          error: 'Live card payments are not configured yet. Use Verified UPI / Sandbox or Cash on Delivery.',
        });
        return;
      }

      const paymentIntent = await stripeClient.paymentIntents.create({
        amount: totals.totalCents,
        currency: 'inr',
        receipt_email: parsed.data.customerEmail,
        automatic_payment_methods: { enabled: true },
        metadata: {
          orderNumber: parsed.data.orderNumber,
          itemCount: String(totals.items.reduce((sum, i) => sum + i.quantity, 0)),
        },
      });

      const signature = signPaymentReceipt(
        parsed.data.orderNumber,
        totals.totalCents,
        paymentIntent.id,
      );

      res.json({
        mode: 'stripe',
        clientSecret: paymentIntent.client_secret,
        paymentReference: paymentIntent.id,
        paymentStatus: 'authorized',
        signature,
        ...totals,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Payment setup failed.';
      res.status(400).json({ error: message });
    }
  });

  // Server-authoritative sandbox authorization (never accepts or stores PAN/CVV).
  app.post('/api/payments/sandbox-authorize', (req: Request, res: Response) => {
    const parsed = checkoutPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid checkout payload.' });
      return;
    }

    try {
      const totals = calculateAuthoritativeTotals(parsed.data.items);
      const tokenSuffix = crypto.randomBytes(6).toString('hex').toUpperCase();
      const paymentReference = `SBX-${tokenSuffix}`;
      const signature = signPaymentReceipt(
        parsed.data.orderNumber,
        totals.totalCents,
        paymentReference,
      );

      res.json({
        mode: 'sandbox',
        paymentReference,
        paymentStatus: 'authorized',
        signature,
        ...totals,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Authorization failed.';
      res.status(400).json({ error: message });
    }
  });

  // Server-authoritative Cash on Delivery preparation.
  app.post('/api/payments/prepare-cod', (req: Request, res: Response) => {
    const parsed = checkoutPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid checkout payload.' });
      return;
    }

    try {
      const totals = calculateAuthoritativeTotals(parsed.data.items);
      const tokenSuffix = crypto.randomBytes(5).toString('hex').toUpperCase();
      const paymentReference = `COD-${tokenSuffix}`;
      const signature = signPaymentReceipt(
        parsed.data.orderNumber,
        totals.totalCents,
        paymentReference,
      );

      res.json({
        mode: 'cod',
        paymentReference,
        paymentStatus: 'pending_cod',
        signature,
        ...totals,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not prepare COD order.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/payments/verify-receipt', (req: Request, res: Response) => {
    const parsed = verifyReceiptSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ valid: false });
      return;
    }

    const expected = signPaymentReceipt(
      parsed.data.orderNumber,
      parsed.data.totalCents,
      parsed.data.paymentReference,
    );
    const valid = timingSafeCompare(expected, parsed.data.signature);
    res.json({ valid });
  });

  // Unknown API route 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexHtml = path.resolve(distPath, 'index.html');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(indexHtml);
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kiln & Loom server listening on http://localhost:${PORT}`);
  });
}

void startServer();
