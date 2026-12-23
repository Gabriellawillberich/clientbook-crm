"""Workspace field definitions. Stable keys map to 自定_* in account notes."""
import re, datetime, math
from vault import VAULT, META, safe, atomic, rev, dump, Conflict, front, parts
from intake import _key, _HEADERS

PATH = VAULT / META / '全局字段.md'
TYPES = ('text', 'number', 'date', 'select', 'multi')
DEFAULT = {'mode':'general', 'fields':[]}


def validate(schema):
    if not isinstance(schema, dict) or schema.get('mode') not in ('general', 'hr'):
        raise ValueError('请选择业务模板')
    fields = schema.get('fields')
    if not isinstance(fields, list) or len(fields) > 300:
        raise ValueError('请检查字段清单，最多 300 个字段')
    known, names, result = set(), set(), []
    for f in fields:
        if not isinstance(f, dict) or f.get('type') not in TYPES:
            raise ValueError('字段类型有误')
        key, label = f.get('key'), f.get('label')
        for name in (key, label):
            if (not isinstance(name, str) or name != name.strip() or not _key(name)
                    or not re.fullmatch(r'[\w\u4e00-\u9fff ()（）%％/.-]{1,40}', name)
                    or name in ('constructor','__proto__','prototype')):
                raise ValueError('字段名需为 1 到 40 个字符，请检查特殊符号')
        if _HEADERS.get(_key(label)) in ('id','name','legal','aliases','brand'):
            raise ValueError('该名称已用于识别企业，请换一个字段名称')
        if key in known or _key(label) in names:
            raise ValueError('字段名或原始键重复，请检查 '+label)
        known.add(key)
        names.add(_key(label))
        opts = f.get('options', []) if f['type'] in ('select', 'multi') else []
        if (not isinstance(opts, list) or len(opts)>200 or
            any(not isinstance(v,str) or not v.strip() or len(v)>100 or re.search(r'[\r\n、,，;；|]',v) for v in opts)
            or (f['type'] in ('select','multi') and not opts)):
            raise ValueError(label+' 请填写有效选项')
        result.append(dict(key=key,label=label,type=f['type'],options=list(dict.fromkeys(opts)),
                           enabled=f.get('enabled',True) is not False,show=bool(f.get('show'))))
    return dict(mode=schema['mode'],fields=result)


def read_schema():
    if not safe(PATH).exists():
        return dict(rev='', schema=DEFAULT)
    data = PATH.read_bytes()
    head, _ = parts(data.decode('utf-8-sig').replace('\r\n','\n'))
    return dict(rev=rev(data), schema=validate(front(head)['字段配置']))


def save_schema(store, data):
    with store.lock:
        current = read_schema()
        if current['rev'] != data.get('rev'):
            raise Conflict('字段已在其他页面更新，请刷新后重新编辑')
        schema = validate(data['schema'])
        keys = {f['key'] for f in schema['fields']}
        if any(f['key'] not in keys for f in current['schema']['fields']):
            raise Conflict('请停用不再使用的字段，保留历史数据')
        previous = {f['key']:f for f in current['schema']['fields']}
        changed = [f for f in schema['fields'] if f['enabled'] and f != previous.get(f['key'])]
        if changed:
            for account in store.data.values():
                if account.get('custom'):
                    validate_custom(account, {'fields':changed})
        lines = ['---', '字段配置: '+dump(schema), '---', '', '# 全局字段', '',
                 '业务模板 · '+('人事系统' if schema['mode']=='hr' else '通用销售'), '',
                 '| 显示名称 | 企业笔记属性 | 类型 | 状态 |','|---|---|---|---|']
        kinds = dict(zip(TYPES,('文本','数字','日期','单选','多选')))
        for f in schema['fields']:
            lines.append('| '+ ' | '.join([f['label'],'自定_'+f['key'],kinds[f['type']],
                                           '启用' if f['enabled'] else '停用'])+' |')
        atomic(safe(PATH), ('\n'.join(lines)+'\n').encode())
        return read_schema()


def validate_custom(row, schema, previous=None):
    old = (previous or {}).get('custom', {})
    for f in schema['fields']:
        key = f['key']
        value = str(row.get('custom',{}).get(key,'')).strip()
        if not f['enabled'] or not value or value == old.get(key):
            continue
        kind = f['type']
        try:
            if kind == 'number' and not math.isfinite(float(value)):
                raise ValueError()
            if kind == 'date':
                datetime.date.fromisoformat(value)
            if kind in ('multi','select'):
                values = value.split('、') if kind=='multi' else [value]
                if not set(values).issubset(f['options']):
                    raise ValueError()
        except (ValueError, OverflowError):
            raise ValueError('请检查「'+f['label']+'」的格式或选项')
