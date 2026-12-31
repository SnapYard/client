import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { gather, installCommands, keyCommands, projectOf, seal, tokenCommands, wayCommands } from '../relay/aws/bot.ts'
import { applicationOf, isDomain, passwordOf, updateCommands } from '../relay/aws/guard.ts'
import { listed, plainEnv } from '../relay/aws/site.ts'
import { noVideoCommands, sealHook, videoCommands } from '../relay/aws/videos.ts'
import { APP, TOKEN } from './discord/pretend.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

/** A folder that stands for the server's disk, and commands that only write down that they were called. */
function server(t: TestContext) {
  const top = mkdtempSync(join(tmpdir(), 'snapyard-')),
    bin = join(top, 'bin')
  t.after(() => rmSync(top, { recursive: true }))
  for (const d of ['bin', 'etc/systemd/system']) mkdirSync(join(top, d), { recursive: true })
  const put = (name: string, text: string) => {
    writeFileSync(join(bin, name), `#!/bin/bash\n${text}\n`)
    chmodSync(join(bin, name), 0o755)
  }
  put('systemctl', `echo "$*" >> ${top}/calls`)
  put('journalctl', 'echo Connected to Discord')
  return {
    top,
    put,
    run: (command: string, args: string[]) => {
      try {
        return execFileSync(command, args, {
          encoding: 'utf8',
          env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, SNAPYARD_TOP: top, SNAPYARD_WAIT: '1' },
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      } catch (e) {
        return `FAILED ${(e as { stdout: string }).stdout}`
      }
    },
    calls: () => (existsSync(join(top, 'calls')) ? readFileSync(join(top, 'calls'), 'utf8') : ''),
  }
}

test('a release has what the bot needs to run and nothing of the tool that manages a server', t => {
  const { top } = server(t),
    out = join(top, 'release')
  mkdirSync(out)
  gather(ROOT, out)
  const files = readdirSync(out, { recursive: true }).map(String)
  assert.ok(files.includes('discord/bot.ts') && files.includes('islands/island.json'))
  assert.ok(!files.some(f => /manage|layout|destinations/.test(f)), files.join())
  // It finds everything that it asks for, and says what is missing: its token.
  assert.throws(
    () =>
      execFileSync(process.execPath, ['discord/bot.ts'], { cwd: out, env: { PATH: process.env.PATH }, stdio: 'pipe' }),
    e =>
      /Set DISCORD_TOKEN_FILE/.test(String((e as { stderr: Buffer }).stderr)) &&
      (e as { status: number }).status === 78,
  )
  const games = execFileSync(
    process.execPath,
    ['-e', "import('./discord/islands.ts').then(m => console.log(m.readGames().length))"],
    { cwd: out, encoding: 'utf8' },
  )
  assert.equal(Number(games), readdirSync(join(ROOT, 'islands')).filter(f => f.endsWith('.json')).length)
})
test('a token goes to the server locked, and ends up where only root reads it', t => {
  const { top, run } = server(t),
    key = join(top, 'key'),
    file = join(top, 'etc/snapyard/discord-token'),
    sh = (commands: string[]) => run('bash', ['-c', commands.join('\n')]),
    open = sh(keyCommands(key)).trim()
  assert.equal(statSync(key).mode & 0o777, 0o600)
  const commands = tokenCommands(seal(TOKEN, open), key, file)
  assert.ok(!commands.join().includes(TOKEN) && !commands.join().includes(Buffer.from(TOKEN).toString('base64')))
  const said = sh(commands)
  assert.match(said, /in place/)
  assert.ok(!said.includes(TOKEN))
  assert.equal(readFileSync(file, 'utf8'), TOKEN)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.ok(!existsSync(key), 'the key opens one token and no more')
  assert.match(sh(commands), /^FAILED/)
  assert.equal(readFileSync(file, 'utf8'), TOKEN, 'and a failure leaves the one that is there')
  assert.throws(() => seal('nonsense', open), /does not look like/)
  assert.throws(() => seal(TOKEN, 'nonsense'), /key/)
})
test('installing starts the bot and never touches the relay, and a bot that does not start is put back', t => {
  const { top, put, run, calls } = server(t),
    release = (name: string) => {
      const out = join(top, 'opt/snapyard/bot/releases', name)
      mkdirSync(out, { recursive: true })
      gather(ROOT, out)
      return run('bash', [join(out, 'install-bot.sh'), 'example.org'])
    }
  assert.match(release('none'), /^FAILED [^]*does not know the bot's application[^]*SNAPYARD_DISCORD_APP/)
  assert.ok(!existsSync(join(top, 'opt/snapyard/bot/current')) && !calls(), 'and the bot that runs is left as it is')
  writeFileSync(join(top, 'etc/snapyard/activity'), `DISCORD_APP=${APP}\nDISCORD_KEY=${'a'.repeat(64)}\n`)
  assert.match(release('one'), /starts once its token is there/)
  assert.doesNotMatch(calls(), /restart/)
  const videos = join(top, 'etc/snapyard/discord-videos')
  assert.deepEqual([statSync(videos).size, statSync(videos).mode & 0o777], [0, 0o600], 'the service finds its file')
  writeFileSync(videos, 'address')
  writeFileSync(join(top, 'etc/snapyard/discord-token'), TOKEN)
  assert.match(release('two'), /running from .*two/)
  assert.match(readFileSync(join(top, 'etc/snapyard/discord-env'), 'utf8'), /^SNAPYARD_SITE=https:\/\/example\.org\n$/)
  assert.equal(readFileSync(videos, 'utf8'), 'address', 'and what is in it stays')
  put('journalctl', 'echo Stopped')
  // As if the release that works had a service of its own, and the restart itself were refused as well.
  const unit = join(top, 'etc/systemd/system/snapyard-discord.service'),
    twos = join(top, 'opt/snapyard/bot/releases/two/snapyard-discord.service')
  writeFileSync(twos, `${readFileSync(twos, 'utf8')}# two\n`)
  put('systemctl', `echo "$*" >> ${top}/calls; [ "$1" != restart ]`)
  const said = release('three')
  assert.match(said, /^FAILED [^]*did not start[^]*Went back to .*two/)
  assert.match(readFileSync(unit, 'utf8'), /# two\n$/, 'with the service that it had')
  assert.match(calls(), /daemon-reload\nrestart snapyard-discord\n$/, 'which is read and started again')
  assert.ok(
    !calls()
      .split('\n')
      .some(l => /relay|caddy/.test(l)),
    calls(),
  )
  assert.match(run('bash', [join(top, 'opt/snapyard/bot/releases/two/install-bot.sh'), 'bad;domain']), /Not a domain/)
})
test('what the server is asked to do names no token and no part of the relay', () => {
  const all = installCommands('bucket', 'bot-1', 'example.org').join('\n')
  assert.doesNotMatch(all, /snapyard\/releases|relay|token/)
  const unit = readFileSync(join(ROOT, 'relay/aws/server/snapyard-discord.service'), 'utf8')
  for (const w of [
    'DynamicUser=yes',
    'LoadCredential=',
    'NoNewPrivileges=yes',
    'MemoryMax=',
    'RestartPreventExitStatus=78',
    'EnvironmentFile=-/etc/snapyard/activity\n',
  ])
    assert.ok(unit.includes(w), w)
})
test('the address for videos goes there locked as well, with the channel, and can be taken away', t => {
  const { top, run, calls } = server(t),
    key = join(top, 'key'),
    file = join(top, 'etc/snapyard/discord-videos'),
    env = `${file}-env`,
    secret = 'z'.repeat(68),
    text = `https://discord.com/api/webhooks/600000000000000001/${secret} 700000000000000001`,
    channel = `UC${'x'.repeat(22)}`,
    sh = (commands: string[]) => run('bash', ['-c', commands.join('\n')]),
    open = sh(keyCommands(key)).trim(),
    commands = videoCommands(sealHook(`${text}\n`, open), channel, key, file, env)
  assert.ok(!commands.join().includes(secret) && !commands.join().includes(Buffer.from(text).toString('base64')))
  const said = sh(commands)
  assert.ok(/started again/.test(said) && !said.includes(secret), said)
  assert.equal(readFileSync(file, 'utf8'), text)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.equal(readFileSync(env, 'utf8'), `YOUTUBE_CHANNEL=${channel}\n`)
  assert.throws(() => videoCommands('', "UC'; rm -rf /"), /Say which YouTube channel/)
  assert.throws(() => sealHook(TOKEN, open), /not what/)
  assert.match(sh(noVideoCommands(file, env)), /No videos/)
  assert.deepEqual([existsSync(env), statSync(file).size, statSync(file).mode & 0o777], [false, 0, 0o600])
  assert.ok(!/relay|caddy/.test(calls()))
  const unit = readFileSync(join(ROOT, 'relay/aws/server/snapyard-discord.service'), 'utf8')
  for (const w of ['LoadCredential=discord-videos:/etc/snapyard/discord-videos\n', 'StateDirectory=snapyard-discord\n'])
    assert.ok(unit.includes(w), w)
})
test('a release says which accounts are the game’s own, and nothing else of the settings', t => {
  const { top } = server(t),
    out = join(top, 'release'),
    project = projectOf('{"projectId":"some-project","databaseURL":"https://some.example","apiKey":"public anyway"}')
  mkdirSync(out)
  gather(ROOT, out, project)
  assert.deepEqual(JSON.parse(readFileSync(join(out, 'accounts.json'), 'utf8')), {
    projectId: 'some-project',
    databaseURL: 'https://some.example',
  })
  assert.throws(() => projectOf('{}'), /projectId/)
  const unit = readFileSync(join(ROOT, 'relay/aws/server/snapyard-discord.service'), 'utf8')
  for (const w of ['StateDirectory=snapyard-discord', 'StateDirectoryMode=0700', '/bot/current/accounts.json'])
    assert.ok(unit.includes(w), w)
})
test('the way to the bot opens without the relay, and is put back if it does not', t => {
  const { top, put, run, calls } = server(t),
    here = join(top, 'opt/snapyard/bot/current'),
    live = join(top, 'opt/snapyard/current/aws/server')
  for (const d of [here, live]) mkdirSync(d, { recursive: true })
  gather(ROOT, here)
  assert.deepEqual(wayCommands('example.org'), ['bash /opt/snapyard/bot/current/open-way.sh example.org'])
  const open = () => run('bash', [join(here, 'open-way.sh'), 'example.org']),
    file = () => readFileSync(join(live, 'Caddyfile'), 'utf8'),
    // The bot answers here. The web server passes that on once it has been told to read its file again, and if it does.
    web = (reads: boolean) =>
      put(
        'curl',
        `case "$*" in *127.0.0.1:5197*) echo '{"ok":true}';; *) ${reads ? `grep -q USR1 ${top}/calls 2>/dev/null && grep -q 5197 ${live}/Caddyfile && echo '{"ok":true}'` : 'exit 22'};; esac`,
      )
  writeFileSync(join(live, 'Caddyfile'), 'the old one')
  put('curl', 'exit 7')
  assert.match(open(), /^FAILED The bot does not answer yet/)
  assert.equal(calls(), '')
  web(false)
  assert.match(open(), /^FAILED The way did not open/)
  assert.equal(file(), 'the old one')
  rmSync(join(top, 'calls'))
  web(true)
  assert.match(open(), /The way is open\n$/)
  assert.match(file(), /handle \/discord\/\*/)
  assert.equal(calls(), 'kill --kill-whom=main -s SIGUSR1 caddy\n')
  assert.match(open(), /open already/)
  assert.ok(!calls().includes('relay'))
})
test('the web server and the bot agree on the way, and games keep their lines when it is read again', () => {
  const file = readFileSync(join(ROOT, 'relay/aws/server/Caddyfile'), 'utf8'),
    unit = readFileSync(join(ROOT, 'relay/aws/server/snapyard-discord.service'), 'utf8')
  assert.equal(
    /handle \/discord\/\* \{\s+reverse_proxy 127\.0\.0\.1:(\d+)/.exec(file)?.[1],
    /PORT=(\d+)/.exec(unit)?.[1],
  )
  assert.match(file, /127\.0\.0\.1:5190 \{[^}]*\{\$ORIGIN_SECRET\}[^}]*stream_close_delay/)
})

test('only the settings of the web app go into the page, and never the key of a service account', async () => {
  const { webSettings } = await import('../relay/aws/guard.ts'),
    web = { apiKey: 'a', authDomain: 'b', databaseURL: 'https://c.example', projectId: 'd', appId: 'e' }
  assert.deepEqual(webSettings(JSON.stringify({ ...web, extra: 'kept at home', measurementId: 7 })), web)
  for (const key of [
    { type: 'service_account', project_id: 'd' },
    { ...web, private_key: 'x' },
    { ...web, client_email: 'x@example.org' },
  ])
    assert.throws(() => webSettings(JSON.stringify(key)), /service account/)
  assert.throws(() => webSettings(JSON.stringify({ ...web, apiKey: undefined })), /apiKey/)
  assert.throws(() => webSettings('null'), /web app/)
})
test('a plan that takes something away is one that must be meant, as one that replaces it is', async () => {
  const { harm, planLine } = await import('../relay/aws/guard.ts'),
    change = (Action: string, Replacement?: string) => ({
      ResourceChange: { Action, Replacement, ResourceType: 'AWS::EC2::Instance', LogicalResourceId: 'Server' },
    })
  assert.equal(harm(change('Modify', 'False')), '')
  assert.equal(harm(change('Add')), '')
  assert.equal(harm(change('Modify', 'True')), 'REPLACE')
  assert.equal(harm(change('Modify', 'Conditional')), 'REPLACE?')
  assert.equal(harm(change('Remove')), 'REMOVE')
  assert.equal(planLine(change('Modify', 'True')), 'Modify REPLACE EC2::Instance  Server')
  assert.equal(planLine(change('Remove')), 'Remove EC2::Instance  Server')
  assert.equal(planLine(change('Modify', 'False')), 'Modify EC2::Instance  Server')
})

test('a relay that cannot be reached through Caddy is not a relay that runs: the one before is put back, services and all', t => {
  const { top, put, run, calls } = server(t),
    current = join(top, 'opt/snapyard/current'),
    unit = join(top, 'etc/systemd/system/caddy.service'),
    release = (name: string, mark = '') => {
      const out = join(top, 'opt/snapyard/releases', name)
      cpSync(join(ROOT, 'relay/aws/server'), join(out, 'aws/server'), { recursive: true })
      if (mark) writeFileSync(join(out, 'aws/server/caddy.service'), `# ${mark}\n`)
      return () => run('bash', [join(out, 'aws/server/install.sh'), 'example.org'])
    },
    answers = (relay: boolean, caddy: boolean) =>
      put(
        'curl',
        `echo "$*" >> ${top}/asked; case "$*" in *127.0.0.1:5190*) ${relay ? 'true' : 'false'};; *) ${caddy ? 'true' : 'false'};; esac`,
      )
  mkdirSync(join(top, 'usr/local/bin'), { recursive: true })
  writeFileSync(join(top, 'usr/local/bin/caddy'), '#!/bin/bash\necho v2.11.9 h1:abc\n')
  chmodSync(join(top, 'usr/local/bin/caddy'), 0o755)
  put('sleep', 'true')
  mkdirSync(join(top, 'opt/snapyard'), { recursive: true })
  // The first time nothing ran before, and Caddy has no certificate until the name points here: that is said, and is no failure.
  answers(true, false)
  assert.match(release('one', 'one')(), /^Relay running from .*one\. Caddy does not answer for relay\.example\.org yet/)
  assert.match(readFileSync(join(top, 'etc/snapyard/env'), 'utf8'), /^RELAY_NAME=relay\.example\.org\n/)
  answers(true, true)
  assert.match(release('two', 'two')(), /^Relay running from .*two\n$/)
  assert.match(
    readFileSync(join(top, 'asked'), 'utf8'),
    /--resolve relay\.example\.org:443:127\.0\.0\.1 https:\/\/relay\.example\.org\/healthz/,
    'asked as everybody asks: by its name, through Caddy',
  )
  // One whose Caddy does not answer. The relay itself is up, which was all that used to be looked at.
  const three = release('three', 'three')
  put(
    'curl',
    `case "$*" in *127.0.0.1:5190*) true;; *) [ "$(readlink ${current})" != "${join(top, 'opt/snapyard/releases/three')}" ];; esac`,
  )
  const said = three()
  assert.match(
    said,
    /^FAILED The relay runs, and Caddy does not answer for relay\.example\.org[^]*Went back to .*two\n$/,
  )
  assert.equal(readlinkSync(current), join(top, 'opt/snapyard/releases/two'))
  assert.equal(readFileSync(unit, 'utf8'), '# two\n', 'with the services that it had')
  assert.match(calls(), /daemon-reload\nrestart relay caddy\n$/)
  // The server's own log goes after 30 days, which the program that writes it is told once.
  const log = readFileSync(join(top, 'etc/systemd/journald.conf.d/snapyard.conf'), 'utf8')
  assert.match(log, /^\[Journal\]\nMaxFileSec=1day\nMaxRetentionSec=30day\n$/m)
  assert.equal(calls().split('restart systemd-journald\n').length, 2)
  // A restart that is refused does not end it before it has gone back.
  put(
    'systemctl',
    `echo "$*" >> ${top}/calls; [ "$1" != restart ] || [ "$(readlink ${current})" != "${join(top, 'opt/snapyard/releases/four')}" ]`,
  )
  assert.match(release('four', 'four')(), /^FAILED [^]*Went back to .*two\n$/)
  assert.equal(readFileSync(unit, 'utf8'), '# two\n')
  // And when nothing answers after going back either, that is said.
  answers(false, false)
  assert.match(
    release('five', 'five')(),
    /^FAILED The relay did not start[^]*Went back to .*two, and it does not answer either\n$/,
  )
})

test('every recording that the game plays is one that publishing looks for', async () => {
  const { recordings } = await import('../relay/aws/guard.ts'),
    { SONGS } = await import('../src/songs.ts'),
    known = JSON.parse(readFileSync(join(ROOT, 'audio/sounds.json'), 'utf8')) as string[]
  assert.deepEqual(known, [...new Set(known)].sort(), 'in order, each once')
  for (const f of ['place.wav', 'forts.wav', 'arena.mp3', 'forge-hall.mp3', ...SONGS.map(s => `${s.id}.m4a`)])
    assert.ok(known.includes(f), f)
  assert.deepEqual(recordings(known, known), { silent: [], unknown: [] })
  assert.deepEqual(recordings(['a.mp3', 'b.mp3'], ['b.mp3', '.DS_Store', 'new.mp3']), {
    silent: ['a.mp3'],
    unknown: ['new.mp3'],
  })
  assert.deepEqual(recordings(known, []).silent, known, 'a checkout without them is told of every one')
})

test('a site’s name is a name, and a password file holds a name and a password', () => {
  for (const d of ['snapyard.org', 'play.my-site.example', 'a.io']) assert.ok(isDomain(d), d)
  for (const d of [
    '',
    'snapyard',
    'snapyard.org;reboot',
    'snap yard.org',
    '$(id).org',
    '-a.org',
    'a..org',
    'A.org',
    `${'a'.repeat(250)}.org`,
  ])
    assert.ok(!isDomain(d), d)
  assert.equal(passwordOf('ann:open sesame\n'), Buffer.from('ann:open sesame').toString('base64'))
  // An empty file used to mean a site without a password, and said nothing.
  for (const text of ['', '\n', 'ann', 'ann:', ':word', 'ann:word\nbo:word', 'two words:word'])
    assert.equal(passwordOf(text), null, text)
})
test('bringing the server up to date restarts what runs on it, checks the relay, and names nothing secret', () => {
  const all = updateCommands('snapyard.org').join('\n')
  assert.match(all, /^set -e\n/)
  assert.match(all, /dnf upgrade -y -q --releasever=latest/)
  assert.match(all, /systemctl restart relay caddy/)
  assert.match(all, /relay\.snapyard\.org:443:127\.0\.0\.1 https:\/\/relay\.snapyard\.org\/healthz/)
  assert.ok(!/token|secret|password|discord-videos\b/i.test(all))
  assert.ok(!/reboot\b(?!-instances)|shutdown/.test(all), 'it never restarts the server by itself')
})
test('the page is built knowing nothing of anybody’s accounts, with only the recordings that the list names', () => {
  const env = plainEnv({
    PATH: '/usr/bin',
    HOME: '/home/x',
    AWS_PROFILE: 'default',
    AWS_SECRET_ACCESS_KEY: 'x',
    SNAPYARD_FIREBASE_FILE: '/x',
    DISCORD_TOKEN_FILE: '/x',
    ELEVENLABS_TOKEN_FILE: '/x',
    GITHUB_TOKEN: 'x',
    GH_TOKEN: 'x',
    NPM_TOKEN: 'x',
    MY_API_SECRET: 'x',
    DB_PASSWORD: 'x',
    VITE_RELAY: 'wss://somebody.else',
    npm_config_cache: '/cache',
    GONE: undefined,
  })
  assert.deepEqual(env, { PATH: '/usr/bin', HOME: '/home/x', npm_config_cache: '/cache' })
  assert.deepEqual(
    listed(
      ['a.mp3', 'b.m4a', 'c.mp3', '../x.mp3', '.hidden', 5],
      ['a.mp3', 'c.mp3', 'stray.mp3', '.hidden', '.DS_Store'],
    ),
    ['a.mp3', 'c.mp3'],
  )
  assert.deepEqual(listed({ length: 2 }, ['a.mp3']), [])
})
test('no service on the server can ask for the server’s keys, and the server cannot read the account’s parameters', () => {
  for (const unit of ['relay', 'caddy', 'snapyard-discord', 'relay-router', 'relay-cell@'])
    assert.match(
      readFileSync(new URL(`../relay/aws/server/${unit}.service`, import.meta.url), 'utf8'),
      /^IPAddressDeny=169\.254\.169\.254$/m,
      unit,
    )
  const stack = readFileSync(new URL('../relay/aws/stack.yaml', import.meta.url), 'utf8')
  assert.match(stack, /Effect: Deny, Action: \['ssm:GetParameter', 'ssm:GetParameters', 'ssm:GetParametersByPath'/)
})
test('the site is published with the number of the Discord application, and not with connecting Discord but without it', () => {
  assert.equal(applicationOf(` ${APP}\n`, true), APP)
  assert.equal(applicationOf(APP, false), APP, 'also while the bot cannot be reached')
  assert.equal(applicationOf(undefined, false), '')
  for (const none of [undefined, '', ' ']) assert.throws(() => applicationOf(none, true), /Set SNAPYARD_DISCORD_APP/)
  for (const connecting of [true, false])
    assert.throws(() => applicationOf('12345', connecting), /SNAPYARD_DISCORD_APP must be/)
  // deploy.mjs calls AWS as soon as it is loaded, so it is only read here.
  const site = readFileSync(join(ROOT, 'relay/aws/deploy.mjs'), 'utf8').split('\nfunction site() {')[1],
    asked = site.indexOf('applicationOf(env.SNAPYARD_DISCORD_APP, discord)')
  assert.ok(asked > 0 && asked < site.indexOf('buildSite('), 'before anything is built')
  assert.match(site, /VITE_DISCORD_APP: app,/)
})
