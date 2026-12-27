const os = require('os');
const promClient = require('prom-client');
const { trace, context, propagation } = require('@opentelemetry/api');

const serviceName = process.env.SERVICE_NAME || 'shopmini-service';
const hostname = os.hostname();

// Collect default Node.js process metrics + custom RED metrics
const register = new promClient.Registry();
promClient.collectDefaultMetrics({ register, labels: { service: serviceName } });

const httpRequestsTotal = new promClient.Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['service', 'method', 'route', 'status'],
  registers: [register],
});

const httpRequestDuration = new promClient.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['service', 'method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

function getTraceContext() {
  const span = trace.getActiveSpan();
  if (!span) return { trace_id: 'none', span_id: 'none' };
  const sc = span.spanContext();
  return { trace_id: sc.traceId, span_id: sc.spanId };
}

function log(level, msg, extra = {}) {
  const { trace_id, span_id } = getTraceContext();
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: serviceName,
    host: hostname,
    trace_id,
    span_id,
    msg,
    ...extra,
  };
  console.log(JSON.stringify(entry));
}

const logger = {
  info: (msg, extra) => log('INFO', msg, extra),
  warn: (msg, extra) => log('WARN', msg, extra),
  error: (msg, extra) => log('ERROR', msg, extra),
};

function attachObservability(app) {
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    const { trace_id } = getTraceContext();
    res.setHeader('X-Trace-Id', trace_id);
    res.setHeader('X-Handled-By', `${serviceName}@${hostname}`);

    res.on('finish', () => {
      if (req.path === '/metrics' || req.path === '/health') return;
      const durationSec = Number(process.hrtime.bigint() - start) / 1e9;
      const route = req.route?.path ? `${req.baseUrl || ''}${req.route.path}` : req.path;
      const labels = {
        service: serviceName,
        method: req.method,
        route,
        status: String(res.statusCode),
      };
      httpRequestsTotal.inc(labels);
      httpRequestDuration.observe(labels, durationSec);
    });
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: serviceName, host: hostname });
  });

  app.get('/metrics', async (_req, res) => {
    res.setHeader('Content-Type', register.contentType);
    res.end(await register.metrics());
  });
}

// Fetch helper with automatic W3C traceparent propagation + timeout
async function tracedFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  propagation.inject(context.active(), headers);
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || 5000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, headers, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { logger, attachObservability, tracedFetch, getTraceContext, hostname };
