"""Local text and spreadsheet intake. Return suggestions only; do not write the vault."""
import csv
import datetime as dt
import io
import re
import unicodedata
import zipfile
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path

_MAX_ROWS = 20000
_MAX_CHARS = 8_000_000
_CONTACT_KEYS = ("name", "title", "email", "mobile", "phone", "notes", "status", "source")
_FIELDS = {
    "id": "企业ID 公司ID 抬头ID CRMID 客户ID id",
    "name": "抬头 公司抬头 企业抬头 公司名 公司名称 企业名称 企业名 客户名称 企业 公司 客户 机构 机构名称 公司简称 企业简称 简称 公司名称中文 跟进企业 原表企业名称 下单企业 账户名 name company accountname account companyname",
    "legal": "主体 企业主体 工商名称 公司全称 企业全称 工商全称 企业工商全称 企业工商名称 完整工商名称 主体名称 注册名称 法人全称 公司工商全称 legal legalname",
    "brand": "品牌 品牌名 品牌名称 brand",
    "aliases": "别名 曾用名 历史名称 英文名 企业英文名称 英文名称 英文全称 公司英文名 alias aliases companyen",
    "industry": "行业 所属行业 细分行业 所属产业 赛道 主营 主营业务 industry industry所属行业",
    "city": "所在城市 城市 所在地 地区 区域 省市 所在区域 项目所在地 city mailingcity",
    "address": "地点 地址 办公地址 详细地址 办公地点 办公点 公司地址 办公地 企业地址 address mailingstreet",
    "headcount": "人数 人数范围 人数规模 累计人数 企业人数 员工人数 员工数量 公司人数 人员规模 员工规模 公司规模 企业规模 规模 在职人数 headcount employees",
    "im": "IM IM系统 沟通工具 协同软件 协同办公 即时通讯 即时通讯系统 办公软件 协同工具",
    "hr": "人事 人事系统 HR系统 HRIS HCM 人力资源系统 现用人事系统 现用系统 人事软件 EHR 人力资源管理系统",
    "ats": "招聘系统 招聘软件 ATS",
    "website":"官网 网址 网站 域名 website",
    "hq":"总部地址",
    "factory":"工厂地址 厂址",
    "registered":"注册地址",
    "renew":"合同到期 续约日期",
    "rivalStatus":"竞品状态",
    "scope":"人数口径",
    "asof":"人数日期",
    "oa":"OA OA系统",
    "pay":"薪酬系统",
    "rival": "竞品 竞品公司 竞对 竞争对手 竞争厂商 竞争情况 竞品信息 竞品厂商 rival competitor",
    "tags": "标签 业务标签 分类 共性 共性标签 tag tags",
    "panel_hint": "面板 加入面板 所属面板 面板名称 归入面板 分组 panel",
    "stage": "跟进阶段 客户阶段 阶段 stage",
    "priority": "优先级 客户等级 客户优先级 priority",
    "notes": "备注 说明 补充说明 其他备注 业务信息 描述 备注信息 notes备注 其他信息 notes note 详情",
    "activity": "跟进记录 沟通记录 沟通情况 沟通内容 跟进情况 跟进 回复态度 log",
    "last": "上次跟进 跟进时间 跟进日期 上次联系 上次沟通 回复日期 最后跟进时间",
    "todo": "待办 下次动作 下一步动作 下一步 待办事项 待办内容 下次跟进内容 下次跟进事项 task",
    "due": "下次跟进 下次跟进日期 下次跟进时间 预约时间 待办日期 跟进提醒 下次联系 下次联系时间",
    "person": "姓名 联系人 联系人姓名 对接人 对接人姓名 关键联系人 主联系人 负责人 contact contactname",
    "title": "职位 职级 岗位 角色 职务 联系人职位职级 职位title 职位名称 职称 联系人职位 联系人职务 title position",
    "email": "邮箱 工作邮箱 电子邮件 电子邮箱 联系邮箱 联系人邮箱 邮件 email mail emailaddress",
    "phone": "电话 联系方式 联系电话 办公电话 座机 固话 座机分机 联系人电话 phone tel",
    "mobile": "手机 手机号 手机号码 联系手机 移动电话 联系人手机号 mobile mobilephone",
    "status": "邮箱状态 联系状态 邮件状态 联系人状态",
    "wechat": "微信 微信号 微信ID wechat",
    "first": "firstfirstname firstname 中文名 名",
    "last_name": "lastname 中文姓 姓",
}
_HEADERS = {n.casefold(): k for k, names in _FIELDS.items() for n in names.split()}
_LABELS = re.compile(r"(?:^|(?<=[\s,，。;；|、]))(" +
                     "|".join(re.escape(k) for k in sorted(_HEADERS, key=len, reverse=True))
                     + r")\s*[:：=]\s*", re.I)
_ID = re.compile(r"(?<![A-Z0-9])GA-\d{6,12}(?!\d)", re.I)
_SUFFIX = r"(?:集团股份有限公司|集团有限责任公司|股份有限公司|有限责任公司|股份公司|有限公司|有限合伙企业|普通合伙企业|分公司|研究院|研究所)"
_LEGAL = re.compile(_SUFFIX + r"(?:[\u4e00-\u9fff]{1,8}分公司)?$", re.I)
_EMAIL = re.compile(r"[\w.%+\-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,24}(?![A-Za-z])", re.ASCII)
_MOBILE = re.compile(r"(?<!\d)(?:(?:\+|00)?86[- ]?)?1[3-9]\d[- ]?\d{4}[- ]?\d{4}(?!\d)")
_PHONE = re.compile(r"(?<!\d)(?:(?:\+|00)?86[- ]?)?(?:\(?0\d{2,3}\)?[ -]?\d{7,8}|400[- ]?\d{3}[- ]?\d{4})(?:[-转# ]\d{1,6})?(?!\d)")
_CITIES = (
    "北京 上海 天津 重庆 深圳 广州 杭州 宁波 温州 嘉兴 杭州市 湖州 绍兴 金华 义乌 衢州 舟山 台州 丽水 "
    "南京 苏州 无锡 常州 徐州 镇江 扬州 昆山 太仓 南通 泰州 盐城 淮安 宿迁 连云港 张家港 常熟 "
    "合肥 芜湖 蚌埠 马鞍山 滁州 济南 青岛 烟台 威海 潍坊 淄博 佛山 东莞 珠海 中山 惠州 汕头 "
    "成都 绵阳 德阳 西安 咸阳 兰州 银川 西宁 乌鲁木齐 拉萨 西双版纳 武汉 宜昌 襄阳 长沙 株洲 "
    "南昌 赣州 郑州 洛阳 福州 厦门 泉州 莆田 南宁 桂林 昆明 贵阳 沈阳 大连 哈尔滨 长春 太原 "
    "石家庄 保定 唐山 廊坊 呼和浩特 海口 三亚 香港 澳门 台北"
).split()
_SH_DISTRICTS = "闵行 浦东新区 浦东 徐汇 长宁 虹口 黄浦 静安 普陀 杨浦 宝山 嘉定 金山 松江 青浦 奉贤 崇明".split()
_CITY = re.compile("|".join(sorted(set(_CITIES)-{"杭州市"}, key=len, reverse=True)))
_TITLE = re.compile(r"人力资源(?:总监|主管|经理|副总裁|负责人|部长)|招聘(?:总监|经理|主管|负责人)|人事(?:负责人|总监|经理|主管)|(?:HRBP|HRD|CHRO|CEO|CTO|CFO|HR)(?![A-Za-z]|系统)|董事长|总经理|总监", re.I)
_SURNAME = "赵钱孙李周吴郑王冯陈蒋沈韩杨朱秦孔曹严华金魏何章施张吕许尤丁姜谢邹苏潘范彭韦马方任袁柳鲍史唐费薛雷贺汤滕殷罗毕郝安常于傅齐康伍余顾黄萧白孟戴宋茅米熊舒屈项董梁杜江郭林钟徐高夏蔡田樊胡霍万卢向缪梅盛骆童颜岳汪邓刘包池姚邵龚龙段黎侯贾曾陶温蓝肖尹邱邢程廖祝叶谭赖石武廖欧付鲁陆姚邱易卓赖莫严郁成峰黄毛汤魏曲葛卞汪韦邢闫焦"
_PERSON = re.compile(r"(?:欧阳|司马|诸葛|[" + _SURNAME + r"])(?:女士|先生|总监|老师|经理|小姐|主管|总(?!部))")
_DATE = re.compile(r"(?<!\d)(?:(20\d{2})[-./年])?(\d{1,2})[-./月](\d{1,2})(?!\d)[日号]?|今天|昨天|明天|后天|(?:下下|本|这|下)?(?:周|星期)[一二三四五六日天]")
_FOLLOW = re.compile(r"跟进|发(?:送|资料|方案|案例|邮件|报价)|回访|拜访|开会|联系|致电|打电话|沟通|邀约|约见|提供|演示|再聊|再约|确认|走访|对接")
_EMPTY = {"", "-", "--", "—", "/", "null", "none", "n/a", "#n/a", "nan", "无数据", "未提供"}
_STRIP = " \t\r\n,，。:：;；、|　"


def _s(x):
    if x is None:
        return ""
    if isinstance(x, (dt.date, dt.datetime)):
        return x.strftime("%Y-%m-%d")
    if isinstance(x, float) and x.is_integer():
        return str(int(x))
    t = str(x).strip().replace("\x00", "")
    return "" if t.casefold() in _EMPTY else t


def _key(s):
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", _s(s)).casefold())


def _values(v):
    return [v] if isinstance(v, str) else (v or [])


def _unique(vals):
    return list(dict.fromkeys(v.strip(_STRIP) for v in vals if v and v.strip(_STRIP)))


def _list(s):
    return _unique(re.split(r"[/|;；、,，\n]+", s or ""))


def _tidy_name(s):
    s = re.sub(r"^\s*(?:[-*•·]\s*|\d{1,5}[、.．)）]\s*|[（(]\d{1,5}[）)]\s*)", "", _s(s))
    s = re.sub(r"^(?:公司抬头|新增抬头|客户名称|企业名称|公司名称|今日拜访|刚刚拜访|今天拜访|今天联系|刚接触|刚拜访|刚接洽|刚认识|拜访|联系|新客户|跟进)(?:了)?[:：\s]*", "", s)
    return s.strip(_STRIP + "【】「」《》\"“”")


def _find_date(t):
    m = _DATE.search(t)
    if not m:
        return ""
    try:
        today = dt.date.today()
        if m[2]:
            return dt.date(int(m[1] or today.year), int(m[2]), int(m[3])).isoformat()
        d = m[0]
        if d in ("今天", "昨天", "明天", "后天"):
            shift = {"昨天": -1, "今天": 0, "明天": 1, "后天": 2}[d]
        else:
            shift = 7*d.count("下") - today.weekday() + "一二三四五六日".index(d[-1].replace("天", "日"))
        return (today + dt.timedelta(days=shift)).isoformat()
    except ValueError:
        return ""


def _status(text):
    for status,pattern in (
        ("已退订", r"已退订|拒收|取消订阅|unsubscribe"),
        ("停联", r"明确拒绝|拒绝联系|不可联系|不要(?:再)?联系|禁止(?:发信|联系)|停联|勿扰"),
        ("已离职", r"已离职|已离任|离职|已跳槽"),
        ("疑似退信", r"退信|退回|bounce"),
        ("无效", r"无效邮箱|邮箱无效|地址无效|^无效$"),
        ("已回复", r"已回复"),
        ("正常", r"^(?:正常|可联系|已核实)$"),
    ):
        if re.search(pattern, text, re.I):
            return status
    return "待核实"


def _contact(fields, context=""):
    contact = {k: fields[k] for k in _CONTACT_KEYS if k in fields and k not in ("name","notes","source") and fields[k]}
    who = fields.get("person") or (fields.get("last_name","")+fields.get("first",""))
    if who:
        contact["name"] = _s(who)
    if fields.get("wechat"):
        contact["notes"] = "微信 " + fields["wechat"]
    if not ({"name","email","mobile","phone","notes"} & contact.keys()):
        return None
    if _MOBILE.fullmatch(contact.get("phone","")) and not contact.get("mobile"):
        contact["mobile"] = contact.pop("phone")
    contact["status"] = _status(fields.get("status","") or context)
    contact["source"] = "手动录入"
    return contact


def _events(vals):
    out = {}
    if vals.get("activity") or vals.get("last"):
        out["logs"] = [{"date": _find_date(vals.get("last","") or vals.get("activity","")),
                        "text": vals.get("activity") or vals.get("last")}]
    if vals.get("due") or vals.get("todo"):
        text = vals.get("todo") or vals.get("due","")
        day = _find_date(vals.get("due","") or text)
        title = _DATE.sub("",text,1).strip(_STRIP) if day else text
        out["tasks"] = [{"date":day,"title": title.strip(" -") if title and title not in ("00:00:00","0:00:00") else "跟进客户","done":False}]
    return out


def _from_fields(fields, unparsed=()):
    d = {k: _s(v) for k,v in fields.items() if _s(v)}
    out = {k:d[k] for k in ("name","legal","industry","city","address","headcount","im","hr","rival","priority","stage","panel_hint","brand","website","hq","registered","factory","ats","pay","renew","oa","scope","asof","rivalStatus") if d.get(k)}
    if _ID.fullmatch(d.get("id","")) or re.fullmatch("[0-9]{6,12}",d.get("id","")):
        out["id"] = d["id"].upper()
    if d.get("aliases"):
        out["aliases"] = _list(d["aliases"])
    if d.get("tags"):
        out["tags"] = _list(d["tags"])
    name = _tidy_name(out.get("name") or out.get("legal") or out.get("brand") or next(iter(out.get("aliases",[])), ""))
    if not name and not out.get("id"):
        return {}
    if name:
        out["name"] = name
        if _LEGAL.search(name):
            out.setdefault("legal",name)
    if out.get("legal"):
        out["legal"] = _tidy_name(out["legal"])
    if out.get("address") and not out.get("city"):
        cm = _CITY.search(out["address"])
        if cm:
            out["city"] = cm[0]
    extra = _unique([d.get("notes",""), *unparsed])
    if extra:
        out["notes"] = "\n".join(extra)
    c = _contact(d,out.get("notes",""))
    if c:
        out["contacts"] = [c]
    out.update(_events(d))
    return out


def _names(a):
    names = [a.get("name",""),a.get("legal","")]
    for key in ("aliases", "brand", "brands", "old_names"):
        names.extend(x for x in _values(a.get(key)) if isinstance(x,str))
    return tuple(_unique(names))


def _domain(a):
    value = a.get("website") or a.get("domain") or ""
    value = re.sub(r"^(?:https?://)?(?:www\.)?", "", str(value).strip().casefold())
    return value.split("/",1)[0].split(":",1)[0] if "." in value else ""


_ENDING = re.compile(r"(?:" + _SUFFIX + r"|集团公司|公司|集团|co(?:mpany)?ltd|limited|incorporated|gmbh|corp(?:oration)?|llc|ltd|inc)$")
_GENERIC = re.compile(r"(?:科技|智能科技|智能制造|制造|精密|电子|股份|网络科技|软件|机械|实业|生物科技|设备|汽车|技术|控股|信息技术|信息科技|数码|系统|医疗|工业|服务|贸易|投资|销售)$")
_PROVINCE = re.compile(r"^(?:中国|广东|湖北|河南|辽宁|安徽|福建|四川|浙江|江苏|山东|陕西|山西|湖南|河北|江西|黑龙江|云南|海南|贵州|广西)(?:省)?")
_STOP = {"公司","集团","股份","有限","科技","中国","国际","上海","深圳","北京","name","unknown","未命名","未知企业","待补充","待确认","无","未知","其他"}
_BLOCK = re.compile(r"[\u3400-\u9fff]")
_FULL = re.compile(r"(?:有限责任公司|股份有限公司|有限公司|有限合伙企业|普通合伙企业)(?:[\u4e00-\u9fff]{1,8}分公司)?$")


@lru_cache(maxsize=65536)
def _forms(raw):
    key = _key(raw)
    stem = _ENDING.sub("", key)
    short = _PROVINCE.sub("",stem)
    m = _CITY.match(short)
    if m:
        short = short[m.end():].lstrip("市")
    short = _GENERIC.sub("", short)
    if len(short)<2 or short in _STOP:
        short = stem
    return key, stem if len(stem)>1 else key, short if len(short)>1 else key


def _grams(t):
    n = 2 if _BLOCK.search(t) else 3
    return {t[i:i+n] for i in range(len(t)-n+1)}


def _identity(a):
    forms = tuple(dict.fromkeys(_forms(s) for s in _names(a) if _key(s) not in _STOP))
    legal = _key(a.get("legal"))
    if not legal:
        legal = next((f[0] for f in forms if _FULL.search(f[0])), "")
    return forms, legal, _key(a.get("city")).rstrip("市"), _key(a.get("address")), _domain(a)


class Matcher:
    """In-memory company lookup. Exact matches require a unique ID or legal name."""
    def __init__(self, accounts):
        self.byid = defaultdict(set)
        self.byname = defaultdict(set)
        self.bystem = defaultdict(set)
        self.bygram = defaultdict(set)
        self.bydomain = defaultdict(set)
        self.profiles = []
        for row in accounts:
            uid = _s(row.get("id"))
            if not uid:
                continue
            idx = len(self.profiles)
            forms, legal, city, addr, domain = _identity(row)
            self.profiles.append((uid, forms, legal, city, addr, domain))
            self.byid[uid.upper()].add(idx)
            if uid.startswith("GA-"):self.byid[uid[3:]].add(idx)
            for prev in row.get("oldIds",[]):
                self.byid[prev.upper()].add(idx)
            if domain:
                self.bydomain[domain].add(idx)
            for key,stem,short in forms:
                if not key:
                    continue
                self.byname[key].add(idx)
                for s in {stem,short} - _STOP:
                    self.bystem[s].add(idx)
                    for g in _grams(s) - _STOP:
                        self.bygram[g].add(idx)

    def match(self,row,limit=5):
        if isinstance(row,str):
            row={"name":row}
        forms, legal, city, addr, domain = _identity(row)
        explicit = _s(row.get("id")).upper()
        if not explicit and _ID.fullmatch(_s(row.get("name"))):
            explicit = _s(row.get("name")).upper()
        matches = self.byid.get(explicit,())
        strong = set(matches)
        if domain:
            strong.update(self.bydomain.get(domain,()))
        grams = set()
        for key,stem,short in forms:
            strong.update(self.byname.get(key,()))
            for s in {stem,short} - _STOP:
                strong.update(self.bystem.get(s,()))
                grams.update(_grams(s)-_STOP)
        weak = Counter()
        # Very common substrings (公司, 制造, ...) are uninformative on large lists.
        hits = [self.bygram[g] for g in grams if g in self.bygram and len(self.bygram[g])<=500]
        for posting in sorted(hits,key=len)[:12]:
            weak.update(posting)
        candidates = strong | {idx for idx,_ in weak.most_common(max(12,2*limit))}
        out = []
        for idx in sorted(candidates):
            uid, hints, other_legal, region, location, site = self.profiles[idx]
            why = []
            score, hint = 0, ""
            conflict = bool(legal and other_legal and legal!=other_legal)
            for name,stem,short in forms:
                for n,s,c in hints:
                    if not n or not name:
                        continue
                    if n==name:
                        v,h=91,"企业名称或别名一致"
                    elif min(len(s),len(stem))<2 or s in _STOP or stem in _STOP:
                        continue
                    elif stem==s:
                        v,h=87,"名称主体一致"
                    elif (short==c and len(short)>=2) or (short==s or c==stem):
                        v,h=79,"字号或简称一致"
                    elif min(len(stem),len(s))>=2 and (stem in s or s in stem):
                        v,h=68,"名称包含匹配"
                    elif len(stem)<=80 and len(s)<=80 and score<79:
                        rate = SequenceMatcher(None,stem,s,autojunk=False).ratio()
                        if rate < .61:
                            continue
                        v,h=round(rate*81),"名称近似"
                    else:
                        continue
                    if v>score:
                        score,hint=v,h
            if hint:
                why.append(hint)
            if site and domain==site:
                score=max(55,score+5)
                why.append("官网域名一致")
            if not score and idx not in matches:
                continue
            region_conflict = False
            if region and city:
                if city==region or min(len(city),len(region))>=2 and (city in region or region in city):
                    score+=3
                    why.append("地区一致")
                elif _CITY.search(city) and _CITY.search(region):
                    region_conflict=True
                    score-=7
                    why.append("地区不同，需核对")
            if addr and location and addr==location:
                score+=4
                why.append("办公地址一致")
            if conflict:
                score-=9
                why.append("工商全称不同，需核对")
            exact=False
            if idx in matches:
                score=100 if not conflict else 97
                exact=len(matches)==1 and not conflict
                why.insert(0,"企业 ID 一致" if len(matches)==1 else "ID 重复，需核对")
            elif legal and legal==other_legal and _FULL.search(legal):
                exact=not explicit and len(self.byname.get(legal,()))==1 and not region_conflict
                score=99 if exact else 95
                why.insert(0,"工商全称一致")
            else:
                score=min(96,score)
            out.append({"id":uid,"score":score,"reasons":why,"exact":exact})
        out.sort(key=lambda x:(-int(x["exact"]),-x["score"],x["id"]))
        return out[:max(0,limit)]


def _label_values(s):
    marks=list(_LABELS.finditer(s))
    d={}
    for i,m in enumerate(marks):
        k=_HEADERS[m[1].casefold()]
        val=s[m.end():marks[i+1].start() if i+1<len(marks) else None].strip(_STRIP)
        if k not in ("tags","aliases","notes","activity","todo"):
            val=re.split(r"[。；;\n]|[，,](?!\d{3}\b)",val,1)[0].strip(_STRIP)
        else:
            val=val.split("\n",1)[0].strip()
        if val and k not in d:
            d[k]=val
    return d


def _company(s):
    s=_tidy_name(s)
    m=_ID.match(s)
    if m:
        s=s[m.end():].strip(_STRIP)
    s=re.sub(r"^(?:今天|昨天)?(?:刚|已)?(?:联系|拜访|接触|跟|与|新增|对接|正在跟进)(?:了)?\s*","",s)
    s=re.split(r"[\n；;。！!，|]|,(?![ \t]*(?:ltd|inc|limited|co)\.?)",s,1,flags=re.I)[0].strip(_STRIP)
    if not s or _LABELS.match(s) or _EMAIL.fullmatch(s) or _MOBILE.fullmatch(s):
        return ""
    # Keep legal names intact, including city prefixes and local subsidiaries.
    law=re.match(r"(.{2,130}?" + _SUFFIX + r"(?:[\u4e00-\u9fff]{1,8}分公司)?)",s)
    if law and not re.search(r"介绍|接洽|竞品|采购|旗下|客户是|品牌为",law[1]):
        return law[1].strip()
    s=re.split(r"[(（](?:简称|别名|英文|品牌)|[:：]\s*|(?:这家)?公司(?:从事|主营|位于)|集团位于|"
               r"办公(?:在|地|地址)|成立于|座落|坐落|位于|总部(?:在|位于)|(?<!现)在(?=[\u4e00-\u9fff])|"
               r"主营|业务为|从事|目前|是一家|员工(?:约|有|人数|\d)|公司人数|下周|联系人|现有|大约有|有约|现用|有员工|"
               r"\s+(?=(?:[Ii][Mm]|IM系统|HR|人事|约?\d{2,}|地址|办公|行业|邮箱|企业人数|规模|电话|品牌|[\u4e00-\u9fff]{1,3}(?:女士|先生|总)))",s,1)[0].strip(_STRIP)
    if re.fullmatch(r"[0-9.+\- ]+|[^\w]+",s) or len(s)>150:
        return ""
    return s


def _location(s,d):
    # Only operating locations, never infer an office from a registered address.
    explicit=d.get("address","")
    loc=re.search(r"(?:办公地址|办公地点|办公地|办公|公司地址|详细地址|总部地址|总部|地址|坐落)(?:目前)?(?:在|为|位于|是|[:：])\s*([^，,。;；\n]{2,100})",s)
    if loc and s[max(0,loc.start()-2):loc.start()]!="注册":
        explicit=explicit or loc[1].strip()
    if not explicit:
        m=re.search(r"(?:位于|坐落于?|在)([^，,。;；\n]{2,70}?(?:路|街|弄|大道|大厦|工业园|园区|广场)[^，,。;；\n]{0,30})",s)
        if m:
            explicit=m[1]
    places=[]
    if explicit:
        places.append(explicit)
    if d.get("city"):
        places.append(d["city"])
    places.extend(m[1] for m in re.finditer(r"(?<!注册)(?:位于|总部在|办公地在|在|来自|坐落于)([^,，；;。\n]{2,30})",s))
    if not places and not re.search(r"注册(?:地址|地|于)",s):
        places=[s[:120]]
    district=""
    for place in places:
        cm=_CITY.search(place)
        if cm:
            city=cm[0]
            d.setdefault("city",city)
            after=place[cm.end():].lstrip("市 ·-")
            if city=="上海":
                for dist in _SH_DISTRICTS:
                    if after.startswith(dist) and (not district):
                        district="浦东新区" if dist.startswith("浦东") else dist+"区"
            if city==d["city"] and not district:
                area=re.match(r"([\u4e00-\u9fff]{1,5}?[区县])",after)
                if area:
                    district=area[1]
    if explicit:
        explicit=re.split(r"\s+(?:联系人|企业人数|规模|电话|手机|邮箱|人数|HR|IM)[:：]?",explicit,1)[0].strip(_STRIP)
        city=d.get("city","").rstrip("市")
        if city and city not in explicit and _CITY.fullmatch(city):
            if district and district not in explicit:
                explicit=district+explicit
            explicit=city+"市"+explicit
        d["address"]=re.sub(r"\s+", "",explicit) if _BLOCK.search(explicit) else explicit
    elif district:
        d["address"]=d["city"].rstrip("市")+"市"+district


def _company_details(s,d):
    _location(s,d)
    if "headcount" not in d:
        count=r"(?:大约|约有|大概|约|超(?:过)?|近|不超过|将近|共)?\s*\d[\d,]*(?:\.\d+)?\s*[万千百kK]?\s*(?:[-—~至到]\s*\d[\d,]*(?:\.\d+)?\s*[万千百kK]?)?\s*(?:[+余多])?"
        for m in re.finditer(r"("+count+r")\s*(?:人(?:左右|以上|以下|[+多])?|名员工|位员工)",s):
            pre=s[max(0,m.start()-12):m.start()]
            if re.search(r"(?:招聘|扩招|拟招|计划招|引进|补招|参会|参观|招募|在招|裁员|新增|需求|雇用|招|会议|缺口|面试|录用|请)[^，。,；\n]{0,4}$",pre):
                continue
            team=re.search(r"([\u4e00-\u9fff]{0,4}(?:团队|集团|厂区|分厂|总部))(?:规模|共|约|有)?$",pre)
            d["headcount"]=re.sub(r"[\s,]+","",m[0])+("（"+team[1]+"）" if team else "")
            break
        if "headcount" not in d:
            m=re.search(r"(?:现有员工|企业规模|公司规模|人数|员工数)(?:是|共|为|约有)?("+count+r")(?:$|[,，;；。\n])",s)
            if m:
                d["headcount"]=re.sub(r"[\s,]+","",m[1])+"人"
    if "industry" not in d:
        ind=re.search(r"(?:主营(?:业务)?|从事|做(?:的是)?|行业)(?:为|是|[:：])?\s*([^，。；,;\n]{2,22})",s)
        if ind:
            d["industry"]=ind[1].strip()
        else:
            ind=re.search(r"(?:^|[，,；;\s])([\u4e00-\u9fff]{2,8})(?:行业|领域)(?:[，,；;。 \n]|$)",s)
            if ind:
                d["industry"]=ind[1]
    if "aliases" not in d:
        names=re.findall(r"(?:简称|品牌(?:名)?|英文名|别名|曾用名)(?:叫|为|是|[:：])?\s*[「“]?([^，。；,;）)”」\n]{2,65})",s)
        if names:
            d["aliases"]="、".join(names)
    if "im" not in d:
        im=re.search(r"(?:\bim(?:系统)?|办公软件|协同工具|即时通讯|沟通工具|(?:在|采|使|正|都)?用的?)(?:是|为|[:：]|使用|用|采用|的)?\s*((?:飞书|钉钉|企业微信|企微|Teams|Slack|WeCom|Lark)(?:[、/和+](?:飞书|钉钉|企业微信|企微|Teams|Slack|WeCom|Lark))*)",s,re.I)
        if im and not re.search(r"不|计划|拟|考虑|停|没|未",s[max(0,im.start()-3):im.start()]):
            d["im"]=im[1].replace("企微","企业微信")
    if "hr" not in d:
        m=re.search(r"(?:人事系统|人资系统|人力资源(?:管理)?系统|招聘系统|HR系统|eHR|HRIS|HCM|人事软件|人事)(?:目前|现在)?(?:采用|使用|用的|为|是|用|[:：])?\s*(?:的是|的)?([^，,。;；\n]{2,30})",s,re.I)
        if m:
            hr=m[1].strip(_STRIP)
            if not re.match(r"(?:主管|总监|部门|经理|部|负责人|准备|计划|拟|系统|助理|专员|政策)",hr):
                d["hr"]=hr
    if "rival" not in d:
        m=re.search(r"(?:竞品(?:公司)?|竞对|竞争对手)(?:是|为|有|[:：])?\s*([^，,。;；\n]{2,40})",s)
        if m:
            d["rival"]=m[1]
        else:
            m=re.search(r"(?:提到|介绍了|听说|表示|说|[，,。;；\n])\s*([A-Za-z0-9\u4e00-\u9fff·-]{2,20}?)(?:也|正在|在|已经|正|也在|也正在)?(?:接洽|跟单|参与竞标|参与投标|参与比选)",s)
            if m:
                d["rival"]=re.split("提到|介绍了|听说|表示",m[1])[-1]+"（接洽中）"
    if d.get("rival") and not re.search(r"已购|试用|在用|接洽|历史|竞标|未采|跟进|待核",d["rival"]):
        pos=s.find(d["rival"])
        tail=s[pos+len(d["rival"]):].lstrip("。") if pos>=0 else ""
        status=re.match(r"[,， ；;]*(?:处于|仍在|正在|目前|状态为|状态[:：]|目前正在|还在)?(接洽中?|已采购|历史使用|试用中?|未采用|使用中|竞标中|已停用|在用)",tail)
        if status:
            d["rival"]+="（"+status[1]+"）"
    tags=_list(d.get("tags",""))+re.findall(r"(?:^|[\s,，])#([^\s，,。；;#]+)",s)
    tags.extend(k for k in ("多工厂招聘","多门店","多地招聘","跨区域用工","智能工厂","AI4M") if k in s)
    if tags:
        d["tags"]="、".join(_unique(tags))
    panel=re.search(r"(?:加入|加到|放到|放入|归入|纳入|添加到|添加至)(?:当前|这个)?(?:面板)?\s*[:：]?\s*[「【“《]?([^。；;，,\n【】」”》]{1,42}?)(?:面板)?(?:[」】”》]|[。；;，,\n]|$)",s)
    if panel:
        d["panel_hint"]=panel[1].strip()
    elif "panel_hint" in d:
        d["panel_hint"]=d["panel_hint"].strip("【】「」“”")


def _contact_details(s,d):
    for k,regex in (("mobile",_MOBILE),("phone",_PHONE),("email",_EMAIL)):
        m=regex.search(s)
        if m:
            d[k]=m[0]
    m=_TITLE.search(s)
    if m:
        d.setdefault("title",m[0])
    if not d.get("person"):
        m=_PERSON.search(s)
        if not m:
            m=re.search(r"(?:联系人(?:为|是|叫)?|对接人|负责人(?:为|是)?|招聘经理|人事总监|HRD|HRBP|HR)[:： ]*([\u4e00-\u9fff]{2,4})(?=[\s。；;，,]|$)",s,re.I)
        if m:
            d["person"]=m[1] if m.lastindex else m[0]
    if d.get("person"):
        who=_TITLE.sub("",d["person"]).strip(_STRIP)
        if who:
            d["person"]=re.split(r"\s+(?=(?:1\d|手机|邮箱|电话|微信))",who,1)[0]
    if "wechat" not in d:
        m=re.search(r"(?<!企业)微信(?:号|ID)?[:： ]+([A-Za-z][A-Za-z0-9_-]{4,30})",s,re.I)
        if m:
            d["wechat"]=m[1]


def _prose(s):
    d=_label_values(s)
    uid=_ID.search(s)
    if uid:
        d["id"]=uid[0].upper()
    if not (d.get("legal") or d.get("name")):
        d["name"]=_company(s)
    if not (d.get("legal") or d.get("name") or d.get("id") or d.get("brand")):
        return {}
    _company_details(s,d)
    _contact_details(s,d)
    for clause in re.split(r"[\n;；。]",s):
        if re.search(r"下次(?:再)?(?:联系|沟通|跟进)|下一步|待办|回访|提醒我",clause) or (_DATE.search(clause) and _FOLLOW.search(clause)):
            day=_find_date(clause)
            if re.search(r"昨天|已完成|已回访|已电话|已发|已拜访|已沟通|刚拜访",clause):
                d.setdefault("activity",clause)
                if day:
                    d.setdefault("last",day)
            else:
                if day:
                    d.setdefault("due",day)
                d.setdefault("todo",re.sub(r"^(?:下一步|下次|待办|提醒我|下次跟进)[:：\s]*","",clause))
        elif re.search(r"上次联系|已沟通|已回复|沟通过|已完成|已电话|已拜访",clause):
            d.setdefault("activity",clause)
    if s.strip(_STRIP)!=d.get("name"):
        d["notes"]=s.strip()
    return _from_fields(d)


def _tables(rows, custom=None):
    headers_map = {**_HEADERS, **(custom or {})}
    rows=[[ _s(x) for x in row ] for row in rows if any(_s(x) for x in row)]
    if not rows:
        return []
    if len(rows)>_MAX_ROWS+1:
        raise ValueError("单次识别限 20,000 行，请分批导入")
    keys=[]
    headers=[]
    for i,r in enumerate(rows[:12]):
        found=[headers_map.get(_key(cell),"") for cell in r]
        if any(k in found for k in ("name","legal","aliases","brand","id")) and (len(found)==1 or sum(bool(k) for k in found)>=2 or (found[0]=="name" and not any(r[1:]))):
            keys=found
            headers=r
            rows=rows[i+1:]
            break
    result=[]
    for r in rows:
        if not keys:
            if len(r)>1 and r[0].isdigit():
                r=r[1:]
            r=[s for s in r if s]
            if not r:
                continue
            row=_prose("，".join(r))
        else:
            fields,other={},[]
            for ix,cell in enumerate(r):
                if not cell:
                    continue
                k=keys[ix] if ix<len(keys) else ""
                if k in fields:
                    if k in ("name","aliases"):
                        k="aliases"
                    if k in ("aliases","tags","notes"):
                        cell="、".join(_unique([fields.get(k,""),cell]))
                    else:
                        k=""
                if k:
                    fields[k]=cell
                else:
                    other.append((headers[ix]+" " if ix<len(headers) and headers[ix] else "")+cell)
            extra={k[1:]:fields.pop(k) for k in list(fields) if k.startswith('@')}
            row=_from_fields(fields,other) or {"notes":" ｜ ".join(r)}
            if extra:row["custom"]=extra
        if not row or row.get("name","") in ("合计","序号","总计","汇总","统计") or r==headers:
            continue
        result.append(row)
    return result


def _records(lines):
    chunk=[]
    for raw in lines:
        line=raw.strip()
        if not line:
            if chunk:
                yield "\n".join(chunk)
                chunk=[]
            continue
        key=_LABELS.match(line)
        k=_HEADERS.get(key[1].casefold()) if key else None
        follow_on=k and k not in ("id","name","legal")
        if chunk and k in ("name","legal"):
            previous=_label_values("\n".join(chunk))
            follow_on=bool(previous.get("legal" if k=="name" else "name")) and k not in previous
        if chunk and not k:
            follow_on=bool(re.match(r"^(?:办公|人数|地址|员工|现有|主营|企业规模|使用|用飞书|IM\b|行业|人事系统|对接人|联系人|竞品|手机号|微信|邮箱|下次|下周|明天|今天|上次|在用|总部在|位于|备注|客户反馈|加入)",line,re.I) or _PERSON.match(line) or _MOBILE.match(line) or _EMAIL.match(line) or (_DATE.match(line) and _FOLLOW.search(line)))
        if chunk and not follow_on:
            yield "\n".join(chunk)
            chunk=[]
        chunk.append(line)
    if chunk:
        yield "\n".join(chunk)


def parse_text(text,custom=None):
    """Parse one passage, a newline list, clipboard cells, CSV or a Markdown table."""
    if not isinstance(text,str) or not text.strip():
        return []
    if len(text)>_MAX_CHARS:
        raise ValueError("粘贴内容过大，请分批")
    text=unicodedata.normalize("NFC",text.lstrip("\ufeff")).replace("\u00a0"," ")
    lines=text.splitlines()
    if len(lines)>_MAX_ROWS+1:
        raise ValueError("单次识别限 20,000 行，请分批导入")
    if "\t" in text:
        return _tables(list(csv.reader(io.StringIO(text),delimiter="\t")) ,custom)
    if any("|" in l for l in lines):
        raw=[l.strip().strip("|").split("|") for l in lines if not re.fullmatch(r"[\s|:-]+",l)]
        if raw and len(raw[0])>1:
            return _tables(raw,custom)
    for sep in (",","，",";"):
        if sep in text and len(lines)>1:
            rows=list(csv.reader(io.StringIO(text),delimiter=sep))
            if any(sum(_key(x) in _HEADERS or _key(x) in (custom or {}) for x in row)>=2 for row in rows[:4]):
                return _tables(rows,custom)
    return [_prose(ss) or {"notes":ss} for ss in _records(lines)]


def parse_upload(filename,data,custom=None):
    """Parse visible sheets or delimited text, never execute formulas or load external links."""
    if len(data)>20*1024*1024:
        raise ValueError("单文件不能超过 20 MB")
    ext=Path(filename).suffix.casefold()
    if ext==".xlsx":
        try:
            import openpyxl
        except ImportError as exc:
            raise ValueError("缺少 openpyxl，请另存为 CSV 或复制表格内容") from exc
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as pkg:
                if len(pkg.infolist())>3000 or sum(x.file_size for x in pkg.infolist())>120*1024*1024:
                    raise ValueError("工作簿内容过大，请拆分")
            wb=openpyxl.load_workbook(io.BytesIO(data),read_only=True,data_only=True,keep_links=False)
            try:
                result=[]
                total=chars=0
                for sheet in wb:
                    if sheet.sheet_state!="visible" or re.search(r"^说明|使用说明|^readme$",sheet.title,re.I):
                        continue
                    sheet.reset_dimensions()
                    block=[]
                    for r in sheet.iter_rows(values_only=True):
                        total+=1
                        if total>_MAX_ROWS+len(wb.sheetnames) or len(r)>512:
                            raise ValueError("表格过大，请拆分为 2 万行、512 列以内")
                        chars+=sum(len(x) for x in r if isinstance(x,str))
                        if chars>_MAX_CHARS:
                            raise ValueError("表格内容过多，请分批")
                        if any(x is not None for x in r):
                            block.append(r)
                    result.extend(_tables(block,custom))
                return result
            finally:
                wb.close()
        except ValueError:
            raise
        except Exception as exc:
            raise ValueError("无法读取工作簿，请检查格式或另存为 CSV") from exc
    if ext not in {".csv",".tsv",".txt",".md"}:
        raise ValueError("支持 XLSX、CSV、TSV 和纯文本，请将旧格式文件另存为 XLSX")
    encodings=["utf-16"] if data.startswith((b"\xff\xfe",b"\xfe\xff")) else ["utf-8-sig","gb18030"]
    for enc in encodings:
        try:
            s=data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise ValueError("无法读取文本，请使用 UTF-8 编码")
    if len(s)>_MAX_CHARS:
        raise ValueError("文本过大，请拆分上传")
    if ext in (".csv",".tsv"):
        sep="\t" if ext==".tsv" or "\t" in s.split("\n",1)[0] else ","
        if sep=="," and ";" in s.split("\n",1)[0] and "," not in s.split("\n",1)[0]:
            sep=";"
        return _tables(list(csv.reader(io.StringIO(s,newline=""),delimiter=sep)),custom)
    return parse_text(s,custom)

