#!/usr/bin/env python3
"""
Demo Event Sourcing + CQRS (Cau 9 - 12) - Khong can thu vien ngoai.
Domain: He thong Tai khoan Ngan hang (LedgerBank).
Minh hoa:
  1. Append-only Event Store (event_id, aggregate_id, version, event_type, payload, timestamp)
  2. Aggregate Root validation + Optimistic Concurrency Control (expected_version)
  3. Snapshot + Replay / Time-Travel tai bat ky version nao
  4. CQRS Read Model (Projection) ho tro xuat danh sach (Cau 11)
"""
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path

STORE_FILE = Path(__file__).parent / "_event_store.jsonl"


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class EventStore:
    def __init__(self):
        self.events = []
        self.snapshots = {}  # aggregate_id -> {version, state}

    def append(self, aggregate_id, expected_version, event_type, payload):
        current_events = self.load(aggregate_id)
        current_version = current_events[-1]["version"] if current_events else 0
        if expected_version != current_version:
            raise ValueError(f"Concurrency conflict: expected v{expected_version}, actual v{current_version}")
        evt = {
            "event_id": uuid.uuid4().hex[:12],
            "aggregate_id": aggregate_id,
            "version": current_version + 1,
            "event_type": event_type,
            "payload": payload,
            "timestamp": now_iso(),
        }
        self.events.append(evt)
        with STORE_FILE.open("a", encoding="utf-8") as f:
            f.write(json.dumps(evt, ensure_ascii=False) + "\n")
        return evt

    def load(self, aggregate_id, up_to_version=None, after_version=0):
        res = [e for e in self.events if e["aggregate_id"] == aggregate_id and e["version"] > after_version]
        if up_to_version is not None:
            res = [e for e in res if e["version"] <= up_to_version]
        return res

    def save_snapshot(self, aggregate_id, version, state):
        self.snapshots[aggregate_id] = {"version": version, "state": json.loads(json.dumps(state))}


class AccountAggregate:
    def __init__(self):
        self.id = None
        self.owner = None
        self.balance = 0
        self.status = "NEW"
        self.version = 0

    def apply(self, evt):
        t, p = evt["event_type"], evt["payload"]
        if t == "AccountOpened":
            self.id, self.owner, self.balance, self.status = evt["aggregate_id"], p["owner"], p["initial_balance"], "ACTIVE"
        elif t == "MoneyDeposited":
            self.balance += p["amount"]
        elif t == "MoneyWithdrawn":
            self.balance -= p["amount"]
        elif t == "AccountFrozen":
            self.status = "FROZEN"
        self.version = evt["version"]

    @classmethod
    def rehydrate(cls, store, aggregate_id, up_to_version=None, use_snapshot=True):
        agg = cls()
        after_v = 0
        if use_snapshot and up_to_version is None and aggregate_id in store.snapshots:
            snap = store.snapshots[aggregate_id]
            agg.__dict__.update(json.loads(json.dumps(snap["state"])))
            after_v = snap["version"]
        for evt in store.load(aggregate_id, up_to_version=up_to_version, after_version=after_v):
            agg.apply(evt)
        return agg


class AccountListProjection:
    """Read Model (CQRS) toi uu cho truy van xuat danh sach."""
    def __init__(self):
        self.rows = {}

    def project(self, evt):
        aid, t, p = evt["aggregate_id"], evt["event_type"], evt["payload"]
        if t == "AccountOpened":
            self.rows[aid] = {"id": aid, "owner": p["owner"], "balance": p["initial_balance"], "status": "ACTIVE", "tx_count": 1, "version": evt["version"]}
        elif t == "MoneyDeposited":
            self.rows[aid]["balance"] += p["amount"]
            self.rows[aid]["tx_count"] += 1
            self.rows[aid]["version"] = evt["version"]
        elif t == "MoneyWithdrawn":
            self.rows[aid]["balance"] -= p["amount"]
            self.rows[aid]["tx_count"] += 1
            self.rows[aid]["version"] = evt["version"]
        elif t == "AccountFrozen":
            self.rows[aid]["status"] = "FROZEN"
            self.rows[aid]["version"] = evt["version"]

    def rebuild_from_scratch(self, store):
        self.rows.clear()
        for evt in store.events:
            self.project(evt)

    def list_accounts(self, status=None):
        data = list(self.rows.values())
        if status:
            data = [r for r in data if r["status"] == status]
        return sorted(data, key=lambda x: x["id"])


def handle_command(store, projection, aggregate_id, cmd_type, data):
    agg = AccountAggregate.rehydrate(store, aggregate_id)
    if cmd_type == "OpenAccount":
        if agg.version != 0:
            raise ValueError("Tai khoan da ton tai")
        evt = store.append(aggregate_id, 0, "AccountOpened", {"owner": data["owner"], "initial_balance": data["initial_balance"]})
    elif cmd_type == "DepositMoney":
        if agg.status != "ACTIVE" or data["amount"] <= 0:
            raise ValueError("Khong the nap tien")
        evt = store.append(aggregate_id, agg.version, "MoneyDeposited", {"amount": data["amount"]})
    elif cmd_type == "WithdrawMoney":
        if agg.status != "ACTIVE" or agg.balance < data["amount"]:
            raise ValueError("So du khong du hoac tai khoan bi khoa")
        evt = store.append(aggregate_id, agg.version, "MoneyWithdrawn", {"amount": data["amount"]})
    elif cmd_type == "FreezeAccount":
        evt = store.append(aggregate_id, agg.version, "AccountFrozen", {"reason": data["reason"]})
    else:
        raise ValueError("Unknown command")
    projection.project(evt)
    # Tao snapshot moi 3 event
    if evt["version"] % 3 == 0:
        agg.apply(evt)
        store.save_snapshot(aggregate_id, evt["version"], agg.__dict__)
    return evt


def main():
    if STORE_FILE.exists():
        STORE_FILE.unlink()
    store = EventStore()
    proj = AccountListProjection()

    cmds = [
        ("ACC-001", "OpenAccount", {"owner": "Nguyen Van An", "initial_balance": 1000000}),
        ("ACC-001", "DepositMoney", {"amount": 500000}),
        ("ACC-001", "WithdrawMoney", {"amount": 300000}),   # v3 -> snapshot
        ("ACC-001", "DepositMoney", {"amount": 200000}),
        ("ACC-002", "OpenAccount", {"owner": "Tran Thi Binh", "initial_balance": 2000000}),
        ("ACC-002", "FreezeAccount", {"reason": "Nghi ngo gian lan"}),
    ]
    for aid, ctype, payload in cmds:
        handle_command(store, proj, aid, ctype, payload)

    print("=== 1. Event Store (Append-Only Log) ===")
    for e in store.events:
        print(json.dumps(e, ensure_ascii=False))

    print("\n=== 2. Read Model - Xuat danh sach tai khoan (CQRS Query) ===")
    print(json.dumps(proj.list_accounts(), ensure_ascii=False, indent=2))

    print("\n=== 3. Time-Travel Replay: ACC-001 tai version 2 ===")
    old_acc = AccountAggregate.rehydrate(store, "ACC-001", up_to_version=2, use_snapshot=False)
    print(f"ACC-001 @ v2 -> owner={old_acc.owner}, balance={old_acc.balance:,} VND, status={old_acc.status}")

    print("\n=== 4. Rehydrate nhanh bang Snapshot (v3) + 1 event (v4) ===")
    cur_acc = AccountAggregate.rehydrate(store, "ACC-001", use_snapshot=True)
    print(f"Snapshot ACC-001: v{store.snapshots['ACC-001']['version']}, Current: v{cur_acc.version}, balance={cur_acc.balance:,} VND")

    print("\n=== 5. Xoa Read Model & Rebuild toan bo tu Event Store ===")
    proj.rebuild_from_scratch(store)
    print("So ban ghi sau rebuild:", len(proj.list_accounts()), "| ACTIVE:", [r["id"] for r in proj.list_accounts("ACTIVE")])


if __name__ == "__main__":
    main()
