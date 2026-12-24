"""Build an offline, synthetic three-component experiment explorer."""
import argparse
import math
from pathlib import Path
import random

from board import publish

ASSETS = Path(__file__).resolve().parents[1] / 'assets' / 'explorer'


def simulate():
    rng = random.Random(37)
    models = []
    for i in range(12):
        for family, prefix, base, step, bonus in [('轻量卷积', 'C', 9, 4.7, -.75),
                                                 ('残差网络', 'R', 17, 6.5, .55),
                                                 ('注意力', 'A', 26, 7.4, 1.1)]:
            latency = round(base + step*i + rng.uniform(-1.6, 1.6), 1)
            target = 78.5 + 15.3*(1-math.exp(-latency/34)) + rng.uniform(-1.15, 1.0) + bonus
            seeds = []
            for _ in range(3):
                offset = rng.uniform(-1.2, 1.2)
                speed = rng.uniform(4.4, 7.5)
                seeds.append([round(target+offset-29*math.exp(-epoch/speed)+rng.gauss(0, .54), 2)
                              for epoch in range(31)])
            score = round(sum(s[-1] for s in seeds)/len(seeds), 2)
            models.append(dict(id=f'{prefix}-{i+1:02}', family=family, latency=latency, score=score, seeds=seeds))
    return models


def revisions():
    candidates = simulate()
    for n in (12, 24, 36):
        rows = [{k: v for k, v in m.items() if k != 'seeds'} for m in candidates[:n]]
        curves = {m['id']: m['seeds'] for m in candidates[:n]}
        messages = {12: ('建立三组对照', '比较轻量卷积、残差网络和注意力模型。每个配置模拟 3 次训练，取末轮准确率的均值。'),
                    24: ('扩展延迟范围', '增加 12 组配置。拖动延迟上限，观察符合预算的模型和最高准确率如何变化。'),
                    36: ('完成 36 组配置对比', '点击散点或下方排名，可以查看对应的 3 条复验曲线。灰色点表示超出当前预算。')}
        message, detail = messages[n]
        common = dict(type='component', channel='models', width='half')
        blocks = [dict(common, id='frontier', title='延迟预算与模型选择', width='full', height=382,
                       files={'html':'frontier.html','css':'frontier.css','js':'frontier.js'},
                       data={'rows':rows, 'budget':55},
                       caption='横轴为 P95 推理延迟，纵轴为末轮验证准确率。虚线连接帕累托前沿，圆环标出当前选择。'),
                  dict(common, id='rank', title='预算内的候选排名', height=318,
                       files={'css':'rank.css','js':'rank.js'}, data=rows),
                  dict(common, id='curves', title='同一配置的三次复验', height=318, echarts=True,
                       files={'html':'curves.html','js':'curves.js'}, data=curves)]
        yield dict(key=f'models-{n}', title='模型精度与推理延迟的权衡', label='模拟数据', agent='Research Agent',
                   message=message, detail=detail, progress=dict(current=n, total=36, unit='组'),
                   status='done' if n == 36 else 'running', source='demo_components.py · 固定种子 37', blocks=blocks)


def build(folder):
    for patch in revisions():
        result = publish(folder, patch, assets=ASSETS, allow_components=True)
    return result['html']


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path, help='A separate output directory for simulated data')
    print(build(parser.parse_args().folder))
