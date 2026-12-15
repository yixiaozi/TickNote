# -*- coding: utf-8 -*-
"""
Import 时间块 CSV → TickNote timeline (device=时间块).
- Clean hierarchical tags
- Sensitive rows → isPrivate
- Idempotent ids: tb_<sha1>
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import re
import ssl
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path

CSV_PATH = Path(r"C:\下载\export_20261215_下午20327.csv")
API_BASE = "https://timeline.wangyang.wiki"
TOKEN_PATH = Path(r"E:\SoftWare\TickNote\settings.json")
DEVICE = "时间块"
BATCH = 150

# ---------- taxonomy (keep small & stable) ----------
CATALOG_TREE = {
    "生活": ["睡觉", "吃饭", "洗漱", "通勤", "家务", "购物", "休息", "其他"],
    "工作": ["实际工作", "整理", "其他"],
    "成长": ["读书", "编程", "写作", "其他"],
    "社交": ["人际", "约会", "其他"],
    "运动": ["跑步", "骑行", "锻炼", "其他"],
    "娱乐": ["冲浪", "视频", "资讯", "其他"],
    "事务": ["杂项", "未注明"],
    "低质": ["空耗"],
}

CONTENT_TO_TAG = {
    "睡觉": "生活/睡觉",
    "吃饭": "生活/吃饭",
    "做饭": "生活/吃饭",
    "洗澡🛀洗漱": "生活/洗漱",
    "收拾": "生活/家务",
    "整理屋子": "生活/家务",
    "坐车": "生活/通勤",
    "走路": "生活/通勤",
    "购物": "生活/购物",
    "逛街": "生活/购物",
    "实际工作": "工作/实际工作",
    "准备": "工作/其他",
    "整理思考": "工作/整理",
    "个人项目": "成长/编程",
    "Python": "成长/编程",
    "技术了解": "成长/编程",
    "人工智能": "成长/编程",
    "开发环境": "成长/编程",
    "学习专业": "成长/其他",
    "读书": "成长/读书",
    "写作": "成长/写作",
    "英语": "成长/其他",
    "docear": "成长/其他",
    "人际关系": "社交/人际",
    "微信": "社交/人际",
    "约会": "社交/约会",
    "游玩": "社交/约会",
    "聚会": "社交/约会",
    "做爱": "社交/约会",  # private via sensitivity
    "冲浪": "娱乐/冲浪",
    "视频": "娱乐/视频",
    "Youtube": "娱乐/视频",
    "抖音": "娱乐/视频",
    "今日头条": "娱乐/资讯",
    "inoreader": "娱乐/资讯",
    "娱乐": "娱乐/其他",
    "犯骚": "低质/空耗",
    "发呆思考": "低质/空耗",
    "白日梦": "低质/空耗",
    "跑步": "运动/跑步",
    "骑行": "运动/骑行",
    "锻炼": "运动/锻炼",
    "跳绳": "运动/锻炼",
    "事务": "事务/杂项",
    "NAS": "事务/杂项",
    "时间快": "事务/杂项",
    "郭文贵": "娱乐/资讯",
}

CAT_FALLBACK = {
    "工作": "工作/其他",
    "学习": "成长/其他",
    "编程": "成长/编程",
    "阅读": "成长/读书",
    "运动": "运动/其他",
    "精彩": "社交/约会",
    "浪费": "低质/空耗",
    "事务": "事务/杂项",
    "人物": "社交/人际",
    "思考发呆": "低质/空耗",
    "睡觉": "生活/睡觉",
    "休息": "生活/休息",
    "维持": "生活/其他",
    "电脑": "娱乐/其他",
    "手机": "娱乐/其他",
    "平板": "娱乐/资讯",
    "围棋": "成长/其他",
}

PRIVATE_RE = re.compile(
    "|".join(
        [
            r"做爱",
            r"高潮",
            r"色情",
            r"射了",
            r"犯骚",
            r"H动漫",
            r"淫荡",
            r"裸",
            r"手淫",
            r"佳雪",
            r"邹佳雪",
            r"小语",
            r"平姐",
            r"山红",
            r"女朋友",
            r"男朋友",
            r"密码\s*[:：]?\s*\w+",
            r"密码\d+",
            r"提取码",
            r"银行卡",
            r"身份证号",
            r"抑郁",
            r"自杀",
        ]
    ),
    re.I,
)

# Names used as 事件内容 alone → social + private
PRIVATE_CONTENT = {"邹佳雪", "小语", "做爱", "犯骚", "色情"}


def load_token() -> str:
    data = json.loads(TOKEN_PATH.read_text(encoding="utf-8"))
    token = (data.get("accountToken") or "").strip()
    if not token:
        raise SystemExit("No accountToken in settings.json")
    return token


def parse_start(s: str) -> datetime | None:
    s = str(s or "").strip().strip('"')
    m = re.match(
        r"(\d{4}-\d{2}-\d{2})\s*(凌晨|早上|上午|中午|下午|晚上)?(\d{1,2}):(\d{2})",
        s,
    )
    if not m:
        return None
    date, period, h, mi = m.group(1), m.group(2), int(m.group(3)), int(m.group(4))
    if period in ("下午", "晚上") and h < 12:
        h += 12
    elif period == "中午" and h < 11:
        # 中午12:xx stays 12; 中午1 → rare, treat as 13 if needed
        pass
    elif period == "凌晨" and h == 12:
        h = 0
    try:
        return datetime.strptime(f"{date} {h:02d}:{mi:02d}", "%Y-%m-%d %H:%M")
    except ValueError:
        return None


def map_tag(cat: str, content: str, note: str) -> str:
    content = (content or "").strip()
    cat = (cat or "").strip()
    note = (note or "").strip()
    if content in CONTENT_TO_TAG:
        return CONTENT_TO_TAG[content]
    for key, tag in CONTENT_TO_TAG.items():
        if key and key in content:
            return tag
    # note-based hints when content empty
    blob = f"{content} {note}"
    if re.search(r"睡觉|午睡|上床", blob):
        return "生活/睡觉"
    if re.search(r"吃饭|做饭|午餐|晚餐|早餐", blob):
        return "生活/吃饭"
    if re.search(r"电影|视频|YouTube|B站|抖音", blob, re.I):
        return "娱乐/视频"
    if re.search(r"读书|阅读|书评|毛泽东传|暗时间", blob):
        return "成长/读书"
    if re.search(r"python|编程|代码|开发", blob, re.I):
        return "成长/编程"
    if re.search(r"工作|邮件|会议|报告", blob):
        return "工作/其他"
    if re.search(r"跑步|骑行|锻炼|运动", blob):
        return "运动/其他"
    if cat in CAT_FALLBACK:
        return CAT_FALLBACK[cat]
    return "事务/未注明"


def is_private(cat: str, content: str, note: str) -> bool:
    content = (content or "").strip()
    if content in PRIVATE_CONTENT:
        return True
    if cat in ("精彩", "浪费") and re.search(
        r"佳雪|小语|做爱|色情|犯骚|约会", f"{content} {note}"
    ):
        return True
    return bool(PRIVATE_RE.search(f"{cat} {content} {note}"))


def build_catalog() -> list[dict]:
    nodes = []
    root_ids = {}
    for root, children in CATALOG_TREE.items():
        rid = f"tb_root_{root}"
        root_ids[root] = rid
        nodes.append({"id": rid, "name": root, "parentId": None})
        for child in children:
            nodes.append(
                {
                    "id": f"tb_{root}_{child}",
                    "name": child,
                    "parentId": rid,
                }
            )
    return nodes


def make_session(row: dict, idx: int) -> dict | None:
    start = parse_start(row.get("开始时间") or "")
    if not start:
        return None
    try:
        minutes = max(0, int(str(row.get("持续时间") or "0").strip()))
    except ValueError:
        minutes = 0
    if minutes <= 0:
        return None

    cat = (row.get("事件类别") or "").strip()
    content = (row.get("事件内容") or "").strip()
    note = (row.get("备注") or "").strip()
    tag = map_tag(cat, content, note)
    private = is_private(cat, content, note)

    title = note or content or tag.split("/")[-1]
    title = re.sub(r"\s+", " ", title).strip()[:200] or "未命名"

    details_parts = []
    if content and content != title:
        details_parts.append(content)
    if cat:
        details_parts.append(f"原类别: {cat}")
    details = "\n".join(details_parts)[:5000]

    ended = start + timedelta(minutes=minutes)
    started_at = start.isoformat(timespec="seconds")
    ended_at = ended.isoformat(timespec="seconds")
    raw_key = f"timeblock|{started_at}|{minutes}|{title}|{content}|{cat}"
    sid = "tb_" + hashlib.sha1(raw_key.encode("utf-8")).hexdigest()[:20]

    return {
        "id": sid,
        "note": title,
        "details": details,
        "tags": [tag],
        "rounds": max(1, (minutes + 14) // 15),
        "minutes": minutes,
        "device": DEVICE,
        "startedAt": started_at,
        "endedAt": ended_at,
        "updatedAt": ended_at,
        "deleted": False,
        "isPrivate": private,
        "_idx": idx,
        "_tag": tag,
    }


def api(method: str, path: str, token: str, body=None):
    url = API_BASE.rstrip("/") + path
    data = None
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/json",
    }
    if body is not None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=120) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err = e.read().decode("utf-8", "replace")
        raise RuntimeError(f"{method} {path} -> {e.code}: {err}") from e


def main():
    token = load_token()
    raw = CSV_PATH.read_bytes()
    text = raw.decode("gb18030")
    rows = list(csv.DictReader(io.StringIO(text)))
    print(f"CSV rows: {len(rows)}")

    sessions = []
    skipped = 0
    for i, row in enumerate(rows):
        s = make_session(row, i)
        if not s:
            skipped += 1
            continue
        sessions.append(s)

    tag_counts = {}
    private_n = 0
    for s in sessions:
        tag_counts[s["_tag"]] = tag_counts.get(s["_tag"], 0) + 1
        if s["isPrivate"]:
            private_n += 1

    print(f"Sessions: {len(sessions)} (skipped {skipped})")
    print(f"Private: {private_n}")
    print("Tag distribution:")
    for k, v in sorted(tag_counts.items(), key=lambda x: -x[1]):
        print(f"  {k}: {v}")

    # 1) Write clean catalog first
    catalog = build_catalog()
    print(f"PUT catalog ({len(catalog)} nodes)...")
    cat_res = api("PUT", "/api/tags/catalog", token, {"catalog": catalog})
    print(
        "catalog ok, paths=",
        len(cat_res.get("paths") or []),
        "rewrites=",
        len(cat_res.get("rewrites") or {}),
    )

    # 2) Push sessions in batches
    accepted = 0
    for i in range(0, len(sessions), BATCH):
        batch = sessions[i : i + BATCH]
        payload = []
        for s in batch:
            payload.append({k: v for k, v in s.items() if not k.startswith("_")})
        res = api("POST", "/api/sync/push", token, {"sessions": payload})
        got = res.get("accepted", 0)
        accepted += got
        print(
            f"batch {i // BATCH + 1}: accepted {got}/{len(batch)} (total {accepted})"
        )
        time.sleep(0.15)

    # 3) Verify
    me = api("GET", "/api/me", token)
    print("user:", me.get("username") or me)

    pull = api("GET", "/api/sync/pull", token)
    all_sessions = pull.get("sessions") or []
    tb = [s for s in all_sessions if (s.get("device") or "") == DEVICE]
    tb_private = [s for s in tb if s.get("isPrivate")]
    print(f"Verify device={DEVICE}: {len(tb)} sessions, private={len(tb_private)}")
    tags_used = {}
    for s in tb:
        for t in s.get("tags") or []:
            tags_used[t] = tags_used.get(t, 0) + 1
    print("Server tag sample:")
    for k, v in sorted(tags_used.items(), key=lambda x: -x[1])[:20]:
        print(f"  {k}: {v}")

    # Re-ensure catalog after push (push also merges paths)
    cat2 = api("GET", "/api/tags/catalog", token)
    print("Final catalog paths:", cat2.get("paths"))

    summary = {
        "imported": accepted,
        "built": len(sessions),
        "private": private_n,
        "device": DEVICE,
        "tags": tag_counts,
        "server_tb_count": len(tb),
        "server_tb_private": len(tb_private),
        "catalog_paths": cat2.get("paths"),
    }
    out = Path(__file__).resolve().parent.parent / "_tmp_timeblock_import_summary.json"
    out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Wrote", out)
    print("DONE")


if __name__ == "__main__":
    main()
