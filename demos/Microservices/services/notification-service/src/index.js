const express = require('express');
const amqp = require('amqplib');
const nodemailer = require('nodemailer');
const { trace, context, propagation } = require('@opentelemetry/api');
const { logger, attachObservability } = require('../shared/observability');

const app = express();
app.use(express.json());
attachObservability(app);

const PORT = process.env.PORT || 3005;
const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://shopmini:shopmini@rabbitmq:5672';
const EXCHANGE = 'shopmini.events';
const QUEUE = 'order.confirmed.queue';
const DLX = 'shopmini.dlx';
const DLQ = 'order.confirmed.dlq';

// --- Real SMTP Transporter (Gmail App Password if configured, else Mailpit local SMTP) ---
const useGmail = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
const transporter = useGmail
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  : nodemailer.createTransport({
      host: process.env.MAILPIT_HOST || 'mailpit',
      port: Number(process.env.MAILPIT_PORT || 1025),
      secure: false,
    });

const smtpMode = useGmail ? `GMAIL_SMTP (${process.env.SMTP_USER})` : 'MAILPIT_LOCAL (http://localhost:8025)';
const sentNotifications = [];
const processedEventIds = new Set();

app.get('/notifications', (req, res) => {
  const userEmail = req.headers['x-user-email'];
  const userRole = req.headers['x-user-role'];
  const filtered =
    !userEmail || userRole === 'ADMIN'
      ? sentNotifications
      : sentNotifications.filter((n) => n.to === userEmail);
  res.json({ smtp_mode: smtpMode, count: filtered.length, items: filtered.slice(0, 50) });
});

async function handleOrderConfirmed(event, rawHeaders = {}) {
  // Extract W3C traceparent from RabbitMQ message headers to continue Jaeger trace!
  const parentCtx = propagation.extract(context.active(), rawHeaders);
  const tracer = trace.getTracer('notification-service');

  await context.with(parentCtx, async () => {
    await tracer.startActiveSpan('rabbitmq.consume order.confirmed', async (span) => {
      try {
        if (processedEventIds.has(event.event_id)) {
          logger.warn('Duplicate event ignored (idempotent)', { event_id: event.event_id, order_id: event.order_id });
          return;
        }
        processedEventIds.add(event.event_id);

        const subject = `[ShopMini] Xac nhan don hang ${event.order_id}`;
        const discountLine = event.coupon_code
          ? `\n- Ma giam gia: ${event.coupon_code} (-${Number(event.discount_amount).toLocaleString('vi-VN')} VND)`
          : '';
        const text = `Xin chao ${event.user_email},\n\nDon hang ${event.order_id} cua ban da thanh toan thanh cong!\n- San pham: ${event.product_name} x${event.qty}${discountLine}\n- Tong thanh toan: ${Number(event.total_amount).toLocaleString('vi-VN')} VND\n- Ma giao dich: ${event.payment_id}\n\nCam on ban da mua sam tai ShopMini!`;

        let deliveryStatus = 'SENT';
        let deliveryError = null;
        try {
          await transporter.sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER || 'ShopMini <no-reply@shopmini.local>',
            to: event.user_email,
            subject,
            text,
          });
        } catch (mailErr) {
          deliveryStatus = 'SMTP_ERROR';
          deliveryError = mailErr.message;
          logger.error('Nodemailer send failed', { order_id: event.order_id, to: event.user_email, error: mailErr.message });
        }

        const record = {
          event_id: event.event_id,
          order_id: event.order_id,
          to: event.user_email,
          subject,
          total_amount: event.total_amount,
          smtp_mode: smtpMode,
          status: deliveryStatus,
          error: deliveryError,
          sent_at: new Date().toISOString(),
        };
        sentNotifications.unshift(record);
        logger.info('Notification processed', {
          event_id: event.event_id,
          order_id: event.order_id,
          to: event.user_email,
          smtp_mode: smtpMode,
          status: deliveryStatus,
        });
      } finally {
        span.end();
      }
    });
  });
}

async function startConsumer() {
  for (let i = 0; i < 25; i++) {
    try {
      const conn = await amqp.connect(RABBITMQ_URL);
      const ch = await conn.createChannel();
      await ch.assertExchange(EXCHANGE, 'topic', { durable: true });
      await ch.assertExchange(DLX, 'direct', { durable: true });
      await ch.assertQueue(DLQ, { durable: true });
      await ch.bindQueue(DLQ, DLX, 'order.confirmed.dlq');

      await ch.assertQueue(QUEUE, {
        durable: true,
        deadLetterExchange: DLX,
        deadLetterRoutingKey: 'order.confirmed.dlq',
      });
      await ch.bindQueue(QUEUE, EXCHANGE, 'order.confirmed');
      ch.prefetch(10);

      logger.info('Notification consumer listening on RabbitMQ', { queue: QUEUE, smtp_mode: smtpMode });
      ch.consume(QUEUE, async (msg) => {
        if (!msg) return;
        try {
          const event = JSON.parse(msg.content.toString());
          await handleOrderConfirmed(event, msg.properties.headers || {});
          ch.ack(msg);
        } catch (err) {
          logger.error('Failed to process message -> DLQ', { error: err.message });
          ch.nack(msg, false, false);
        }
      });
      return;
    } catch (err) {
      logger.warn('Waiting for RabbitMQ...', { attempt: i + 1, error: err.message });
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

startConsumer();
app.listen(PORT, () => logger.info(`Notification Service listening on port ${PORT}`, { smtp_mode: smtpMode }));
