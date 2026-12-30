import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const TARGET_VUS = Number(__ENV.TARGET_VUS || 200);

export const options = {
  stages: [
    { duration: '5s', target: Math.min(50, TARGET_VUS) },
    { duration: '10s', target: TARGET_VUS },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
};

export default function () {
  const res = http.get(`${BASE_URL}/api/products/P001`);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'has product P001': (r) => r.body && r.body.includes('"P001"'),
  });
  sleep(1 + Math.random() * 1.5);
}
