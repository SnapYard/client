// scripts/check-recipes.py, which a maintainer runs on the Python of a pull request before Blender does.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url)),
  python = spawnSync('python3', ['--version']).status === 0,
  check = (copy: string) =>
    spawnSync('python3', ['-I', join(root, 'scripts/check-recipes.py'), copy], { encoding: 'utf8' })

test('a recipe that reaches outside is pointed at, and one that only makes shapes is not', t => {
  if (!python) return t.skip('there is no Python here')
  assert.equal(check(root).status, 0, 'against itself nothing is new')
  const copy = mkdtempSync(join(tmpdir(), 'snapyard-recipes-')),
    says = (text: string, name = 'parts_new.py') => {
      const at = join(copy, 'blender', name)
      writeFileSync(at, text)
      const { status, stdout } = check(copy)
      rmSync(at)
      return status ? stdout : ''
    }
  try {
    mkdirSync(join(copy, 'blender'))
    writeFileSync(join(copy, 'blender/kit.py'), '')
    assert.equal(
      says(
        "import math\nimport numpy as np\nfrom kit import *\ndef cone(m, d, D):\n    m.box(0, d['w'], 0, 1, 0, math.pi)\n",
      ),
      '',
    )
    for (const [text, why] of [
      ['import subprocess', /parts_new\.py:1: imports subprocess/],
      ['from os import system', /imports os/],
      ['import urllib.request', /imports urllib\.request/],
      ['import bpy', /imports bpy/],
      ["x = open('/etc/passwd')", /uses open/],
      ["getattr(m, 'o' + 's')", /uses getattr/],
      ['import random\nrandom._os.system("ls")', /:2: uses \._os/],
      ['().__class__.__base__.__subclasses__()', /uses \.__class__/],
      ["__import__('os')", /uses __import__/],
      ["import numpy as np\nnp.fromfile('x')", /uses \.fromfile/],
      ['def (', /cannot be read as Python/],
    ] as [string, RegExp][])
      assert.match(says(text), why, text)
    assert.match(says('pi = 3', 'math.py'), /takes the place of the module math/)
    symlinkSync(join(root, 'blender/kit.py'), join(copy, 'blender/parts_link.py'))
    assert.match(says(''), /parts_link\.py: is a link/)
  } finally {
    rmSync(copy, { recursive: true })
  }
})
