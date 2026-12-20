#!/usr/bin/env python3
"""
Demo Lambda Architecture (Cau 17 - 18) - Khong can thu vien ngoai.
Minh hoa 3 tang:
  1. Batch Layer: doc du lieu lich su (immutable raw dataset) -> tinh Batch View chinh xac.
  2. Speed Layer: xu ly su kien streaming moi den sau batch cutoff -> tinh Real-time View.
  3. Serving Layer: hop nhat Batch View + Real-time View (khong trung lap theo cutoff_ts) -> Bao cao thong ke.
"""
import json
from collections import defaultdict

# Du lieu tho lich su trong Data Lake (immutable append-only)
RAW_DATA_LAKE = [
    {"event_id": "E01", "ts": "2026-12-20T08:00:00Z", "region": "HCM", "category": "Laptop", "amount": 20000000},
    {"event_id": "E02", "ts": "2026-12-20T08:15:00Z", "region": "HN",  "category": "Phone",  "amount": 15000000},
    {"event_id": "E03", "ts": "2026-12-20T08:40:00Z", "region": "HCM", "category": "Phone",  "amount": 12000000},
    {"event_id": "E04", "ts": "2026-12-20T09:00:00Z", "region": "DN",  "category": "Laptop", "amount": 18000000},
]

# Su kien streaming moi den sau thoi diem Batch cutoff (09:00:00Z)
STREAM_EVENTS = [
    {"event_id": "E04", "ts": "2026-12-20T09:00:00Z", "region": "DN",  "category": "Laptop", "amount": 18000000},  # trung voi batch
    {"event_id": "E05", "ts": "2026-12-20T09:12:00Z", "region": "HCM", "category": "Laptop", "amount": 25000000},
    {"event_id": "E06", "ts": "2026-12-20T09:18:00Z", "region": "HN",  "category": "Audio",  "amount": 3000000},
]

BATCH_CUTOFF = "2026-12-20T09:00:00Z"


def run_batch_layer(raw_records, cutoff_ts):
    view = defaultdict(lambda: {"orders": 0, "revenue": 0})
    for r in raw_records:
        if r["ts"] <= cutoff_ts:
            view[r["region"]]["orders"] += 1
            view[r["region"]]["revenue"] += r["amount"]
    return dict(view)


def run_speed_layer(stream_records, after_ts):
    view = defaultdict(lambda: {"orders": 0, "revenue": 0})
    for r in stream_records:
        if r["ts"] > after_ts:  # watermark loai trung voi Batch Layer
            view[r["region"]]["orders"] += 1
            view[r["region"]]["revenue"] += r["amount"]
    return dict(view)


def serving_layer_merge(batch_view, realtime_view):
    merged = {}
    regions = sorted(set(batch_view.keys()) | set(realtime_view.keys()))
    for reg in regions:
        b = batch_view.get(reg, {"orders": 0, "revenue": 0})
        rt = realtime_view.get(reg, {"orders": 0, "revenue": 0})
        merged[reg] = {
            "batch_orders": b["orders"],
            "realtime_orders": rt["orders"],
            "total_orders": b["orders"] + rt["orders"],
            "total_revenue": b["revenue"] + rt["revenue"],
        }
    return merged


def main():
    batch_view = run_batch_layer(RAW_DATA_LAKE, BATCH_CUTOFF)
    realtime_view = run_speed_layer(STREAM_EVENTS, BATCH_CUTOFF)
    report = serving_layer_merge(batch_view, realtime_view)

    print("=== 1. Raw Data Lake (Immutable) ===")
    for r in RAW_DATA_LAKE:
        print(f"  {r['event_id']} | {r['ts']} | {r['region']} | {r['category']:6s} | {r['amount']:>10,} VND")

    print(f"\n=== 2. Batch View (cutoff <= {BATCH_CUTOFF}) ===")
    print(json.dumps(batch_view, indent=2))

    print(f"\n=== 3. Real-time View (stream > {BATCH_CUTOFF}, loai trung E04) ===")
    print(json.dumps(realtime_view, indent=2))

    print("\n=== 4. Serving Layer - Bao cao Thong ke Hop nhat ===")
    grand_total = sum(v["total_revenue"] for v in report.values())
    print(f"{'Khu vuc':<8} | {'Batch':>5} | {'RT':>3} | {'Tong don':>8} | {'Doanh thu (VND)':>18}")
    print("-" * 55)
    for reg, v in report.items():
        print(f"{reg:<8} | {v['batch_orders']:>5} | {v['realtime_orders']:>3} | {v['total_orders']:>8} | {v['total_revenue']:>18,}")
    print("-" * 55)
    print(f"{'TONG':<8} | {'':>5} | {'':>3} | {sum(v['total_orders'] for v in report.values()):>8} | {grand_total:>18,}")


if __name__ == "__main__":
    main()
