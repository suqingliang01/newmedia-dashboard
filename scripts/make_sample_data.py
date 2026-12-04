# -*- coding: utf-8 -*-
"""生成一套完整的示例数据，让看板下载下来立刻有画面。

生成内容（全部是编造的，不要当成真实账号）：
    data/accounts.json   5 个平台 + 8 个账号的元数据
    data/goals.json      月度目标（示例）
    data/topics.json     内容主题标签（示例，真实场景由 AI 打标）
    data/daily/*.json    每天一份快照

用法：
    python scripts/make_sample_data.py              # 生成近 30 天
    python scripts/make_sample_data.py --days 60    # 生成近 60 天
    python scripts/make_sample_data.py --clean      # 先清空旧快照

生成后跑一次：python scripts/build_data.py

看完想换自己的数据：把 data/daily/ 里的文件删掉，换成你采到的，
格式保持一致即可（字段说明见 docs/数据格式.md）。
"""
import argparse
import io
import json
import os
import random
from datetime import date, timedelta

BASE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(BASE)
DATA = os.path.join(ROOT, 'data')
DAILY = os.path.join(DATA, 'daily')

PLATFORMS = [
    {'key': 'wechat_mp', 'name': '公众号', 'color': '#2E9E5B', 'metricLabel': '阅读量'},
    {'key': 'xiaohongshu', 'name': '小红书', 'color': '#E0353B', 'metricLabel': '阅读量'},
    {'key': 'douyin', 'name': '抖音', 'color': '#7B3FE4', 'metricLabel': '播放量'},
    {'key': 'zhihu', 'name': '知乎', 'color': '#2F6FB5', 'metricLabel': '阅读量'},
    {'key': 'channels', 'name': '视频号', 'color': '#E8930C', 'metricLabel': '播放量'},
]

# id, 平台, 账号名, 起始粉丝  —— 名字都是编的
ACCOUNTS = [
    ('mp_demo1', 'wechat_mp', '教研前线', 86000),
    ('mp_demo2', 'wechat_mp', '智研圆桌', 35000),
    ('xhs_demo1', 'xiaohongshu', '小鹿', 12000),
    ('xhs_demo2', 'xiaohongshu', '阿柚', 8000),
    ('xhs_demo3', 'xiaohongshu', '柠檬', 9000),
    ('dy_demo1', 'douyin', '豆豆', 2800),
    ('zh_demo1', 'zhihu', '老学长', 7000),
    ('ch_demo1', 'channels', '柠檬科研笔记', 56000),
]

TITLES = [
    '一篇讲清选题从哪来', '这个工具我用了一个月', '三条经验少走两年弯路',
    '数据不好看的时候先查这三项', '同一天两个账号别加在一起', '排版这件事一次做对就够',
    '为什么我不再手写索引', '把重复动作交给脚本之后', '一个人管五个号的时间表',
    '复盘：这个月哪条最值钱', '别急着追热点先看留存', '我踩过的三个坑',
    '同样的内容换个标题差三倍', '把评论当选题库用', '月底必做的一次对账',
]

# 视频类平台不做单篇统计（产品判断：短视频看整体播放，不按作品做榜单）
NO_CONTENT_PLATFORMS = ('douyin', 'channels')


def make_day(d, fans, seed):
    rnd = random.Random(seed)
    accounts = []
    for aid, pf, name, _ in ACCOUNTS:
        base = fans[aid]
        if pf in ('wechat_mp', 'xiaohongshu'):
            net = rnd.randint(-5, 60)
        elif pf == 'zhihu':
            net = rnd.randint(0, 15)
        else:
            net = rnd.randint(0, 8)
        base += net
        fans[aid] = base

        if pf in NO_CONTENT_PLATFORMS:
            cnt = 0
        elif pf == 'zhihu':
            cnt = rnd.randint(0, 2)
        else:
            cnt = rnd.randint(1, 3)

        contents = []
        for _ in range(cnt):
            # 约 8% 是爆款，让榜单里有明显的头部
            hot = rnd.random() < 0.08
            views = rnd.randint(12000, 46000) if hot else rnd.randint(300, 5200)
            likes = max(1, int(views * rnd.uniform(0.015, 0.075)))
            contents.append({
                'id': str(rnd.randint(10 ** 18, 10 ** 19 - 1)),
                'title': rnd.choice(TITLES),
                'publishTime': '%s %02d:%02d' % (d.isoformat(), rnd.randint(8, 22), rnd.randint(0, 59)),
                'type': 'article' if pf == 'wechat_mp' else ('answer' if pf == 'zhihu' else 'note'),
                'views': views,
                'likes': likes,
                'comments': int(likes * rnd.uniform(0.05, 0.3)),
                'collects': int(likes * rnd.uniform(0.3, 1.2)),
                'shares': int(likes * rnd.uniform(0.2, 0.8)),
                'follows': int(likes * rnd.uniform(0.05, 0.4)),
                'url': 'https://example.com/demo/%s' % rnd.randint(100000, 999999),
            })

        accounts.append({
            'accountId': aid,
            'platform': pf,
            'accountName': name,
            'fansTotal': base,
            'fansNet': net,
            'fansEstimated': False,
            'postCount': cnt,
            'privateDomain': rnd.randint(0, 12) if rnd.random() < 0.55 else 0,
            'contents': contents,
        })

    by_pf = {}
    for a in accounts:
        if a.get('privateDomain'):
            by_pf[a['platform']] = by_pf.get(a['platform'], 0) + a['privateDomain']

    return {
        'date': d.isoformat(),
        'accounts': accounts,
        'meta': {
            # sources 用 ok 表示「这个平台今天采到了」，看板的「数据完整性」页据此判断
            'sources': {p: 'ok' for p in ('wechat_mp', 'xiaohongshu', 'douyin', 'zhihu', 'channels')},
            'warnings': ['这是示例数据，不是真实采集结果'],
            'isFinal': True,
            'sample': True,
            'accountStatus': {a['accountId']: 'demo' for a in accounts},
            'noContent': ['抖音', '视频号'],
        },
        'privateDomainTotal': sum(by_pf.values()),
        'privateDomainByPlatform': by_pf,
    }


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    io.open(path, 'w', encoding='utf-8').write(json.dumps(obj, ensure_ascii=False, indent=1))


def make_accounts_json():
    return {
        'updatedAt': date.today().isoformat(),
        'platforms': PLATFORMS,
        'accounts': [
            {'id': aid, 'platform': pf, 'name': name, 'homepage': ''}
            for aid, pf, name, _ in ACCOUNTS
        ],
    }


def make_goals_json(end):
    month = end.strftime('%Y-%m')
    return {
        '_说明': '按月配置目标，跨月自动切换。新增一个月：在 months 里复制一段，改月份键和数字即可。',
        'months': {
            month: {
                'label': end.strftime('%Y 年 %m 月'),
                'targets': {'posts': 120, 'fansNet': 1200, 'privateDomain': 300,
                            'conversion': 0.02, 'hits': 5},
                'plans': {'mp_demo1': 2, 'mp_demo2': 1},
            }
        },
        '_hitRules说明': '爆款判定标准。field 可选 views / likes / collects / comments / likesCollects；未配置的平台不做判定，界面显示「—」',
        'hitRules': {
            'xiaohongshu': {'field': 'likesCollects', 'min': 1000, 'label': '赞+藏 ≥ 1,000'},
            'wechat_mp': {'field': 'views', 'min': 10000, 'label': '阅读 ≥ 10,000'},
        },
        'notes': {
            'conversion': '私域新增 ÷ 内容曝光',
            'plans': '日更计划（篇/天）。未配置的账号按「自身本月日均」做基线监控',
        },
    }


# 示例主题：真实场景是让 AI 给每条内容打标，这里按标题关键词粗分，够演示用
TOPIC_RULES = [
    (('选题', '热点', '评论'), '选题方法'),
    (('工具', '脚本', '索引', '重复'), '工具提效'),
    (('数据', '对账', '留存', '复盘'), '数据复盘'),
    (('标题', '排版', '内容'), '内容制作'),
    (('经验', '弯路', '坑', '时间表'), '经验分享'),
]


def guess_topic(title):
    for words, tag in TOPIC_RULES:
        if any(w in title for w in words):
            return tag
    return '其他'


def make_topics_json(days):
    items, seen = [], set()
    for day in days:
        for a in day['accounts']:
            for c in a.get('contents') or []:
                key = a['accountId'] + '|' + day['date'] + '|' + c['title'][:30]
                if key in seen:
                    continue
                seen.add(key)
                items.append({
                    'key': key, 'acc': a['accountId'], 'date': day['date'],
                    'title': c['title'], 'views': c.get('views'), 'likes': c.get('likes'),
                    'collects': c.get('collects'), 'platform': a['platform'],
                    'topic': guess_topic(c['title']),
                })
    used = []
    for it in items:
        if it['topic'] not in used:
            used.append(it['topic'])
    return {'updated': date.today().isoformat(), 'tags': used, 'items': items}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--days', type=int, default=30)
    ap.add_argument('--clean', action='store_true', help='先删掉已有快照')
    args = ap.parse_args()

    os.makedirs(DAILY, exist_ok=True)
    if args.clean:
        n = 0
        for f in os.listdir(DAILY):
            if f.endswith('.json'):
                os.remove(os.path.join(DAILY, f))
                n += 1
        print('已清空 %d 个旧快照' % n)

    fans = {a[0]: a[3] for a in ACCOUNTS}
    end = date.today() - timedelta(days=1)          # 默认到 T-1，当天数据不采
    start = end - timedelta(days=args.days - 1)

    days = []
    d = start
    while d <= end:
        row = make_day(d, fans, seed=int(d.strftime('%Y%m%d')))
        write_json(os.path.join(DAILY, d.isoformat() + '.json'), row)
        days.append(row)
        d += timedelta(days=1)

    write_json(os.path.join(DATA, 'accounts.json'), make_accounts_json())
    write_json(os.path.join(DATA, 'goals.json'), make_goals_json(end))
    write_json(os.path.join(DATA, 'topics.json'), make_topics_json(days))

    print('')
    print('已生成 %d 天示例数据：%s ~ %s' % (len(days), start.isoformat(), end.isoformat()))
    print('   data/accounts.json   5 平台 8 账号')
    print('   data/goals.json      月度目标')
    print('   data/topics.json     主题标签')
    print('   data/daily/*.json    %d 份日快照' % len(days))
    print('')
    print('下一步：python scripts/build_data.py')


if __name__ == '__main__':
    main()
