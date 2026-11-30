"""Produce a Chinese reading edition offline, from export-chinese JSON only."""

import argparse
import json
import re
from pathlib import Path

import ctranslate2
import sentencepiece
from opencc import OpenCC


TERMS = {
    "admissible heuristic": "可采纳启发函数",
    "adversarial search": "对抗搜索",
    "artificial intelligence": "人工智能",
    "backtracking search": "回溯搜索",
    "Bayesian network": "贝叶斯网络",
    "Bayesian networks": "贝叶斯网络",
    "binary search tree": "二叉搜索树",
    "breadth-first search": "广度优先搜索",
    "breadth first search": "广度优先搜索",
    "conditional probability": "条件概率",
    "constraint satisfaction problem": "约束满足问题",
    "constraint satisfaction problems": "约束满足问题",
    "cross-validation": "交叉验证",
    "data structure": "数据结构",
    "data structures": "数据结构",
    "decision tree": "决策树",
    "depth-first search": "深度优先搜索",
    "depth first search": "深度优先搜索",
    "distributed system": "分布式系统",
    "distributed systems": "分布式系统",
    "explored set": "已探索节点集合",
    "first-order logic": "一阶逻辑",
    "forward chaining": "前向链推理",
    "frontier": "搜索前沿",
    "genetic algorithm": "遗传算法",
    "greedy best-first search": "贪心最佳优先搜索",
    "hash table": "散列表",
    "heuristic function": "启发函数",
    "hill climbing": "爬山法",
    "informed search": "有信息搜索",
    "iterative deepening": "迭代加深",
    "knowledge base": "知识库",
    "linear regression": "线性回归",
    "local search": "局部搜索",
    "machine learning": "机器学习",
    "Markov decision process": "马尔可夫决策过程",
    "Monte Carlo": "蒙特卡洛",
    "neural network": "神经网络",
    "overfitting": "过拟合",
    "packet switching": "分组交换",
    "partially observable": "部分可观测",
    "policy iteration": "策略迭代",
    "priority queue": "优先队列",
    "propositional logic": "命题逻辑",
    "random forest": "随机森林",
    "rational agent": "理性智能体",
    "ray tracing": "光线追踪",
    "reinforcement learning": "强化学习",
    "routing table": "路由表",
    "search problem": "搜索问题",
    "search tree": "搜索树",
    "simulated annealing": "模拟退火",
    "state space": "状态空间",
    "supervised learning": "监督学习",
    "uniform-cost search": "一致代价搜索",
    "uninformed search": "无信息搜索",
    "unsupervised learning": "无监督学习",
    "value iteration": "值迭代",
}

TERMS = {name.lower(): translation for name, translation in TERMS.items()}
TERM_PATTERN = r"\b(?:" + "|".join(re.escape(term) for term in sorted(TERMS, key=len, reverse=True)) + r")\b"
SOFTWARE = r"\b(?:pandas|numpy|scipy|scikit-learn|seaborn|matplotlib|jupyter|pytorch|tensorflow|python|javascript|github|java|linux)\b"
TOKEN = re.compile(
    r"https?://[^\s<>]+|[\w.+-]+@[\w.-]+\.[A-Za-z]+|"
    r"\b(?:[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+|[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*|[A-Z][a-z]+[A-Z][A-Za-z0-9]*|[A-Z]{2,}[A-Z0-9]*|"
    r"[A-Za-z_][A-Za-z0-9_]*(?=\(\))|[A-Za-z0-9_-]+\.[a-z]{1,5}(?=\b|$)|\d+(?:[.,]\d+)*)\b|"
    r"(?:^|(?<=\s))--?[a-zA-Z][\w-]*\b|(?i:" + SOFTWARE + "|" + TERM_PATTERN + ")",
)
MARKER = re.compile(r"\[\s*XQ\s*(\d+)\s*\]", re.I)
SENTENCES = re.compile(r"(?<=[.!?])\s+(?=[A-Z\[\"'])")
CHINESE = re.compile(r"[\u3400-\u9fff]")


def translatable(text):
    alpha = sum(c.isascii() and c.isalpha() for c in text)
    return alpha >= 3 and alpha > len(CHINESE.findall(text)) * 2


def split_text(text, width=400):
    for sentence in SENTENCES.split(re.sub(r"\s+", " ", text.strip())):
        while len(sentence) > width:
            end = sentence.rfind(" ", 0, width)
            if end < 1:
                break
            yield sentence[:end]
            sentence = sentence[end + 1:]
        if sentence:
            yield sentence


def mask(text):
    protected = []

    def replace(match):
        token = match.group()
        protected.append(token)
        return f"[XQ{len(protected) - 1}]"

    return TOKEN.sub(replace, text), protected


class OfflineTranslator:
    def __init__(self, weights, sentencepieces, device, threads):
        self.source = sentencepiece.SentencePieceProcessor(model_file=str(sentencepieces / "source.spm"))
        self.target = sentencepiece.SentencePieceProcessor(model_file=str(sentencepieces / "target.spm"))
        self.model = ctranslate2.Translator(str(weights), device=device, compute_type="int8",
                                            inter_threads=2 if device == "cpu" else 1, intra_threads=threads)
        self.simplify = OpenCC("t2s")
        self.cache = {}

    def populate(self, texts, beam):
        pending = sorted(set(texts).difference(self.cache), key=len)
        for start in range(0, len(pending), 384):
            batch = pending[start:start + 384]
            tokens = [[">>cmn_Hans<<", *self.source.encode(text, out_type=str), "</s>"] for text in batch]
            translations = self.model.translate_batch(tokens, beam_size=beam, max_batch_size=1600, batch_type="tokens",
                                                      max_decoding_length=256, no_repeat_ngram_size=5)
            self.cache.update({text: self.simplify.convert(self.target.decode(result.hypotheses[0])).strip()
                               for text, result in zip(batch, translations)})

    def chapter(self, chapter, beam):
        input_texts = [chapter["title"], *(text for doc in chapter["documents"] for text in doc["text"])]
        sentences = {text: [mask(part) for part in split_text(text)] for text in input_texts}
        self.populate((masked for parts in sentences.values() for masked, _ in parts
                       if translatable(MARKER.sub("", masked))), beam)

        def inspect(masked, protected):
            translation = self.cache.get(masked, "")
            keys = [int(tag) for tag in MARKER.findall(translation)]
            if keys != list(range(len(protected))) or (translation and not CHINESE.search(translation)):
                return None
            return translation or None

        retries = [fragment.strip() for parts in sentences.values() for masked, protected in parts
                   if not inspect(masked, protected) for fragment in MARKER.split(masked)[::2]
                   if translatable(fragment)]
        self.populate(retries, beam)
        introduced = set()

        def local_term(raw, known):
            term = TERMS.get(raw.lower())
            if not term:
                return raw
            if term in known:
                return term
            known.add(term)
            return f"{term}（{raw}）"

        def render(text, known):
            pieces = []
            for masked, protected in sentences[text]:
                translation = inspect(masked, protected)
                if translation:
                    pieces.append(MARKER.sub(lambda tag: local_term(protected[int(tag.group(1))], known), translation))
                    continue
                fragments = MARKER.split(masked)
                rebuilt = []
                for index, fragment in enumerate(fragments):
                    if index % 2:
                        rebuilt.append(local_term(protected[int(fragment)], known))
                    else:
                        clean = fragment.strip()
                        output = self.cache.get(clean, "")
                        rebuilt.append(output if CHINESE.search(output) else fragment)
                pieces.append("".join(rebuilt))
            result = " ".join(pieces).strip()
            return result if CHINESE.search(result) and result != text.strip() else None

        return {
            "path": chapter["path"], "fingerprint": chapter["fingerprint"],
            "title": render(chapter["title"], set()),
            "documents": [[render(text, introduced) for text in doc["text"]] for doc in chapter["documents"]],
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("weights", type=Path)
    parser.add_argument("sentencepieces", type=Path)
    parser.add_argument("sources", nargs="+")
    parser.add_argument("--device", choices=["cpu", "cuda"], default="cpu")
    parser.add_argument("--threads", type=int, default=8)
    parser.add_argument("--beam", type=int, default=3)
    parser.add_argument("--reuse", action="store_true", help="Reuse matching chapter outputs")
    args = parser.parse_args()
    translator = OfflineTranslator(args.weights, args.sentencepieces, args.device, args.threads)
    for source in args.sources:
        entry = json.loads((args.directory / f"{source}.input.json").read_text(encoding="utf-8"))
        destination = args.directory / f"{source}.output.json"
        temporary = destination.with_suffix(".tmp")
        previous = {}
        if args.reuse and destination.exists():
            existing = json.loads(destination.read_text(encoding="utf-8"))
            if all(existing[key] == entry[key] for key in ("id", "revision", "processor")):
                previous = {(chapter["path"], chapter["fingerprint"]): chapter for chapter in existing["chapters"]}
        done = []
        for index, chapter in enumerate(entry["chapters"], start=1):
            done.append(previous.get((chapter["path"], chapter["fingerprint"])) or translator.chapter(chapter, args.beam))
            if index == 1 or index == len(entry["chapters"]) or index % 10 == 0:
                print(f"{source} {index}/{len(entry['chapters'])}", flush=True)
                temporary.write_text(json.dumps({**entry, "chapters": done}, ensure_ascii=False), encoding="utf-8")
                temporary.replace(destination)
        translator.cache.clear()


if __name__ == "__main__":
    main()
