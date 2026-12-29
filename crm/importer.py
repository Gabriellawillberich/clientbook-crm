"""Read-only conversion of the six named source lists into a deterministic JSON snapshot.

Run with /usr/bin/python3 crm/importer.py /path/to/new-snapshot.json.
The snapshot contains sensitive business data. It is written with owner-only permissions.
"""
import argparse
import json
import os
import re
import tempfile
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

from lxml import html
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1] / "imports"
SOURCES = {
    "智能工厂": "factories.xlsx",
    "AI4M": "manufacturing.xlsx",
    "Prospect": "prospects.xlsx",
    "活动订单": "orders.xlsx",
    "HR联系人": "contacts.xlsx",
    "历史通讯录": "accounts.xls",
}
# Human-friendly translations of the industry labels used by Prospect.
INDUSTRY = dict(line.split(":", 1) for line in """Aerospace & Defense:航空航天与国防
Airlines/Aviation:航空运输
Apparel & Fashion:服装与时尚
Architecture & Planning:建筑规划
Automotive:汽车与零部件
Banking:银行
Biotechnology:生物技术
Building Materials:建筑材料
Business Services:企业服务
Chemicals:化工与新材料
Clinical Research:临床研究
Computer Hardware:计算机硬件
Construction & Engineering:建筑工程
Consumer Electronics:消费电子
Consumer Goods:消费品
Consumer Services:消费服务
Cosmetics & Personal Care:美妆与个人护理
Education:教育
Electrical & Electronic Manufacturing:电气与电子制造
Entertainment:娱乐
Environmental Services:环境服务
Facilities Services:设施服务
Farming:农业
Financial Services:金融服务
Food & Beverage:食品饮料
Furniture:家具
Glass:玻璃
Government Administration:公共管理
Hospital & Health Care:医疗健康
Hospitality:酒店与餐饮
Human Resources:人力资源
IT Services & Consulting:软件与信息技术
Industrial Automation:工业自动化
Industrial Machinery:机械设备与工业制造
Information Services:信息服务
Insurance:保险
International Trade & Development:国际贸易
Internet Platform:互联网平台
Investment Management:投资管理
Law Practice:法律服务
Leisure:休闲
Logistics & Shipping:物流与供应链
Luxury Goods & Jewelry:奢侈品与珠宝
Management Consulting:管理咨询
Manufacturing:制造业
Marketing & Advertising:广告与传媒
Media Production:媒体制作
Medical Devices:医疗器械
Mining & Metals:采矿与金属
Oil & Energy:石油与能源
Online Media:网络媒体
Outsourcing/Offshoring:外包服务
Packaging & Containers:包装与容器
Paper & Forest Products:造纸与林业
Pharma:医药与生命科学
Pharmaceuticals:医药与生命科学
Plastics:塑料
Professional Services:专业服务与咨询
Public Relations & Communications:公共关系与传播
Public Safety:公共安全
Railroad Manufacture:轨道交通制造
Real Estate:房地产
Recreational Facilities And Services:休闲设施与服务
Renewable Energy:新能源
Research Services:研究服务
Restaurants:餐饮
Retail:零售
Semiconductors:半导体
Software Development:软件开发
Sporting Goods:体育用品
Telecommunications:通信
Utilities:公用事业
Venture Capital & Private Equity:风险投资与私募股权
Video Games:游戏
Wholesale:批发""".splitlines())
PLACEHOLDERS = {"", "-", "--", "_", "—", "–", "/", ".", "n/a", "n.a.", "undefined",
                "unknown", "none", "null", "不详", "无", "未知", "暂无", "未填写", "待核实"}
TEST_ACCOUNT = re.compile(r"(?i).*(?:测试|演示|(?:^|[ _-])(?:test|demo)(?:[ _-]|$)).*")
LEGAL = re.compile(r"(有限公司|股份公司|有限责任公司|合伙企业（[^）]+）|分公司|研究院|研究所|集团公司|总公司|事业单位)$")
MAIL = re.compile(r"^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$")
GROUP_MAIL = re.compile(r"(?i)^(?:admin|contact|service|sales|info|media|marketing|support|press|pr|news|hr|jobs|office|recruit\w*|hello|team|customerservice)@")
FAKE_MAIL = re.compile(r"(?i)^(?:unknown|none|n/?a|noemail|no_email|null|notavailable|sample|test\d*|abc|123|xxx+|[-_.]+)@")
STATUS = ["正常", "待核实", "归属待核", "已回复", "疑似退信", "无效", "已离职", "停联", "已退订"]


def text(v):
    if v is None:
        return ""
    if isinstance(v, (datetime, date)):
        return v.strftime("%Y-%m-%d")
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    s = " ".join(str(v).replace("\u200b", "").replace("\ufeff", "").split())
    return "" if s.casefold() in PLACEHOLDERS else s


def fold(v):
    return unicodedata.normalize("NFKC", v).casefold().strip()


def key(v):
    # Exact names only. Normalize spacing around Latin suffixes and punctuation,
    # but keep geographic, brand, branch and subsidiary terms intact.
    s = fold(v)
    s = re.sub(r"\s*([,()])\s*", r"\1", s)
    s = re.sub(r"(?:,|\s)+co\.?,?\s*ltd\.?$", ",co.ltd", s)
    return s


def unique(seq):
    return list(dict.fromkeys(x for x in seq if x))


def join(*parts):
    return " · ".join(unique(parts))


def worst(*codes):
    return max(codes, key=STATUS.index)


def person(first, last):
    if not first or not last:
        return first or last
    if re.fullmatch(r"[\u3400-\u9fff·]+", first + last):
        return last + first
    return first + " " + last


def contact(name, title, email, source, *, phone="", mobile="", status="正常", notes=""):
    email = fold(email)
    if not email or not MAIL.fullmatch(email) or FAKE_MAIL.match(email) or GROUP_MAIL.match(email):
        status = worst(status, "待核实")
    if source == "历史通讯录" and FAKE_MAIL.match(email):
        # Keep the record but never put placeholder values into the address field.
        email = ""
        notes = join(notes, "原邮箱疑似占位值")
    if re.fullmatch(r"1[3-9]\d{9}", phone) and not mobile:
        mobile, phone = phone, ""
    if phone and phone == mobile:
        phone = ""
    return dict(name=name, title=title, email=email, phone=phone, mobile=mobile,
                status=status, source=source, notes=notes)


def legacy_contacts_number(td, stats):
    """Use only the literal phone groups, never the arithmetic result or eval."""
    raw = text(td.text_content()).removeprefix("'")
    literal = td.get("x:fmla", "")
    if literal:
        if not re.fullmatch(r"=[1-9]\d{0,2}(?:-+\d+)+", literal):
            stats["电话待核"] += 1
            return ""
        parts = re.split("-+", literal[1:])
        if len("".join(parts[1:])) < 6 or len("".join(parts)) > 16:
            stats["电话待核"] += 1
            return ""
        raw = "+" + "-".join(parts)
        stats["从原始数字分段保留电话"] += 1
    elif re.search(r"(?i)e[+-]\d+$", raw):
        raw = text(td.get("x:num"))
        if not raw.isdigit():
            stats["电话待核"] += 1
            return ""
        stats["从原数值保留电话"] += 1
    if not raw:
        return ""
    digits = re.sub(r"\D", "", raw)
    if raw.startswith(("-", "=")) or len(digits) < 6 or re.fullmatch(r"(?:86)?(\d)\1{5,}", digits):
        stats["电话待核"] += 1
        return ""
    if re.fullmatch(r"\+86-1[3-9]\d{9}", raw):
        return raw[4:]
    return raw


def sheet_rows(path, names):
    book = load_workbook(path, read_only=True, data_only=True, keep_links=False)
    try:
        for name in names:
            sh = book[name]
            sh.reset_dimensions()
            for idx, values in enumerate(sh.values, 1):
                if not any(x is not None and str(x).strip() for x in values):
                    continue
                cells = [text(v) for v in values]
                yield name, idx, cells + [""] * max(0, 24 - len(cells)), values
    finally:
        book.close()


def record(source, name, *, legal="", aliases=(), industry="", city="", tags=(),
           notes="", contacts=(), logs=(), tasks=(), review=(), hold="", stage="", im=""):
    return dict(name=name, legal=legal, aliases=unique(x for x in aliases if x != name),
                sources=[source], industry=industry, city=city, tags=unique(tags), stage=stage,
                notes=notes, contacts=list(contacts), logs=list(logs), tasks=list(tasks),
                review=unique(review), hold=hold, im=im)


def projects(path):
    for sh, row, r, _ in sheet_rows(path, ["领航级智能工厂", "卓越级智能工厂"]):
        if row < 3 or not r[0].isnumeric():
            continue
        name = r[1]
        label = "领航级培育" if sh.startswith("领航") else "卓越级公示"
        summary = f"2026 年智能工厂 · {label} · {r[2]} · 项目所在地 {r[3]}"
        yield record("智能工厂", name, legal=name if LEGAL.search(name) else "",
                     industry="制造业", city=r[3], tags=["智能工厂", label, "2026 年智能工厂"],
                     notes=summary)


def ai4m(path):
    for _, i, r, _ in sheet_rows(path, ["AI4M核心企业总表"]):
        if i < 3 or not r[0].isnumeric():
            continue
        confirmed = r[6] == "已核实"
        notes = [r[2], r[3], "融资或状态（名单记录） " + r[4]]
        if not confirmed:
            notes.append("工商名称候选（未经核实） " + r[5])
        yield record("AI4M", r[1], legal=r[5] if confirmed else "", industry="AI4M",
                     tags=["AI4M", r[2]], notes=join(*notes),
                     review=[] if confirmed else ["工商名称待核实"])


def classify_prospect(sh, r):
    note = join(r[10], r[13], r[15])
    if re.search(r"退订|取消订阅|unsubscribe|do not contact", note, re.I):
        return "已退订"
    if re.search(r"不再联系|请勿联系|不要再发|请勿再发|停止联系", note):
        return "停联"
    if "离职" in note:
        return "已离职"
    if sh == "疑似bounceback" or re.search("退信|拒收|拦截|停用|不存在|循环", note):
        return "疑似退信"
    if sh == "已回复跟进":
        return "已回复"
    if r[0] in ("↩", "⛔") or re.search("先不发|自动回复|非HR|非 HR|不考虑|不需要", note):
        return "待核实"
    return "正常"


def prospects(path):
    names = ["已回复跟进", "Nov26 followup", "Dec26 followup", "疑似bounceback", "Prospect full list"]
    for sh, i, r, _ in sheet_rows(path, names):
        if i == 1 or not r[1]:
            continue
        company = r[8] or r[7]
        cname = r[4] + r[5]
        ename = person(r[2], r[3])
        who = cname or ename
        stat = classify_prospect(sh, r)
        notes = [sh, r[10], ename if cname and ename != cname else ""]
        if r[0] in ("↩", "⛔"):
            notes.append("自动回复" if r[0] == "↩" else "非 HR 标记")
        tags, tasks, logs = [], [], []
        stage = ""
        if sh == "已回复跟进":
            stage = "已回复"
            tags.append("已回复跟进")
            desc = join("已回复跟进", who or r[1], r[13],
                        "引荐人 " + r[14] if r[14] else "",
                        "后续 " + r[15] if r[15] else "",
                        "活动邀请 " + r[17] if r[17] else "")
            notes.append(desc)
            if r[12] and not re.fullmatch(r"\d{4}-\d{2}-\d{2}",r[12]):
                desc = join(desc,r[12])
            logs.append(dict(date=r[12][:10] if re.match(r"\d{4}-\d{2}-\d{2}",r[12]) else "", text=desc))
            if r[15] or r[16]:
                tasks.append(dict(date=r[16], title=join(who or r[1], r[15] or "回访"), done=False))
        elif sh.endswith("followup"):
            stage = "已联系"
            tags.append("11 月跟进" if sh.startswith("Nov") else "12 月跟进")
        elif sh == "疑似bounceback":
            tags.append("存在疑似退信")
        c = contact(who, r[6], r[1], "Prospect", status=stat, notes=join(*notes))
        yield record("Prospect", company, legal=r[8] if LEGAL.search(r[8]) else "",
                     aliases=[r[7], r[8]], industry=INDUSTRY.get(r[9], r[9]),
                     tags=tags, contacts=[c], logs=logs, tasks=tasks, stage=stage,
                     hold="原表缺少公司名称" if not company else "")


def orders(path):
    for sh, i, r, _ in sheet_rows(path, ["Total order"]):
        if i == 1 or not r[1]:
            continue
        c = contact(person(r[8], r[7]), "", r[10], "活动订单", phone=r[9])
        # Billing names do not establish legal identity.
        desc = join("活动订单 " + r[1], r[14], "席位所属 " + r[4] if r[4] else "",
                    "发票抬头 " + r[17] if r[17] else "",
                    "确认日期 " + r[23] if r[23] else "")
        yield record("活动订单", r[3], legal=r[3] if LEGAL.search(r[3]) else "",
                     tags=["活动订单", "订单" + r[14]], contacts=[c],
                     logs=[dict(date=r[22], text=desc)])


def hr(path):
    for sh, i, r, raw in sheet_rows(path, ["联系人总表"]):
        if i == 1:
            continue
        details = []
        if r[6] and r[6] != "待判断":
            details.append(r[6])
        info = str(raw[10] or "") if len(raw) > 10 else ""
        status = "正常"
        if "离职" in info:
            status = "已离职"
        elif "hardbounces.com" in info or "hardbounces.com" in r[9]:
            status = "疑似退信"
        elif "退订" in info:
            status = "已退订"
        elif "非 HR" in r[6]:
            status = "待核实"
        for line in info.splitlines():
            if not re.match(r"(原分配|历史接收|历史分配|邀请人|表单填写地区|原联系方式|报名|2026年分配|原销售分配|通讯国家或地区|原姓名|联系人所在地址|签到记录)",line):
                details.append(text(line))
        c = contact(r[4], r[5], r[9], "HR联系人", phone=r[8], mobile=r[7],
                    status=status, notes=join(*details))
        yield record("HR联系人", r[1] or r[3] or r[2], legal=r[1], aliases=[r[2], r[3]],
                     industry=r[0], contacts=[c], im="钉钉" if "企业内是否正在使用钉钉IM：是" in info else "")


def legacy_contacts(path, stats):
    data = path.with_suffix(".files") / "sheet001.htm"
    if not path.exists() or not data.exists():
        raise ValueError("历史通讯录 需同时保留 .xls 入口文件和同名 .files/sheet001.htm。")
    doc = html.parse(str(data), parser=html.HTMLParser(encoding="utf-8", no_network=True))
    rows = [tr.xpath("./td|./th") for tr in doc.xpath("//tr")]
    cities = {}
    for row in rows:
        if len(row) == 15:
            m = re.fullmatch(r"([\u3400-\u9fff]+市)/([a-zA-Z ]+)", text(row[5].text_content()))
            if m:
                cities.setdefault(fold(m[2]), set()).add(m[1])
    cities = {k: next(iter(v)) for k,v in cities.items() if len(v) == 1}
    cities["hong kong"] = "香港"
    for row in rows:
        if len(row) != 15:
            continue
        r = [text(td.text_content()) for td in row]
        if r[14] == "Account Name" or not any(r[1:]):
            continue
        if not r[14] and not (r[2] or r[12]):
            continue
        hold = ""
        if TEST_ACCOUNT.fullmatch(r[14]):
            hold = "历史通讯录 疑似测试或演示账户"
        elif not r[14] or r[14].isdigit():
            hold = "历史通讯录 企业名称待核实"
        v = stats["电话待核"]
        phone, mobile = (legacy_contacts_number(row[k], stats) for k in (9, 10))
        rawcity = r[5].split("/")[0]
        city = cities.get(fold(rawcity), rawcity)
        if not re.fullmatch(r"[\u3400-\u9fffA-Za-z '\-]{2,28}", city):
            city = ""
        c = contact(person(r[1], r[2]), r[3], r[12], "历史通讯录", phone=phone, mobile=mobile,
                    notes=join("通讯城市 " + city if city else "",
                               "电话原值待核" if stats["电话待核"] != v else ""))
        yield record("历史通讯录", r[14], legal=r[14] if LEGAL.search(r[14]) else "",
                     city=city, contacts=[c], hold=hold)


def assigned_keys(rows):
    """Prefer unambiguous full legal names; never coalesce by email/domain alone."""
    legal = defaultdict(set)
    alias = defaultdict(set)
    for r in rows:
        if r['hold']:
            continue
        k = key(r["name"])
        for label in [r["name"], r["legal"], *r["aliases"]]:
            if not label:
                continue
            lk = key(label)
            if r["legal"]:
                legal[lk].add(key(r["legal"]))
            if r["sources"][0] == "Prospect" and not r["legal"] and len(r["aliases"]) > 0:
                alias[lk].add(k)
    for r in rows:
        k = key(r["name"])
        if r["hold"] or not k:
            yield None
            continue
        if r["legal"]:
            yield ("legal", key(r["legal"]))
            continue
        candidates = {uid for label in [r["name"], *r["aliases"]] for uid in legal[key(label)]}
        if len(candidates) == 1:
            yield ("legal", next(iter(candidates)))
        else:
            # Distinct legal entities sharing a short label cannot anchor one another.
            if len(candidates) > 1:
                r["review"].append("名称对应多个法人，需核对归属")
            if len(alias[k]) == 1 and not candidates:
                k = next(iter(alias[k]))
            yield ("name", k)


def merge_contacts(contacts, stats):
    by_email = {}
    merged = []
    for c in contacts:
        email = c["email"]
        if not email:
            if c not in merged:
                merged.append(c)
            else:
                stats["合并重复联系人行"] += 1
            continue
        old = by_email.get(email)
        if old is None:
            by_email[email] = c
            merged.append(c)
            continue
        # Two different people can share a mailbox, especially public inboxes.
        if old["name"] and c["name"] and fold(old["name"]) != fold(c["name"]):
            old["status"] = worst(old["status"], "归属待核")
            c["status"] = worst(c["status"], "归属待核")
            if c not in merged:
                merged.append(c)
                stats["同公司同邮箱异名行"] += 1
            else:
                stats["合并重复联系人行"] += 1
            continue
        stats["合并重复联系人行"] += 1
        for col in ("name", "title", "phone", "mobile"):
            if not old[col]:
                old[col] = c[col]
            elif c[col] and fold(c[col]) != fold(old[col]):
                old[col] = " / ".join(unique([*old[col].split(" / "), c[col]]))
        old["status"] = worst(old["status"], c["status"])
        old["source"] = "、".join(unique([*old["source"].split("、"),c["source"]]))
        old["notes"] = join(old["notes"], c["notes"])
    return merged


def merge_rows(rows, stats, uid):
    one = rows[0]
    sources = unique(s for r in rows for s in r["sources"])
    names = unique(r["name"] for r in rows)
    name = names[0] if names else ""
    legal = next((r['legal'] for r in rows if r['legal']), "")
    aliases = unique(n for r in rows for n in [r['name'], *r['aliases']] if n != name and n != legal)
    tags = unique(t for r in rows for t in r["tags"])
    notes = unique(r["notes"] for r in rows)
    review = unique(x for r in rows for x in r["review"] + [r["hold"]])
    cities = unique(r['city'] for r in rows)
    city = cities[0] if len(cities) == 1 or "智能工厂" in sources else ""
    if "历史通讯录" in sources and (cities and '智能工厂' not in sources):
        notes.append("通讯城市（办公地点待确认） " + "、".join(cities))
    industries = unique(r["industry"] for r in rows)
    if len(industries) > 1:
        tags.extend(industries[1:])
    contacts = merge_contacts([c for r in rows for c in r['contacts']], stats)
    stage = next((r["stage"] for r in rows if r["stage"]), "")
    im = next((r["im"] for r in rows if r["im"]), "")
    if not uid:
        for c in contacts:
            c["status"] = worst(c["status"], "归属待核")
    obj = dict(name=name, legal=legal, aliases=aliases, industry=next(iter(industries), ""),
               city=city, address="", headcount="", im=im, hr="", rival="",
               stage=stage, priority="", tags=unique(tags), sources=sources,
               notes="\n".join(notes), contacts=contacts,
               tasks=[t for r in rows for t in r["tasks"]],
               logs=[t for r in rows for t in r["logs"]], news=[], review=review)
    if uid:
        obj["id"] = uid
    return obj


def suppress_conflicts(accounts, unmatched, stats):
    address_map = defaultdict(list)
    for i, a in enumerate(accounts + unmatched):
        for c in a["contacts"]:
            if c["email"]:
                address_map[c["email"]].append((i,a,c))
    for email, matches in address_map.items():
        cross = len({i for i,a,c in matches}) > 1
        codes = [c["status"] for i,a,c in matches]
        extra = ["归属待核"] if cross else []
        status = worst(*codes, *extra)
        if cross:
            stats["跨主体邮箱"] += 1
        for i,a,c in matches:
            if c["status"] != status:
                stats["跨记录沿用限制"] += 1
                c["status"] = status
            if cross and "邮箱关联多个主体" not in a["review"]:
                a["review"].append("邮箱关联多个主体")
            if cross:
                c["notes"] = join(c["notes"], "同一邮箱关联多个主体，请核对")
            if status in ("已回复", "疑似退信", "无效", "已离职", "已退订", "停联"):
                stats["受限地址出现次数"] += 1
    stats["邮箱去重数"] = len(address_map)


def build(root):
    stats = Counter()
    rows, report, provenance = [], {}, {}
    for source, parser in zip(SOURCES, (projects, ai4m, prospects, orders, hr, legacy_contacts)):
        fp = root / SOURCES[source]
        group = list(parser(fp, stats)) if source == "历史通讯录" else list(parser(fp))
        if not group:
            raise ValueError(f"{source} 未提取到任何数据，请核对表头与文件版本。")
        rows.extend(group)
        reasons = Counter(r["hold"] for r in group if r["hold"])
        provenance[source] = dict(raw=len(group), kept=len(group)-sum(reasons.values()),
                                  unmatched=sum(reasons.values()), reasons=dict(reasons))
    groups, orphan_groups = {}, {}
    for i, (r, k) in enumerate(zip(rows, assigned_keys(rows))):
        if k is None:
            # Do not combine unrelated contacts into a synthetic "unknown firm".
            orphan_groups.setdefault((r["hold"],r["name"] or i), []).append(r)
        else:
            groups.setdefault(k, []).append(r)
    accounts = [merge_rows(group, stats, f"{i:06d}") for i,group in enumerate(groups.values(),1)]
    unmatched = [merge_rows(group, stats, "") for group in orphan_groups.values()]
    suppress_conflicts(accounts, unmatched, stats)
    for source in SOURCES:
        provenance[source]["accounts"] = sum(source in a["sources"] for a in accounts)
    statuses = Counter(c["status"] for a in accounts for c in a["contacts"])
    reviews = Counter(reason for a in accounts for reason in a["review"])
    report.update(sources=provenance, raw=len(rows), kept=sum(v["kept"] for v in provenance.values()),
                  unmatched_rows=sum(v["unmatched"] for v in provenance.values()), unmatched=len(unmatched),
                  accounts=len(accounts), contacts=sum(statuses.values()),
                  unmatched_contacts=sum(len(a["contacts"]) for a in unmatched),
                  tasks=sum(len(a["tasks"]) for a in accounts),
                  dated_tasks=sum(bool(t["date"]) for a in accounts for t in a["tasks"]),
                  logs=sum(len(a["logs"]) for a in accounts), cross_source_accounts=sum(len(a["sources"])>1 for a in accounts),
                  dedup=stats, statuses=statuses, review_counts=reviews,
                  review_accounts=sum(bool(a["review"]) for a in accounts))
    return dict(accounts=accounts, unmatched=unmatched, report=report)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("output", type=Path)
    ap.add_argument("--root", type=Path, default=ROOT)
    args = ap.parse_args()
    if args.output.suffix.lower() != ".json":
        ap.error("输出必须为 .json 文件")
    snapshot = build(args.root)
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=args.output.parent, delete=False) as tmp:
        json.dump(snapshot, tmp, ensure_ascii=False, separators=(",",":"))
    os.replace(tmp.name, args.output)
    print(json.dumps(snapshot["report"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
