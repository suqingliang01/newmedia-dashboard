# -*- coding: utf-8 -*-
"""把 data/daily/*.json 汇总成前端唯一的数据源 data/index.json。

它只做四件事，不做采集：
    1. 按日期把日快照排序、裁剪到最近 N 天
    2. 用 data/accounts.json 校正账号名（防止各平台名字不统一）
    3. 内容按 id 去重，同一天同一账号的重复条目只留一条
    4. 汇总私域量，并把「哪天缺哪个平台」记进 meta.warnings

用法：
    python scripts/build_data.py                # 默认保留最近 30 天
    python scripts/build_data.py --days 90      # 保留最近 90 天
    python scripts/build_data.py --no-offline   # 不生成离线单文件版

每天采集完跑一次，前端刷新即可看到最新数据。
"""
import argparse
import datetime
import glob
import io
import json
import os
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(BASE)
DATA = os.path.join(ROOT, 'data')
DAILY = os.path.join(DATA, 'daily')

PF_CN = {
    'wechat_mp': '公众号', 'xiaohongshu': '小红书', 'douyin': '抖音',
    'zhihu': '知乎', 'channels': '视频号',
}


def read_json(path, default=None):
    try:
        with io.open(path, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return default


def load_accounts():
    """accounts.json 是账号名的唯一来源；没有就退回 daily 里出现的名字"""
    d = read_json(os.path.join(DATA, 'accounts.json'), {}) or {}
    return {a['id']: a for a in (d.get('accounts') or []) if a.get('id')}


def load_days(keep):
    files = sorted(glob.glob(os.path.join(DAILY, '*.json')))
    if not files:
        return []

    cutoff = (datetime.date.today() - datetime.timedelta(days=keep - 1)).isoformat()
    days = []
    for fp in files:
        row = read_json(fp)
        if not row or not row.get('date'):
            print('  跳过异常文件：%s' % os.path.basename(fp))
            continue
        if row['date'] < cutoff:
            continue
        days.append(row)

    days.sort(key=lambda x: x['date'])
    return days


def clean_day(row, acc_meta):
    """校正账号名、内容去重、补私域汇总"""
    out_accounts = []
    for a in row.get('accounts') or []:
        aid = a.get('accountId')
        meta = acc_meta.get(aid) or {}
        if meta.get('name'):
            a['accountName'] = meta['name']
        if meta.get('platform'):
            a['platform'] = meta['platform']

        seen, contents = set(), []
        for c in a.get('contents') or []:
            cid = c.get('id') or (c.get('title') or '') + '|' + (c.get('publishTime') or '')
            if cid in seen:
                continue
            seen.add(cid)
            contents.append(c)
        a['contents'] = contents
        a['postCount'] = len(contents) if contents else (a.get('postCount') or 0)
        out_accounts.append(a)

    row['accounts'] = out_accounts

    by_pf, total = {}, 0
    for a in out_accounts:
        pd = a.get('privateDomain') or 0
        if pd:
            by_pf[a['platform']] = by_pf.get(a['platform'], 0) + pd
            total += pd
    row['privateDomainTotal'] = total
    row['privateDomainByPlatform'] = by_pf
    return row


def warn_missing(days):
    """把「某天某平台没有账号数据」写进 meta.warnings，页面会亮黄条"""
    for row in days:
        meta = row.setdefault('meta', {})
        have = set(a['platform'] for a in row['accounts'])
        missing = [PF_CN[p] for p in PF_CN if p not in have]
        warns = [w for w in (meta.get('warnings') or []) if '本次没有采到' not in w]
        if missing:
            warns.append('本次没有采到：' + '、'.join(missing))
        meta['warnings'] = warns
    return days


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--days', type=int, default=30, help='保留最近多少天（默认 30）')
    ap.add_argument('--no-offline', action='store_true', help='不生成离线单文件版')
    args = ap.parse_args()

    acc_meta = load_accounts()
    days = load_days(args.days)
    if not days:
        print('data/daily/ 里没有可用快照。')
        print('先跑一次示例数据：python scripts/make_sample_data.py')
        return

    days = [clean_day(dict(row), acc_meta) for row in days]
    days = warn_missing(days)

    idx = {
        'updatedAt': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'),
        'days': days,
    }
    os.makedirs(DATA, exist_ok=True)
    with io.open(os.path.join(DATA, 'index.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps(idx, ensure_ascii=False, indent=1))

    print('')
    print('已汇总 %d 天：%s ~ %s' % (len(days), days[0]['date'], days[-1]['date']))
    for row in days[-7:]:
        posts = sum(a.get('postCount') or 0 for a in row['accounts'])
        print('  %s  账号 %d  内容 %3d  净增 %s' % (
            row['date'], len(row['accounts']), posts,
            sum(a.get('fansNet') or 0 for a in row['accounts'])))
    if len(days) > 7:
        print('  （上面只列最近 7 天，index.json 里共 %d 天）' % len(days))

    total_contents = sum(len(a.get('contents') or []) for row in days for a in row['accounts'])
    print('')
    print('内容总数 %d 条，私域新增 %d' % (
        total_contents, sum(row.get('privateDomainTotal') or 0 for row in days)))

    if not args.no_offline:
        script = os.path.join(BASE, 'build_offline.py')
        if os.path.isfile(script):
            import subprocess
            print('')
            subprocess.run([sys.executable, script], check=False)


if __name__ == '__main__':
    main()
