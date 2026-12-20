#!/usr/bin/env python3
"""
Demo Event-Driven Architecture (Cau 13 - 16) - Khong can thu vien ngoai.
Mo phong pipeline nhap don hang:
  Order API -> Input Validation (Schema) -> Topic (order.created / order.dlq)
           -> Multiple Consumers (Inventory, Billing, Notification)
           -> Idempotency check + Trace ID/Span ID + Structured Logs + Consumer Lag
"""
import json
import uuid
from collections import defaultdict
from datetime import datetime, timezone


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def validate_order_input(payload):
    errors = []
    if not isinstance(payload.get("order_id"), str) or not payload["order_id"].startswith("ORD-"):
        errors.append("order_id phai bat dau bang 'ORD-'")
    if not isinstance(payload.get("customer_email"), str) or "@" not in payload["customer_email"]:
        errors.append("customer_email khong hop le")
    items = payload.get("items")
    if not isinstance(items, list) or len(items) == 0:
        errors.append("items phai la mang khong rong")
    else:
        for i, item in enumerate(items):
            if item.get("qty", 0) <= 0 or item.get("unit_price", -1) < 0:
                errors.append(f"items[{i}] co qty/unit_price khong hop le")
    return errors


class EventBus:
    def __init__(self):
        self.topics = defaultdict(list)
        self.offsets = defaultdict(lambda: defaultdict(int))  # group -> topic -> committed offset
        self.groups = defaultdict(list)

    def register_consumer(self, group, topic, handler):
        self.groups[group].append((topic, handler))

    def publish(self, topic, event):
        offset = len(self.topics[topic])
        envelope = {"offset": offset, "topic": topic, "timestamp": now_iso(), "event": event}
        self.topics[topic].append(envelope)
        print(json.dumps({"level": "INFO", "component": "broker", "topic": topic, "offset": offset, "trace_id": event.get("trace_id"), "event_id": event.get("event_id")}, ensure_ascii=False))
        return offset

    def poll_all(self):
        for group, subs in self.groups.items():
            for topic, handler in subs:
                cur = self.offsets[group][topic]
                while cur < len(self.topics[topic]):
                    env = self.topics[topic][cur]
                    handler(group, env)
                    cur += 1
                    self.offsets[group][topic] = cur

    def consumer_lag(self):
        report = {}
        for group, subs in self.groups.items():
            for topic, _ in subs:
                latest = len(self.topics[topic])
                committed = self.offsets[group][topic]
                report[f"{group}:{topic}"] = latest - committed
        return report


def main():
    bus = EventBus()
    processed_ids = defaultdict(set)  # idempotency per consumer group
    inventory = {"P001": 10, "P002": 3}

    def log_trace(service, trace_id, event_id, msg, level="INFO", **extra):
        print(json.dumps({"ts": now_iso(), "level": level, "service": service, "trace_id": trace_id, "span_id": uuid.uuid4().hex[:8], "event_id": event_id, "msg": msg, **extra}, ensure_ascii=False))

    def inventory_consumer(group, env):
        evt = env["event"]
        if evt["event_id"] in processed_ids[group]:
            log_trace("inventory-consumer", evt["trace_id"], evt["event_id"], "Duplicate event ignored (idempotent)", level="WARN")
            return
        for item in evt["data"]["items"]:
            inventory[item["sku"]] = inventory.get(item["sku"], 0) - item["qty"]
        processed_ids[group].add(evt["event_id"])
        log_trace("inventory-consumer", evt["trace_id"], evt["event_id"], "Inventory updated", offset=env["offset"], stock=inventory)

    def billing_consumer(group, env):
        evt = env["event"]
        total = sum(i["qty"] * i["unit_price"] for i in evt["data"]["items"])
        log_trace("billing-consumer", evt["trace_id"], evt["event_id"], "Invoice generated", offset=env["offset"], total=total)

    def notification_consumer(group, env):
        evt = env["event"]
        log_trace("notification-consumer", evt["trace_id"], evt["event_id"], "Email queued", to=evt["data"]["customer_email"])

    bus.register_consumer("inventory-group", "order.created", inventory_consumer)
    bus.register_consumer("billing-group", "order.created", billing_consumer)
    bus.register_consumer("notify-group", "order.created", notification_consumer)

    inputs = [
        {"order_id": "ORD-1001", "customer_email": "an@example.com", "items": [{"sku": "P001", "qty": 2, "unit_price": 1200000}]},
        {"order_id": "BAD-ID", "customer_email": "sai-email", "items": [{"sku": "P002", "qty": -1, "unit_price": 500000}]},
    ]

    print("=== 1. Tiep nhan & Kiem tra hop le (Validation) ===")
    first_event = None
    for payload in inputs:
        trace_id = uuid.uuid4().hex[:16]
        event_id = f"EVT-{uuid.uuid4().hex[:8].upper()}"
        errors = validate_order_input(payload)
        if errors:
            log_trace("order-ingestion-api", trace_id, event_id, "Validation failed -> DLQ", level="ERROR", errors=errors)
            bus.publish("order.dlq", {"event_id": event_id, "trace_id": trace_id, "errors": errors, "raw": payload})
        else:
            evt = {"event_id": event_id, "event_type": "OrderCreated", "trace_id": trace_id, "data": payload}
            if first_event is None:
                first_event = evt
            bus.publish("order.created", evt)

    # Mo phong gui trung (duplicate delivery - at-least-once)
    print("\n=== 2. Mo phong gui trung su kien (At-least-once delivery) ===")
    bus.publish("order.created", first_event)

    print("\n=== 3. Lag truoc khi consumers xu ly ===")
    print(bus.consumer_lag())

    print("\n=== 4. Consumers poll & xu ly song song ===")
    bus.poll_all()

    print("\n=== 5. Lag sau khi xu ly & DLQ count ===")
    print("Consumer lag:", bus.consumer_lag())
    print("DLQ messages:", len(bus.topics["order.dlq"]))


if __name__ == "__main__":
    main()
