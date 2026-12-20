#!/usr/bin/env python3
"""
Demo kien truc Microservices (Cau 1 - 5) - Khong can thu vien ngoai.
Mo phong he thong ShopMini:
  Client -> API Gateway (Auth JWT, Rate Limit, Circuit Breaker)
         -> Product Service (with Cache)
         -> Order Service -> Payment Service -> Event Bus -> Notification Service
kem theo Trace ID propagation, Structured JSON Logging va Metrics (Prometheus style).
"""
import json
import time
import uuid
import base64
import hashlib
import hmac
from collections import defaultdict
from datetime import datetime, timezone

SECRET = b"shopmini-dev-secret"


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


class Observability:
    def __init__(self):
        self.logs = []
        self.metrics = defaultdict(int)
        self.latencies_ms = defaultdict(list)

    def log(self, level, service, trace_id, span_id, msg, **extra):
        entry = {
            "ts": now_iso(),
            "level": level,
            "service": service,
            "trace_id": trace_id,
            "span_id": span_id,
            "msg": msg,
            **extra,
        }
        self.logs.append(entry)
        print(json.dumps(entry, ensure_ascii=False))

    def record_metric(self, service, status, latency_ms):
        self.metrics[f'http_requests_total{{service="{service}",status="{status}"}}'] += 1
        self.latencies_ms[service].append(latency_ms)

    def export_prometheus(self):
        lines = ["# HELP http_requests_total Total HTTP requests", "# TYPE http_requests_total counter"]
        for k, v in sorted(self.metrics.items()):
            lines.append(f"{k} {v}")
        lines.append("# HELP http_request_duration_ms_avg Average request latency in ms")
        for svc, vals in sorted(self.latencies_ms.items()):
            avg = sum(vals) / len(vals)
            lines.append(f'http_request_duration_ms_avg{{service="{svc}"}} {avg:.2f}')
        return "\n".join(lines)


obs = Observability()


def create_jwt(sub, role):
    header = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()).rstrip(b"=")
    payload = base64.urlsafe_b64encode(
        json.dumps({"sub": sub, "role": role, "iat": int(time.time()), "exp": int(time.time()) + 3600}).encode()
    ).rstrip(b"=")
    sig = hmac.new(SECRET, header + b"." + payload, hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).rstrip(b"=")
    return (header + b"." + payload + b"." + sig_b64).decode()


def verify_jwt(token):
    parts = token.split(".")
    if len(parts) != 3:
        return None
    header, payload, sig = parts
    expected = base64.urlsafe_b64encode(
        hmac.new(SECRET, f"{header}.{payload}".encode(), hashlib.sha256).digest()
    ).rstrip(b"=").decode()
    if not hmac.compare_digest(sig, expected):
        return None
    padded = payload + "=" * (-len(payload) % 4)
    data = json.loads(base64.urlsafe_b64decode(padded))
    if data.get("exp", 0) < time.time():
        return None
    return data


class MessageBroker:
    def __init__(self):
        self.subscribers = defaultdict(list)

    def subscribe(self, topic, handler):
        self.subscribers[topic].append(handler)

    def publish(self, topic, message, trace_id):
        obs.log("INFO", "message-broker", trace_id, uuid.uuid4().hex[:8], f"Published event to {topic}", topic=topic)
        for handler in self.subscribers[topic]:
            handler(message, trace_id)


broker = MessageBroker()


class CircuitBreaker:
    def __init__(self, failure_threshold=2):
        self.failure_threshold = failure_threshold
        self.failures = 0
        self.state = "CLOSED"

    def call(self, fn, *args, **kwargs):
        if self.state == "OPEN":
            raise RuntimeError("CircuitBreaker OPEN - fast fail")
        try:
            res = fn(*args, **kwargs)
            self.failures = 0
            return res
        except Exception:
            self.failures += 1
            if self.failures >= self.failure_threshold:
                self.state = "OPEN"
            raise


class ProductService:
    def __init__(self):
        self.db = {
            "P001": {"id": "P001", "name": "Ban phim co", "price": 1200000, "stock": 10},
            "P002": {"id": "P002", "name": "Chuot khong day", "price": 550000, "stock": 5},
        }
        self.cache = {}

    def get_product(self, product_id, trace_id):
        t0 = time.perf_counter()
        span_id = uuid.uuid4().hex[:8]
        if product_id in self.cache:
            obs.log("INFO", "product-service", trace_id, span_id, "Cache HIT", product_id=product_id)
            res = self.cache[product_id]
        else:
            time.sleep(0.005)  # mo phong DB query
            res = self.db.get(product_id)
            if res:
                self.cache[product_id] = res.copy()
            obs.log("INFO", "product-service", trace_id, span_id, "Cache MISS -> DB query", product_id=product_id)
        ms = (time.perf_counter() - t0) * 1000
        obs.record_metric("product-service", 200 if res else 404, ms)
        return res

    def reserve_stock(self, product_id, qty, trace_id):
        prod = self.db.get(product_id)
        if not prod or prod["stock"] < qty:
            return False
        prod["stock"] -= qty
        self.cache.pop(product_id, None)  # cache invalidation
        obs.log("INFO", "product-service", trace_id, uuid.uuid4().hex[:8], "Stock reserved", product_id=product_id, qty=qty, remaining=prod["stock"])
        return True


class PaymentService:
    def __init__(self):
        self.should_fail = False
        self.payments = {}

    def charge(self, order_id, amount, trace_id):
        t0 = time.perf_counter()
        span_id = uuid.uuid4().hex[:8]
        time.sleep(0.004)
        if self.should_fail:
            obs.log("ERROR", "payment-service", trace_id, span_id, "Gateway timeout", order_id=order_id)
            obs.record_metric("payment-service", 503, (time.perf_counter() - t0) * 1000)
            raise RuntimeError("Payment provider unavailable")
        pay_id = f"PAY-{uuid.uuid4().hex[:6].upper()}"
        self.payments[pay_id] = {"order_id": order_id, "amount": amount, "status": "PAID"}
        obs.log("INFO", "payment-service", trace_id, span_id, "Payment succeeded", payment_id=pay_id, amount=amount)
        obs.record_metric("payment-service", 200, (time.perf_counter() - t0) * 1000)
        return self.payments[pay_id]


class NotificationService:
    def __init__(self):
        self.sent = []

    def on_order_confirmed(self, event, trace_id):
        span_id = uuid.uuid4().hex[:8]
        msg = f"Gui email cho {event['user']}: Don {event['order_id']} thanh toan {event['total']:,} VND thanh cong."
        self.sent.append(msg)
        obs.log("INFO", "notification-service", trace_id, span_id, "Email sent", order_id=event["order_id"], user=event["user"])


class OrderService:
    def __init__(self, product_svc, payment_svc):
        self.product_svc = product_svc
        self.payment_svc = payment_svc
        self.payment_cb = CircuitBreaker(failure_threshold=2)
        self.orders = {}

    def create_order(self, user, product_id, qty, trace_id):
        t0 = time.perf_counter()
        span_id = uuid.uuid4().hex[:8]
        prod = self.product_svc.get_product(product_id, trace_id)
        if not prod:
            obs.record_metric("order-service", 404, (time.perf_counter() - t0) * 1000)
            return {"status": 404, "error": "Product not found"}
        if not self.product_svc.reserve_stock(product_id, qty, trace_id):
            obs.record_metric("order-service", 409, (time.perf_counter() - t0) * 1000)
            return {"status": 409, "error": "Insufficient stock"}

        order_id = f"ORD-{len(self.orders) + 1:04d}"
        total = prod["price"] * qty
        try:
            pay = self.payment_cb.call(self.payment_svc.charge, order_id, total, trace_id)
        except Exception as exc:
            # Compensation (Saga pattern): hoan kho neu thanh toan loi
            self.product_svc.db[product_id]["stock"] += qty
            obs.log("WARN", "order-service", trace_id, span_id, "Saga compensation: restored stock", order_id=order_id, reason=str(exc))
            obs.record_metric("order-service", 503, (time.perf_counter() - t0) * 1000)
            return {"status": 503, "error": str(exc), "cb_state": self.payment_cb.state}

        order = {"order_id": order_id, "user": user, "product_id": product_id, "qty": qty, "total": total, "status": "CONFIRMED", "payment": pay["status"]}
        self.orders[order_id] = order
        obs.log("INFO", "order-service", trace_id, span_id, "Order confirmed", order_id=order_id, total=total)
        broker.publish("order.confirmed", order, trace_id)
        obs.record_metric("order-service", 201, (time.perf_counter() - t0) * 1000)
        return {"status": 201, "data": order}


class APIGateway:
    def __init__(self, order_svc, product_svc):
        self.order_svc = order_svc
        self.product_svc = product_svc
        self.rate_limit = defaultdict(int)

    def handle_request(self, method, path, token=None, body=None):
        trace_id = uuid.uuid4().hex[:16]
        span_id = uuid.uuid4().hex[:8]
        t0 = time.perf_counter()
        if not token:
            obs.log("WARN", "api-gateway", trace_id, span_id, "Missing Authorization token", path=path)
            obs.record_metric("api-gateway", 401, (time.perf_counter() - t0) * 1000)
            return {"status": 401, "error": "Unauthorized"}
        claims = verify_jwt(token)
        if not claims:
            obs.log("WARN", "api-gateway", trace_id, span_id, "Invalid JWT signature", path=path)
            obs.record_metric("api-gateway", 401, (time.perf_counter() - t0) * 1000)
            return {"status": 401, "error": "Invalid token"}
        self.rate_limit[claims["sub"]] += 1
        if self.rate_limit[claims["sub"]] > 10:
            obs.record_metric("api-gateway", 429, (time.perf_counter() - t0) * 1000)
            return {"status": 429, "error": "Too Many Requests"}

        obs.log("INFO", "api-gateway", trace_id, span_id, f"Routing {method} {path}", user=claims["sub"])
        if method == "POST" and path == "/api/orders":
            res = self.order_svc.create_order(claims["sub"], body["product_id"], body["qty"], trace_id)
        elif method == "GET" and path.startswith("/api/products/"):
            pid = path.split("/")[-1]
            prod = self.product_svc.get_product(pid, trace_id)
            res = {"status": 200 if prod else 404, "data": prod}
        else:
            res = {"status": 404, "error": "Not found"}
        obs.record_metric("api-gateway", res["status"], (time.perf_counter() - t0) * 1000)
        return res


def main():
    product_svc = ProductService()
    payment_svc = PaymentService()
    notif_svc = NotificationService()
    broker.subscribe("order.confirmed", notif_svc.on_order_confirmed)
    order_svc = OrderService(product_svc, payment_svc)
    gw = APIGateway(order_svc, product_svc)

    token = create_jwt("student01@fit.hcmus.edu.vn", "customer")
    print("=== 1. Request khong co JWT (401) ===")
    print(gw.handle_request("POST", "/api/orders", body={"product_id": "P001", "qty": 1}))

    print("\n=== 2. Dat hang thanh cong (201) + Async Notification ===")
    print(gw.handle_request("POST", "/api/orders", token=token, body={"product_id": "P001", "qty": 2}))

    print("\n=== 3. Goi GET san pham 2 lan (Cache MISS -> HIT) ===")
    gw.handle_request("GET", "/api/products/P002", token=token)
    gw.handle_request("GET", "/api/products/P002", token=token)

    print("\n=== 4. Payment loi -> Saga bu tru kho + Circuit Breaker OPEN ===")
    payment_svc.should_fail = True
    for i in range(3):
        res = gw.handle_request("POST", "/api/orders", token=token, body={"product_id": "P002", "qty": 1})
        print(f"Attempt {i + 1}:", res)

    print("\n=== 5. Prometheus /metrics snapshot ===")
    print(obs.export_prometheus())
    print("\nTon kho P002 sau Saga compensation:", product_svc.db["P002"]["stock"])
    print("Thong bao da gui:", notif_svc.sent)


if __name__ == "__main__":
    main()
