import re, sys, json
src = open(sys.argv[1]).read()
i = src.index('export const models')
body = src[src.index('{', i):]
body = re.sub(r'/\*.*?\*/', '', body, flags=re.S)
body = re.sub(r'//[^\n]*', '', body)
tok = re.compile(r'([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(variants\(\s*\{|family\(\s*\{|\{)|(\{)|(\})')
path, stack, leaves = [], [], []   # stack entries: ('obj', name) | ('var', name) | ('anon',)
for m in tok.finditer(body):
    if m.group(1):
        kind = 'var' if m.group(2).startswith('variants') else 'obj'
        if stack and stack[-1][0] == 'var':
            stack.append(('anon',)); continue      # object literal inside variants (inline model def)
        path.append(m.group(1)); stack.append((kind, m.group(1)))
        if kind == 'var':
            # variant keys = identifiers followed by ':' at depth 1 inside this block
            j = m.end(); d = 1; keys = []; k = j
            while d and k < len(body):
                c = body[k]
                if c == '{': d += 1
                elif c == '}': d -= 1
                elif d == 1:
                    mm = re.match(r'([A-Z][A-Z0-9_]*)\s*:', body[k:])
                    if mm and (body[k-1] in ' \n\t,{'):
                        keys.append(mm.group(1)); k += mm.end() - 1
                k += 1
            leaves.append(('.'.join(path), keys))
    elif m.group(3):
        stack.append(('anon',))
    else:
        if not stack: break
        t = stack.pop()
        if t[0] != 'anon': path.pop()
json.dump(leaves, open(sys.argv[2], 'w'), indent=0)
from collections import Counter
c = Counter(p.split('.')[0] for p, _ in leaves)
print(len(leaves), 'leaves', sum(len(k) for _, k in leaves), 'variants'); print(dict(c))
