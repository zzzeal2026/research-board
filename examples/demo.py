"""Generate a deterministic, explicitly simulated example. No training or network access."""
from __future__ import annotations

import argparse
import math
from pathlib import Path
import random
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'skills/research-board/scripts'))
from board import publish


def samples():
    rng = random.Random(412)
    acc = {'余弦退火': [], '阶梯衰减': [], '固定学习率': []}
    loss = {k: [] for k in acc}
    for n in range(81):
        common = math.exp(-n / 15)
        for i, name in enumerate(acc):
            gain = (1 - math.exp(-n / 24)) * (11.9, 5.8, 0)[i]
            if i == 1:
                gain += (1.8 if n >= 32 else 0) + (1.3 if n >= 54 else 0) - 1.1
            noise = rng.gauss(0, (.35, .59, 1.05)[i] + common * .8)
            score = 54 + 29 * (1 - common) + gain + noise + .7 * math.sin(n / 4 + i)
            acc[name].append(round(score, 2))
            loss[name].append(round(.072 + (100 - score)**1.2 / 86 + rng.random() * .015, 4))
    return acc, loss


def generate(folder):
    scores, losses = samples()
    events = [
        (0, '确定对照方案', '固定训练轮数和评价口径，对比三种学习率策略。', '生成三组模拟曲线。'),
        (10, '完成预热阶段', '记录前 10 轮的准确率与损失，固定学习率作为基线。', '比较各策略的收敛速度。'),
        (30, '检查早期收敛', None, '在第 32 轮和第 54 轮调整阶梯策略。'),
        (54, '完成两次阶梯衰减', None, '比较最后 10 轮的波动范围。'),
        (70, '进入稳定性评估', None, '汇总每种策略的末轮与峰值表现。'),
        (80, '完成策略对比', None, None),
    ]
    for n, message, detail, next_step in events:
        patch = {'message': message, 'key': f'epoch-{n}', 'progress': {'current': n, 'total': 80, 'unit': '轮'},
                 'status': 'done' if n == 80 else 'running', 'source': 'demo.py · 模拟序列'}
        if next_step:
            patch['next'] = next_step
        if n == 0:
            patch.update(title='学习率调度策略对比', agent='Training Agent', label='模拟数据')
        else:
            acc = {k: v[:n+1] for k, v in scores.items()}
            loss = {k: v[:n+1] for k, v in losses.items()}
            cosine, step, base = acc.values()
            delta = [round(a - b, 2) for a, b in zip(cosine, base)]
            if n == 30:
                detail = f'第 30 轮，余弦退火的验证准确率为 {cosine[n]:.2f}%，领先基线 {delta[n]:.2f} 个百分点。'
            elif n == 54:
                detail = f'阶梯衰减的验证准确率达到 {step[n]:.2f}%，仍低于余弦退火的 {cosine[n]:.2f}%。'
            elif n == 70:
                detail = f'近 10 轮，余弦退火的准确率极差为 {max(cosine[-10:])-min(cosine[-10:]):.2f} 个百分点。'
            elif n == 80:
                detail = f'三种策略均完成 80 轮。余弦退火的末轮准确率最高，比基线高 {delta[-1]:.2f} 个百分点。'
            patch['metrics'] = [
                {'label': '验证准确率', 'value': f'{cosine[n]:.2f}', 'unit': '%', 'trend': cosine[::2], 'hint': '余弦退火 · 当前轮'},
                {'label': '相对基线提升', 'value': f'{delta[n]:+.2f}', 'unit': 'pp', 'trend': delta[::2], 'hint': '余弦退火 − 固定学习率'},
                {'label': '验证损失', 'value': f'{loss["余弦退火"][n]:.4f}', 'trend': loss['余弦退火'][::2], 'hint': '余弦退火 · 当前轮'},
            ]
            x = list(range(n + 1))
            rows = [[key, f'{a[-1]:.2f}%', f'{max(a):.2f}%', f'{loss[key][-1]:.4f}'] for key, a in acc.items()]
            patch['blocks'] = [
                {'id': 'accuracy', 'type': 'line', 'title': '验证准确率随训练轮次的变化', 'x': x, 'series': acc, 'unit': '%',
                 'caption': f'第 {n} 轮，余弦退火与阶梯衰减的准确率相差 {abs(cosine[n]-step[n]):.2f} 个百分点。'},
                {'id': 'loss', 'type': 'line', 'width': 'half', 'title': '验证损失曲线', 'x': x, 'series': loss},
                {'id': 'scores', 'type': 'table', 'width': 'half', 'title': '策略表现对比',
                 'columns': ['调度策略', '当前准确率', '最高准确率', '当前损失'], 'rows': rows,
                 'caption': '本报告使用固定随机种子生成模拟数据，用于演示进展记录与图表回看。数值不代表真实模型的训练结果。'},
                {'id': 'intervals', 'type': 'chart', 'title': '分阶段准确率对比',
                 'option': {'legend': {'left': 8, 'top': 6}, 'grid': {'top': 52, 'bottom': 34, 'left': 55, 'right': 22},
                            'tooltip': {'trigger': 'axis'},
                            'xAxis': {'type': 'category', 'data': [f'第 {k} 轮' for k in x[::10]]},
                            'yAxis': {'type': 'value', 'min': 0, 'max': 100, 'axisLabel': {'formatter': '{value}%'}},
                            'series': [{'name': key, 'type': 'bar', 'barMaxWidth': 24, 'itemStyle': {'borderRadius': [4, 4, 0, 0]},
                                        'data': vals[::10]} for key, vals in acc.items()]}, 'source': 'demo.py · 每 10 轮取一个样本'},
            ]
        patch['detail'] = detail
        result = publish(folder, patch)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', nargs='?', type=Path, default=ROOT / 'out/demo')
    args = parser.parse_args()
    print(generate(args.folder)['html'])
