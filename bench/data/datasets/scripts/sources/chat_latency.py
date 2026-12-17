import os
from common import *

# Written for this benchmark (C1). Latency only, no quality scoring. Short, single-turn,
# everyday English requests; no maths, no code, no tools, no personal data.
PROMPTS = [
    "Hi! How are you today?",
    "What is a good name for a grey cat?",
    "Give me three ideas for a quick weekday dinner.",
    "How do I politely decline a meeting invitation?",
    "What should I pack for a weekend trip to the mountains?",
    "Explain what a rainbow is in two sentences.",
    "Suggest a short caption for a beach photo.",
    "What is the difference between weather and climate?",
    "Can you recommend a hobby I can start at home?",
    "Write a one-line birthday wish for my brother.",
    "How long should I boil an egg for a soft yolk?",
    "What are some tips for falling asleep faster?",
    "Tell me a fun fact about octopuses.",
    "How can I keep my houseplants alive while on holiday?",
    "What is a polite way to ask a neighbour to turn the music down?",
    "Give me a short motivational quote for Monday morning.",
    "Why is the sky blue?",
    "What are three things to do on a rainy Sunday?",
    "How do I make my morning routine less stressful?",
    "Suggest a title for a short story about a lost key.",
    "What is the best way to learn new vocabulary in a foreign language?",
    "Write a two-sentence thank-you note to a teacher.",
    "How do I remove a coffee stain from a cotton shirt?",
    "What should I consider when choosing running shoes?",
    "Describe autumn in one sentence.",
    "What are some easy stretches for people who sit all day?",
    "How can I save a little money on groceries each week?",
    "Recommend a board game for a family with young children.",
    "What is a simple way to start journaling?",
    "Say goodbye to me in a cheerful way.",
]


def build():
    key = "chat-latency"
    recs, items = [], []
    for i, p in enumerate(PROMPTS):
        rid = "chat-%02d" % (i + 1)
        rec = {"id": rid, "prompt": p}
        recs.append(rec)
        items.append(text_item(rid, rec, prompt=p, words=len(p.split())))
    write_jsonl(os.path.join(raw_dir(key), "items.jsonl"), recs)
    return base_manifest(
        key, "Short chat prompts for latency (ours)",
        {"origin": "written for this benchmark, embedded in scripts/sources/chat_latency.py"},
        {"spdx": "LicenseRef-RNE-bench-own", "note": "written by the benchmark authors; no third-party content"},
        "Chat latency prompts written by the RNE benchmark authors.",
        "All 30 prompts, in authored order; prompt text is included in the manifest because it is ours.",
        len(PROMPTS), len(PROMPTS), items=items)
