// OpenTelemetry SDK initialization (loaded first via: node --require ./shared/tracing.js src/index.js)
const { NodeSDK } = require('@opentelemetry/sdk-node');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');
const resources = require('@opentelemetry/resources');
const { HttpInstrumentation } = require('@opentelemetry/instrumentation-http');
const { ExpressInstrumentation } = require('@opentelemetry/instrumentation-express');

const serviceName = process.env.SERVICE_NAME || 'shopmini-service';
const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://jaeger:4318/v1/traces';

let sdk;
try {
  const resource = resources.resourceFromAttributes
    ? resources.resourceFromAttributes({ 'service.name': serviceName })
    : new resources.Resource({ 'service.name': serviceName });
  sdk = new NodeSDK({
    resource,
    traceExporter: new OTLPTraceExporter({ url: otlpEndpoint }),
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (req) => req.url === '/metrics' || req.url === '/health',
      }),
      new ExpressInstrumentation(),
    ],
  });
  sdk.start();
} catch (err) {
  console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'WARN', service: serviceName, msg: 'OTel init skipped', error: err.message }));
}

process.on('SIGTERM', () => {
  if (sdk) sdk.shutdown().finally(() => process.exit(0));
});
