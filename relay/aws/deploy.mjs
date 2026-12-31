// Puts Snapyard on AWS. Needs the AWS command line, signed in. See README.md here.
//   node relay/aws/deploy.mjs plan            shows what would change on AWS, and changes nothing that runs
//   node relay/aws/deploy.mjs stack           makes those changes
//   node relay/aws/deploy.mjs relay           sends the committed relay to its server
//   node relay/aws/deploy.mjs reports         lists the newest bug reports; with a name after it, fetches that one's picture
//   node relay/aws/deploy.mjs watchers        prints who may see the relay's dashboard; with addresses or ranges after it, makes those the list
//   node relay/aws/deploy.mjs site            builds the game and publishes it
//   node relay/aws/deploy.mjs bot             sends the committed Discord bot to the relay's server. The relay goes on as it is
//   node relay/aws/deploy.mjs bot-way         lets the game's pages reach the bot before the next relay does. Open games lose their line for a moment
//   node relay/aws/deploy.mjs bot-token FILE  gives the bot there the token that is in this file
//   node relay/aws/deploy.mjs bot-videos FILE CHANNEL  lets the bot there post that YouTube channel's new videos. With off, no more
// Set SNAPYARD_FIREBASE_FILE to a file with your Firebase web app's settings as JSON, for accounts and friends: see accounts/README.md.
// Set SNAPYARD_ACCOUNT to the account you mean, and SNAPYARD_PASSWORD_FILE to a file holding name:password to keep the site private.
// Set SNAPYARD_DISCORD_APP and SNAPYARD_DISCORD_KEY to a Discord application's id and public key when sending the relay, for the game to be played inside Discord as well. The site needs the first of them too.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { isApp, keyOf } from '../discord.ts'
import { gather, installCommands, keyCommands, projectOf, seal, tokenCommands, wayCommands } from './bot.ts'
import { cellCommands, HOWS } from './cells.ts'
import {
  applicationOf,
  harm,
  isDomain,
  labels,
  passwordOf,
  planLine,
  recordings,
  updateCommands,
  webSettings,
} from './guard.ts'
import { clearCopies, listScript } from './list-reports.ts'
import { buildSite } from './site.ts'
import { watcherCommands } from './set-watchers.ts'
import { checkChannel, noVideoCommands, sealHook, videoCommands } from './videos.ts'

const env = process.env,
  DOMAIN = env.SNAPYARD_DOMAIN ?? 'snapyard.org',
  STACK = env.SNAPYARD_STACK ?? 'snapyard',
  ROOT = fileURLToPath(new URL('../..', import.meta.url))
const run = (cmd, args, more = {}) =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], cwd: ROOT, ...more })
const aws = (...a) => {
  const s = run('aws', [...a, '--region', 'us-east-1', '--output', 'json'], { env: { ...env, AWS_PAGER: '' } }).trim()
  return s ? JSON.parse(s) : null
}
const quiet = f => {
  try {
    return f()
  } catch {
    return null
  }
}
const fail = why => {
  console.error(why)
  process.exit(1)
}
// It goes into the game's pages and into commands that the server runs as root.
if (!isDomain(DOMAIN)) fail('SNAPYARD_DOMAIN is not the name of a site')

const account = aws('sts', 'get-caller-identity').Account
if (!env.SNAPYARD_ACCOUNT)
  fail(`Set SNAPYARD_ACCOUNT to say which AWS account you mean. You are signed in to ${account}`)
if (account !== env.SNAPYARD_ACCOUNT) fail(`You are signed in to ${account}, not ${env.SNAPYARD_ACCOUNT}`)
const stackNow = () =>
  aws('cloudformation', 'list-stacks').StackSummaries.find(
    s => s.StackName === STACK && s.StackStatus !== 'DELETE_COMPLETE',
  )
const outputs = () =>
  Object.fromEntries(
    (aws('cloudformation', 'describe-stacks', '--stack-name', STACK).Stacks[0].Outputs ?? []).map(o => [
      o.OutputKey,
      o.OutputValue,
    ]),
  )
const clean = () => {
  if (run('git', ['status', '--porcelain']).trim())
    fail('Commit your changes first, so that what runs is what is in the repository')
}

function plan() {
  const now = stackNow(),
    fresh = !now || now.StackStatus === 'REVIEW_IN_PROGRESS',
    old = fresh ? [] : aws('cloudformation', 'describe-stacks', '--stack-name', STACK).Stacks[0].Parameters
  const zone = aws('route53', 'list-hosted-zones-by-name', '--dns-name', DOMAIN).HostedZones.find(
    z => z.Name === `${DOMAIN}.`,
  )
  if (!zone) fail(`${DOMAIN} has no zone in Route 53`)
  const file = env.SNAPYARD_PASSWORD_FILE,
    params = [
      { ParameterKey: 'Domain', ParameterValue: DOMAIN },
      { ParameterKey: 'ZoneId', ParameterValue: zone.Id.split('/').at(-1) },
      // Keeping the image it started with, because a new one would replace the server.
      old.some(p => p.ParameterKey === 'AmiId')
        ? { ParameterKey: 'AmiId', UsePreviousValue: true }
        : {
            ParameterKey: 'AmiId',
            ParameterValue: aws(
              'ssm',
              'get-parameter',
              '--name',
              '/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64',
            ).Parameter.Value,
          },
      file
        ? {
            ParameterKey: 'Password',
            // An empty file would open the site to everybody without a word.
            ParameterValue:
              passwordOf(readFileSync(file, 'utf8')) ?? fail('SNAPYARD_PASSWORD_FILE has to hold name:password'),
          }
        : old.length && env.SNAPYARD_PUBLIC !== 'yes'
          ? { ParameterKey: 'Password', UsePreviousValue: true }
          : { ParameterKey: 'Password', ParameterValue: '' },
      // Where to write when the month is getting dear, and what dear is. Kept from the last time unless said again.
      ...[
        ['AlertEmail', env.SNAPYARD_ALERT_EMAIL],
        ['AlertDollars', env.SNAPYARD_ALERT_DOLLARS],
      ].flatMap(([ParameterKey, ParameterValue]) =>
        ParameterValue
          ? [{ ParameterKey, ParameterValue }]
          : old.some(p => p.ParameterKey === ParameterKey)
            ? [{ ParameterKey, UsePreviousValue: true }]
            : [],
      ),
    ]
  // The stack knows which site it is for. Pages built for another name would send its players to somebody else's relay.
  const was = old.find(p => p.ParameterKey === 'Domain')?.ParameterValue
  if (was && was !== DOMAIN) fail(`The stack ${STACK} is for ${was}, and SNAPYARD_DOMAIN says ${DOMAIN}`)
  if (!file && !old.length && env.SNAPYARD_PUBLIC !== 'yes')
    fail(
      'Say who may see the site: SNAPYARD_PASSWORD_FILE=<file with name:password>, or SNAPYARD_PUBLIC=yes for everyone',
    )
  const dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    at = join(dir, 'params.json'),
    name = `plan-${Date.now()}`
  writeFileSync(at, JSON.stringify(params), { mode: 0o600 })
  try {
    aws(
      'cloudformation',
      'create-change-set',
      '--stack-name',
      STACK,
      '--change-set-name',
      name,
      '--change-set-type',
      fresh ? 'CREATE' : 'UPDATE',
      '--capabilities',
      'CAPABILITY_IAM',
      '--template-body',
      `file://${ROOT}relay/aws/stack.yaml`,
      '--parameters',
      `file://${at}`,
    )
  } finally {
    rmSync(dir, { recursive: true })
  }
  quiet(() =>
    run(
      'aws',
      [
        'cloudformation',
        'wait',
        'change-set-create-complete',
        '--stack-name',
        STACK,
        '--change-set-name',
        name,
        '--region',
        'us-east-1',
      ],
      { stdio: 'ignore' },
    ),
  )
  const set = aws('cloudformation', 'describe-change-set', '--stack-name', STACK, '--change-set-name', name)
  if (set.Status !== 'CREATE_COMPLETE') {
    aws('cloudformation', 'delete-change-set', '--stack-name', STACK, '--change-set-name', name)
    console.log(set.StatusReason)
    return null
  }
  for (const c of set.Changes) console.log(planLine(c))
  // Taking something away loses what it holds as surely as putting another in its place.
  return { name, fresh, replaces: set.Changes.some(c => harm(c)) }
}
const drop = p => {
  if (p) aws('cloudformation', 'delete-change-set', '--stack-name', STACK, '--change-set-name', p.name)
}

/** Starts these commands on the server, as root, and gives what waits for them and answers with their output. */
function onServer(server, commands) {
  const { CommandId } = aws(
    'ssm',
    'send-command',
    '--instance-ids',
    server,
    '--document-name',
    'AWS-RunShellScript',
    '--parameters',
    JSON.stringify({ commands }),
  ).Command
  return () => {
    for (;;) {
      run('sleep', ['2'])
      const r = quiet(() => aws('ssm', 'get-command-invocation', '--command-id', CommandId, '--instance-id', server))
      if (!r || /Pending|InProgress|Delayed/.test(r.Status)) continue
      if (r.Status !== 'Success') {
        console.log(r.StandardOutputContent.trim())
        fail(`${r.Status}: ${r.StandardErrorContent}`)
      }
      return r.StandardOutputContent.trim()
    }
  }
}

const REPORTS = '/var/lib/snapyard/reports'
/** Bug reports come from strangers: what they say is only ever shown, never followed, and cannot steer the terminal. */
function reports(name) {
  const copies = join(ROOT, 'shots/reports')
  clearCopies(copies)
  const { Server } = outputs(),
    // oxlint-disable-next-line no-control-regex -- a stranger's words must not move the cursor or color the terminal
    plain = v => String(v).replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g, ' ')
  if (name) {
    if (!/^\d{14}-[0-9a-f]{8}$/.test(name)) fail('That is not the name of a report')
    // The answer to one command is short, so the picture comes in pieces.
    const PIECE = 17_000,
      size = Number(onServer(Server, [`stat -c %s ${REPORTS}/${name}`])()),
      pieces = Array.from({ length: Math.ceil(size / PIECE) }, (_, i) =>
        onServer(Server, [`tail -c +${i * PIECE + 1} ${REPORTS}/${name} | head -c ${PIECE} | base64 -w0`]),
      ),
      r = JSON.parse(Buffer.concat(pieces.map(p => Buffer.from(p(), 'base64'))).toString()),
      jpeg = String(r.picture ?? '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/)
    if (!jpeg) fail('It has no picture')
    mkdirSync(copies, { recursive: true })
    writeFileSync(join(copies, `${name}.jpg`), Buffer.from(jpeg[1], 'base64'))
    console.log(join(copies, `${name}.jpg`))
    return
  }
  const [n, some] = JSON.parse(
    gunzipSync(
      Buffer.from(
        onServer(Server, [`node -e "$(echo ${Buffer.from(listScript(REPORTS)).toString('base64')} | base64 -d)"`])(),
        'base64',
      ),
    ),
  )
  console.log(`${n} ${n === 1 ? 'report' : 'reports'}${n > some.length ? `, the newest ${some.length}:` : ''}`)
  for (const [f, { text, picture, errors, ...rest }] of some) {
    console.log(`\n${plain(f)}${picture ? '  has a picture' : ''}\n  ${plain(text).replace(/\n/g, '\n  ')}`)
    console.log(`  ${plain(JSON.stringify(rest))}`)
    if (Array.isArray(errors)) for (const e of errors) console.log(`  error: ${plain(e).replace(/\n/g, '\n    ')}`)
  }
}

/** Says who may see the relay's dashboard. The relay reads the list by itself, so no game is interrupted. */
function watchers(words) {
  let commands
  try {
    commands = watcherCommands(words)
  } catch (e) {
    fail(e.message)
  }
  console.log(onServer(outputs().Server, commands)())
}

/** With `how` the release goes there as a cell behind the router, which is not in use yet: see README.md. Without, as it always has. */
function relay(how) {
  if (how !== undefined && !HOWS.includes(how)) fail('Say cells, cells router or cells back')
  clean()
  const app = env.SNAPYARD_DISCORD_APP ?? '',
    key = (env.SNAPYARD_DISCORD_KEY ?? '').toLowerCase()
  if ((app || key) && !(isApp(app) && keyOf(key)))
    fail(
      'Set SNAPYARD_DISCORD_APP to the Discord application’s id and SNAPYARD_DISCORD_KEY to its public key, or neither',
    )
  const o = outputs(),
    id = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${run('git', ['rev-parse', '--short', 'HEAD']).trim()}`,
    dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    out = join(dir, 'release')
  try {
    cpSync(join(ROOT, 'relay'), out, { recursive: true, filter: f => !f.includes('node_modules') })
    run('npm', ['ci', '--omit=dev', '--ignore-scripts', '--silent'], { cwd: out })
    run('tar', ['--no-xattrs', '-czf', join(dir, 'r.tgz'), '-C', out, '.'], { env: { ...env, COPYFILE_DISABLE: '1' } })
    aws('s3api', 'put-object', '--bucket', o.Releases, '--key', `${id}.tgz`, '--body', join(dir, 'r.tgz'))
  } finally {
    rmSync(dir, { recursive: true })
  }
  const to = `/opt/snapyard/releases/${id}`,
    commands = [
      'set -e',
      'cloud-init status --wait >/dev/null || true',
      `mkdir -p ${to}`,
      `aws s3 cp --only-show-errors s3://${o.Releases}/${id}.tgz - | tar -xz -C ${to} --no-same-owner`,
      `chmod -R a+rX ${to}`,
      `bash ${to}/aws/server/install.sh ${DOMAIN}${app ? ` ${app} ${key}` : ''}`,
      // Keeps the last five.
      'ls -1d /opt/snapyard/releases/* | sort | head -n -5 | grep -vxF "$(readlink /opt/snapyard/current)" | xargs -r rm -rf',
    ]
  console.log(onServer(o.Server, how === undefined ? commands : cellCommands(commands, how))())
}
/** The Discord bot runs beside the relay, as a service of its own. */
function bot() {
  clean()
  const file = env.SNAPYARD_FIREBASE_FILE
  if (!file && env.SNAPYARD_NO_ACCOUNTS !== 'yes')
    fail('Set SNAPYARD_FIREBASE_FILE, so that people can connect their accounts, or SNAPYARD_NO_ACCOUNTS=yes')
  const project = file ? projectOf(readFileSync(file, 'utf8')) : null,
    o = outputs(),
    id = `bot-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${run('git', ['rev-parse', '--short', 'HEAD']).trim()}`,
    dir = mkdtempSync(join(tmpdir(), 'snapyard-')),
    out = join(dir, 'release')
  try {
    gather(ROOT, out, project)
    run('tar', ['--no-xattrs', '-czf', join(dir, 'b.tgz'), '-C', out, '.'], { env: { ...env, COPYFILE_DISABLE: '1' } })
    aws('s3api', 'put-object', '--bucket', o.Releases, '--key', `${id}.tgz`, '--body', join(dir, 'b.tgz'))
  } finally {
    rmSync(dir, { recursive: true })
  }
  console.log(onServer(o.Server, installCommands(o.Releases, id, DOMAIN))())
  if (project && !reachable())
    console.log(
      'The game’s pages cannot reach the bot yet, so nobody can connect an account. The next relay opens the way, or: deploy.mjs bot-way',
    )
}
/** Whether the web server in front of the relay passes on what is meant for the bot. */
const reachable = () =>
  !!quiet(() =>
    run('curl', ['-fsS', '-m', '8', `https://relay.${DOMAIN}/discord/`], { stdio: ['ignore', 'pipe', 'ignore'] }),
  )?.includes('"ok":true')
/** Only the server can open what is sent, so the token is in no command line, on this computer or there, and in no log. */
function botToken(file) {
  if (!file || !existsSync(file)) fail('Say which file holds the token of the bot that people play with')
  const { Server } = outputs(),
    key = onServer(Server, keyCommands())()
  let commands
  try {
    commands = tokenCommands(seal(readFileSync(file, 'utf8').trim(), key))
  } catch (e) {
    fail(e.message)
  }
  console.log(onServer(Server, commands)())
}
/** The same for the address that new videos are posted through. */
function botVideos(file, channel) {
  const off = file === 'off'
  if (!off && (!file || !existsSync(file))) fail('Say which file “manage.ts videos make” wrote, and the channel’s id')
  try {
    if (!off) checkChannel(channel)
    const { Server } = outputs(),
      commands = off
        ? noVideoCommands()
        : videoCommands(sealHook(readFileSync(file, 'utf8'), onServer(Server, keyCommands())()), channel)
    console.log(onServer(Server, commands)())
  } catch (e) {
    fail(e.message)
  }
}
/** Whether the stack is for the site that we were told. */
function sameSite() {
  const was = aws('cloudformation', 'describe-stacks', '--stack-name', STACK).Stacks[0].Parameters.find(
    p => p.ParameterKey === 'Domain',
  )?.ParameterValue
  if (was !== DOMAIN) fail(`The stack ${STACK} is for ${was}, and SNAPYARD_DOMAIN says ${DOMAIN}`)
}
function site() {
  clean()
  sameSite()
  const sounds = join(ROOT, 'public/assets/sounds'),
    { silent, unknown } = recordings(
      JSON.parse(readFileSync(join(ROOT, 'audio/sounds.json'), 'utf8')),
      existsSync(sounds) ? readdirSync(sounds) : [],
    )
  if (silent.length && env.SNAPYARD_SILENT !== 'yes')
    fail(`Missing recordings: ${silent.join(', ')}. Run npm run audio, or set SNAPYARD_SILENT=yes to publish without`)
  // Otherwise the next checkout that lacks them would publish a game without them, and nothing would say so.
  if (unknown.length)
    fail(`audio/sounds.json does not list these recordings: ${unknown.join(', ')}. Add their names to it`)
  const file = env.SNAPYARD_FIREBASE_FILE
  if (!file && env.SNAPYARD_NO_ACCOUNTS !== 'yes')
    fail('Set SNAPYARD_FIREBASE_FILE, or SNAPYARD_NO_ACCOUNTS=yes to publish without accounts and friends')
  let settings = null
  try {
    if (file) settings = webSettings(readFileSync(file, 'utf8'))
  } catch (e) {
    fail(e.message)
  }
  // Without the bot the game does not speak of connecting.
  const discord = !!file && reachable()
  let app = ''
  try {
    app = applicationOf(env.SNAPYARD_DISCORD_APP, discord)
  } catch (e) {
    fail(e.message)
  }
  const o = outputs(),
    dir = mkdtempSync(join(tmpdir(), 'snapyard-'))
  console.log(discord ? 'With connecting Discord' : 'Without connecting Discord: the bot is not reachable')
  if (!app) console.log('The game will not speak to Discord when it is played there: SNAPYARD_DISCORD_APP is not set')
  try {
    // From what is committed and the packages that the lock file names, whatever else lies in this folder.
    buildSite(ROOT, dir, {
      VITE_RELAY: `wss://relay.${DOMAIN}`,
      VITE_DISCORD: discord ? `https://relay.${DOMAIN}/discord` : '',
      VITE_DISCORD_APP: app,
      VITE_FIREBASE: settings ? JSON.stringify(settings) : '',
    })
    // The page goes last, so it never asks for a file that is not there yet. Old files stay for anyone still playing.
    // How long a browser may keep each file is in `labels`.
    for (const [control, which] of labels())
      run('aws', [
        ...['s3', 'sync', dir, `s3://${o.Pages}`, '--only-show-errors', '--region', 'us-east-1'],
        ...which,
        ...['--cache-control', control],
      ])
  } finally {
    rmSync(dir, { recursive: true })
  }
  aws('cloudfront', 'create-invalidation', '--distribution-id', o.Site, '--paths', '/*')
  console.log(`Published to https://${DOMAIN}`)
}

const what = process.argv[2]
if (what === 'plan') drop(plan())
else if (what === 'stack') {
  // What is applied is what is committed, as with everything else that is put to work.
  clean()
  const p = plan()
  if (p?.replaces && env.SNAPYARD_REPLACE !== 'yes') {
    drop(p)
    fail('This would replace or remove something that is running. Set SNAPYARD_REPLACE=yes if you mean it')
  }
  if (p) {
    aws('cloudformation', 'execute-change-set', '--stack-name', STACK, '--change-set-name', p.name)
    console.log('Working. This takes a few minutes')
    run('aws', [
      'cloudformation',
      'wait',
      p.fresh ? 'stack-create-complete' : 'stack-update-complete',
      '--stack-name',
      STACK,
      '--region',
      'us-east-1',
    ])
    console.log(outputs())
  }
} else if (what === 'bot') bot()
else if (what === 'bot-way') console.log(onServer(outputs().Server, wayCommands(DOMAIN))())
else if (what === 'bot-token') botToken(process.argv[3])
else if (what === 'bot-videos') botVideos(process.argv[3], process.argv[4])
else if (what === 'relay') relay()
else if (what === 'cells') relay(process.argv[3] ?? '')
else if (what === 'reports') reports(process.argv[3])
else if (what === 'watchers') watchers(process.argv.slice(3))
else if (what === 'site') site()
else if (what === 'update') {
  // Restarting the relay closes the games that are open, as a new relay does.
  if (env.SNAPYARD_RESTART !== 'yes') fail('This restarts the relay, which closes open games. Set SNAPYARD_RESTART=yes')
  console.log(onServer(outputs().Server, updateCommands(DOMAIN))())
} else fail('Say plan, stack, relay, bot, bot-token, bot-way, reports, watchers, update or site')
