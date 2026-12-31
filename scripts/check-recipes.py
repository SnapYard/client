"""Points at what a recipe has no business doing, in a pull request's Python, before Blender runs it on your computer.

    python3 -I scripts/check-recipes.py <a copy of the pull request>

Run it from your own copy of main: it compares the two, and prints each line of the other's blender/ that reaches outside and is
not in yours. It reads that code and never runs it. It finds the plain ways and not every way, so it does not replace reading.
"""
import ast, os, sys

# What recipes use. The files beside them count too.
MODULES = {'bmesh', 'collections', 'functools', 'itertools', 'math', 'mathutils', 'numpy', 'random'}
NAMES = {'open', 'exec', 'eval', 'compile', 'input', 'breakpoint', 'globals', 'locals', 'vars', 'getattr', 'setattr', 'delattr'}
# Parts of what they may use that read or write files, or lead to the computer.
PARTS = {'os', 'sys', 'io', 'subprocess', 'builtins', 'codecs', 'ctypes', 'ctypeslib', 'app', 'libraries', 'texts', 'wm', 'script',
         'handlers', 'timers', 'filepath', 'filepath_raw', 'load', 'save', 'savez', 'loadtxt', 'savetxt', 'genfromtxt', 'fromfile',
         'tofile', 'memmap', 'dump', 'dumps', 'load_library'}
PLAIN = {'__init__', '__name__'}

def findings(text, beside):
    """Every line that reaches outside, as (number, why, line)."""
    lines, out = text.split('\n'), []
    try:
        tree = ast.parse(text)
    except (SyntaxError, ValueError) as e:
        return [(getattr(e, 'lineno', 0) or 0, 'cannot be read as Python', '')]
    for n in ast.walk(tree):
        why = None
        if isinstance(n, (ast.Import, ast.ImportFrom)):
            if isinstance(n, ast.Import): names = [a.name for a in n.names]
            else: names = [n.module or '.'] + [a.name for a in n.names if a.name.split('.')[0] in PARTS | NAMES or a.name.startswith('_')]
            bad = [m for m in names if m.split('.')[0] not in MODULES | beside or m in PARTS]
            if bad: why = 'imports ' + ', '.join(bad)
        elif isinstance(n, ast.Name) and (n.id in NAMES or n.id.startswith('__') and n.id not in PLAIN): why = 'uses ' + n.id
        elif isinstance(n, ast.Attribute) and (n.attr in PARTS or n.attr.startswith('_') and n.attr not in PLAIN): why = 'uses .' + n.attr
        if why: out.append((n.lineno, why, lines[n.lineno - 1].strip()))
    return sorted(set(out))

def python(folder):
    """The Python files of a folder and of those in it, by their names from there. A link is not followed, and is named."""
    out = {}
    for at, folders, files in os.walk(folder):
        for f in files:
            p = os.path.join(at, f)
            if f.endswith('.py'): out[os.path.relpath(p, folder)] = None if os.path.islink(p) else open(p, encoding='utf-8', errors='replace').read()
    return out

def new(mine, theirs):
    """What theirs has that mine has not. A line that only moved is not new."""
    out = []
    for f, text in sorted(theirs.items()):
        if text is None:
            out.append(f'{f}: is a link'); continue
        # A file with the name of a module takes its place for all the others.
        name = f[:-3]
        if f not in mine and (name in sys.stdlib_module_names or name in MODULES | {'bpy'}): out.append(f'{f}: takes the place of the module {name}')
        # Only our own files count as known here. A new one is looked at itself.
        beside = {g[:-3] for g in theirs} - (sys.stdlib_module_names | {'bpy'})
        had = {(why, line) for _, why, line in findings(mine.get(f) or '', beside)}
        out += [f'{f}:{n}: {why}: {line[:160]!r}' for n, why, line in findings(text, beside) if (why, line) not in had]
    return out

if __name__ == '__main__':
    if len(sys.argv) != 2 or not os.path.isdir(os.path.join(sys.argv[1], 'blender')):
        sys.exit('Use: python3 -I scripts/check-recipes.py <a copy of the pull request>')
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'blender')
    said = new(python(here), python(os.path.join(sys.argv[1], 'blender')))
    print('\n'.join(said) or 'Nothing new here reaches outside in a plain way. Read the change all the same.')
    sys.exit(1 if said else 0)
