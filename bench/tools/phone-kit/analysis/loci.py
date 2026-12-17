#!/usr/bin/env python3
"""Drive the Loci app (com.mwaldman.loci-ai) on the cabled iPhone through `argent run` and time one answer.

Loci is a closed App Store app, so there is no adapter: the timing comes from polling the accessibility
tree (one `describe` takes about 0.2 s from the shell). Usage:

  loci.py tree                      compact tree of the current screen (keyboard keys dropped)
  loci.py tap <identifier|label>    tap the centre of the first element whose id or label matches
  loci.py ask <out.json> <prompt>   new chat, type the prompt, send, poll until the answer ends
          [--apple]                 pick "Use Apple Foundation" in the new chat first
          [--keep-chat]             do not open a new chat
"""
import json, os, re, subprocess, sys, time

UDID = os.environ["LOCI_UDID"]  # UDID of the iPhone
ARGENT = os.path.expanduser("~/.nvm/versions/node/v20.20.2/bin/argent")
ENV = dict(os.environ, PATH=os.path.dirname(ARGENT) + ":" + os.environ["PATH"])
FRAME = re.compile(r'\s+\(([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+)\)$')
# Labels are printed unescaped, so an answer that contains quotes (or a line break) must not break the parse:
# the label is matched lazily up to the first tail that can only be ` value="…"`, ` id="…"`, flags and the frame.
LINE = re.compile(r'^(\s*)(\w+)(?: "(.*?)")??(?: value="(.*?)")?(?: id="([^"]*)")?((?: \[\w+\])*)$', re.S)


def tool(name, **args):
    args.setdefault("udid", UDID)
    p = subprocess.run([ARGENT, "run", name, "--json", "--args", json.dumps(args)], capture_output=True, text=True, env=ENV)
    if p.returncode != 0:
        raise RuntimeError(f"{name}: {p.stderr.strip() or p.stdout.strip()}")
    try:
        return json.loads(p.stdout)
    except ValueError:
        return {"raw": p.stdout}


def elements():
    """[(depth, role, label, value, id, flags, x, y, w, h)] for the current screen."""
    r = tool("describe")
    desc = r.get("description") or r.get("result", {}).get("description") or json.dumps(r)
    out, buf = [], ""
    for ln in desc.split("\n"):
        buf = buf + "\n" + ln if buf else ln
        fm = FRAME.search(buf)
        if not fm:
            continue  # a label with a line break: keep joining until the frame closes the element
        m = LINE.match(buf[:fm.start()])
        if m:
            ind, role, label, value, ident, flags = m.groups()
            x, y, w, h = fm.groups()
            out.append((len(ind) // 2, role, label or "", value or "", ident or "", flags.strip(), float(x), float(y), float(w), float(h)))
        buf = ""
    return out


def find(els, key):
    for e in els:
        if e[4] == key or e[2] == key:
            return e
    for e in els:
        if key.lower() in e[2].lower():
            return e
    return None


def tap(e):
    return tool("gesture-tap", x=round(e[6] + e[8] / 2, 4), y=round(e[7] + e[9] / 2, 4))


def answer_text(els):
    """Leaf texts of the last assistant message that are in the tree (the visible part)."""
    idx = [i for i, e in enumerate(els) if e[4] == "chatAssistantMessage"]
    if not idx:
        return []
    i0, d0 = idx[-1], els[idx[-1]][0]
    leaves = []
    for j in range(i0 + 1, len(els)):
        e = els[j]
        if e[0] <= d0:
            break
        nxt = els[j + 1] if j + 1 < len(els) else None
        if e[1] == "AXStaticText" and not (nxt and nxt[0] > e[0]):
            leaves.append(e[2])
    return leaves


def merge(acc, page):
    """Append `page` to `acc` using the longest suffix/prefix overlap (pages come from small scroll steps)."""
    for k in range(min(len(acc), len(page)), 0, -1):
        if acc[-k:] == page[:k]:
            return acc + page[k:], k
    return acc + page, 0


def collect(max_pages=60):
    """Scroll the transcript to the top, then down in small steps, merging the answer's leaf texts."""
    for _ in range(12):
        tool("gesture-swipe", fromX=0.5, fromY=0.25, toX=0.5, toY=0.8, durationMs=200)
    time.sleep(1.0)
    acc, gaps, still = answer_text(elements()), 0, 0
    for _ in range(max_pages):
        tool("gesture-swipe", fromX=0.5, fromY=0.62, toX=0.5, toY=0.38, durationMs=400, momentum=False)
        time.sleep(0.5)
        page = answer_text(elements())
        new, k = merge(acc, page)
        if len(new) == len(acc):
            still += 1
            if still >= 2:
                break
        else:
            still = 0
            gaps += 0 if k else 1
        acc = new
    return acc, gaps


def compact(els):
    for e in els:
        if e[1] == "Key" or "scroll bar" in e[2]:
            continue
        print(f'{"  " * e[0]}{e[1]} "{e[2][:90]}"' + (f' v="{e[3][:300]}"' if e[3] else "") + (f" #{e[4]}" if e[4] else "") +
              (f" {e[5]}" if e[5] else "") + f"  ({e[6]:.3f},{e[7]:.3f},{e[8]:.3f},{e[9]:.3f})")


def dismiss():
    """Close the popups Loci shows between chats (review prompt, first-chat tour)."""
    for _ in range(3):
        els = elements()
        hit = next((e for e in els if e[2] == "Not now" or e[4] == "firstChatTour.skip"), None)
        if not hit:
            return
        tap(hit)
        time.sleep(1.5)


def ask(out, prompt, apple=False, keep=False, max_s=300):
    dismiss()
    if not keep:
        tap(find(elements(), "newChatButton"))
        time.sleep(1.5)
    els = elements()
    if apple and find(els, "modelSetup.readyFallback"):
        tap(find(els, "modelSetup.readyFallback"))
        time.sleep(1.5)
        els = elements()
    if apple and "Apple Foundation" not in find(els, "modelPickerPill")[2]:  # once Gemma is installed: pick it in the sheet
        tap(find(els, "modelPickerPill"))
        time.sleep(1.5)
        sheet = elements()
        row = next(e for e in sheet if e[2] == "Apple Foundation")
        tap(min((e for e in sheet if e[1] == "AXButton" and e[2] == "Use"), key=lambda e: abs(e[7] - row[7])))
        time.sleep(1.5)
        els = elements()
        if find(els, "Done") and not find(els, "chatComposerTextField"):
            tap(find(els, "Done"))
            time.sleep(1.5)
            els = elements()
    model = find(els, "modelPickerPill")[2]
    if apple != ("Apple Foundation" in model):
        raise RuntimeError(f"wrong model selected: {model!r}")
    field = find(els, "chatComposerTextField")
    if field[3]:
        raise RuntimeError(f"composer is not empty: {field[3]!r}")
    tap(field)
    time.sleep(0.8)
    tool("keyboard", text=prompt)
    time.sleep(0.5)
    els = elements()
    send = find(els, "chatComposerSendButton")
    if send[2] != "Send message" or "disabled" in send[5]:
        raise RuntimeError(f"send button not ready: {send[2]!r} {send[5]}")
    typed = find(els, "chatComposerTextField")[3]
    if typed != prompt[:len(typed)] or len(typed) < min(len(prompt), 500):  # describe cuts a value at about 512 characters
        raise RuntimeError(f"typed text differs from the prompt: {typed!r}")
    # The tap runs in its own process so polling starts while the tap call is still returning
    # (the call takes about 0.65 s, the touch lands about 0.1 s into it; `timestampMs` is the touch time).
    t_before = time.time()
    tp = subprocess.Popen([ARGENT, "run", "gesture-tap", "--json", "--args", json.dumps(
        {"udid": UDID, "x": round(send[6] + send[8] / 2, 4), "y": round(send[7] + send[9] / 2, 4)})],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=ENV)
    time.sleep(0.12)
    t_after = time.time()
    samples, first, end, prev = [], None, None, t_after
    while time.time() - t_after < max_s:
        q0 = time.time()
        els = elements()
        q1 = time.time()
        labels = " ".join(e[2] for e in els)
        thinking = any(e[2] == "Thinking" for e in els)
        generating = "Stop generating" in labels
        leaves = [] if thinking else answer_text(els)
        chars = sum(len(s) for s in leaves)
        samples.append({"q0": q0, "q1": q1, "thinking": thinking, "generating": generating, "visibleChars": chars})
        if first is None and chars > 0:
            first = {"after": prev, "before": q1}
        if not generating and (first or len(samples) > 15):
            end = {"after": prev, "before": q1}
            break
        prev = q0
    try:
        r = json.loads(tp.communicate(timeout=20)[0])
    except Exception as ex:
        r = {"error": repr(ex)}
    res = {"schema": "loci-ui-timing/2", "udid": UDID, "model": model, "prompt": prompt, "typed": typed, "apple": apple,
           "tap": {"hostBefore": t_before, "hostAfter": t_after, "toolResult": r}, "firstText": first, "end": end,
           "samples": samples, "visibleLeavesAtEnd": answer_text(els)}
    if first and end:
        time.sleep(1.0)
        leaves, gaps = collect()
        stats = []  # with "Show response stats" on, the message ends with e.g. "0.68 Wh", "·", "6.1s", "·", "295 tok"
        while leaves and re.match(r"^(·|[\d.,]+ ?(Wh|mWh|s|tok|tok/s))$", leaves[-1]):
            stats.insert(0, leaves.pop())
        res["appStats"] = [x for x in stats if x != "·"]
        text = " ".join(leaves)
        res.update({"answerLeaves": leaves, "mergeGaps": gaps, "answerChars": len(text), "answerWords": len(text.split())})
    json.dump(res, open(out, "w"), indent=1)
    if first and end:
        t0 = r.get("timestampMs", (t_before + t_after) * 500) / 1000
        f = (first["after"] + first["before"]) / 2
        e = (end["after"] + end["before"]) / 2
        print(f"model={model!r} tapCall={t_after - t_before:.2f}s ttft={f - t0:.2f}s (+-{(first['before'] - first['after']) / 2 + (t_after - t_before) / 2:.2f}) "
              f"gen={e - f:.2f}s (+-{(end['before'] - end['after']) / 2 + (first['before'] - first['after']) / 2:.2f}) samples={len(samples)} "
              f"words={res['answerWords']} chars={res['answerChars']} gaps={res['mergeGaps']} wps={res['answerWords'] / max(e - f, 0.05):.1f} e2e={e - t0:.2f}s app={res['appStats']}")
    else:
        print("no answer detected", first, end, len(samples))


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "tree":
        compact(elements())
    elif cmd == "tap":
        e = find(elements(), sys.argv[2])
        print(e and (e[1], e[2][:60], e[4]), tap(e) and "tapped")
    elif cmd == "collect":
        leaves, gaps = collect()
        print(gaps, len(" ".join(leaves).split()), leaves)
    elif cmd == "batch":  # batch <outdir> <tag> [--apple] : the 30 chat-latency prompts, one new chat each
        outdir, tag = sys.argv[2], sys.argv[3]
        os.makedirs(outdir, exist_ok=True)
        items = json.load(open("bench/data/datasets/manifests/chat-latency.json"))["items"]
        for it in items:
            out = os.path.join(outdir, f"{tag}-{it['id']}.json")
            if os.path.exists(out):
                continue
            print(it["id"], end=" ", flush=True)
            try:
                ask(out, " ".join(it["prompt"].split()), apple="--apple" in sys.argv)
            except Exception as ex:  # keep going, the run log shows the gap
                print("FAILED", repr(ex)[:300], flush=True)
            time.sleep(5)
    elif cmd == "ask":
        ask(sys.argv[2], sys.argv[3], apple="--apple" in sys.argv, keep="--keep-chat" in sys.argv)
