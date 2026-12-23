// Checks firestore.rules against Firebase's own rules-testing service, without publishing them.
// Needs a firebase-tools sign-in. Run: node scripts/test-rules.cjs <path to firebase-tools> firestore.rules
// The emails are made up.
const D = process.argv[2]
const fs = require('fs')
const { requireAuth } = require(D + '/lib/requireAuth')
const { Client } = require(D + '/lib/apiv2')
const DB = '/databases/(default)/documents'
const A = 'a@x.pt', B = 'b@x.pt', V = 'v@x.pt', F = 'f@x.pt', G = 'g@x.pt'
const auth = (email) => ({ uid: email, token: { email, email_verified: true } })
const legacy = { name: 'C', members: [A, B], viewers: [V] }
const owned = { name: 'C', owner: A, members: [B, A], viewers: [V] }
const getMock = (path, data) => ({ function: 'get', args: [{ exactValue: DB + path }], result: data ? { value: { data } } : { undefined: {} } })
const existsMock = (path, yes) => ({ function: 'exists', args: [{ exactValue: DB + path }], result: { value: yes } })
const upd = (name, exp, who, before, after) => ({ name, expectation: exp, request: { auth: auth(who), path: DB + '/cellars/c1', method: 'update', resource: { data: after } }, resource: { data: before } })
const cases = [
  upd('owner (first member) removes an editor', 'ALLOW', A, legacy, { ...legacy, members: [A] }),
  upd('editor removes the owner', 'DENY', B, legacy, { ...legacy, members: [B] }),
  upd('editor removes the explicit owner', 'DENY', B, owned, { ...owned, members: [B] }),
  upd('editor changes storage', 'ALLOW', B, legacy, { ...legacy, storage: 'Room temperature' }),
  upd('editor renames', 'ALLOW', B, legacy, { ...legacy, name: 'D' }),
  upd('editor leaves', 'ALLOW', B, legacy, { ...legacy, members: [A] }),
  upd('viewer leaves', 'ALLOW', V, legacy, { ...legacy, viewers: [] }),
  upd('viewer renames', 'DENY', V, legacy, { ...legacy, name: 'D' }),
  upd('editor adds someone', 'DENY', B, legacy, { ...legacy, viewers: [V, G] }),
  upd('editor removes a viewer', 'DENY', B, legacy, { ...legacy, viewers: [] }),
  upd('editor makes themselves owner', 'DENY', B, legacy, { ...legacy, owner: B }),
  upd('owner shares, writing owner', 'ALLOW', A, legacy, { ...legacy, owner: A, viewers: [V, G] }),
  upd('owner hands over and leaves', 'ALLOW', A, owned, { ...owned, owner: B, members: [B] }),
  upd('owner hands to a stranger', 'DENY', A, owned, { ...owned, owner: G }),
  upd('owner removes everyone', 'DENY', A, owned, { ...owned, members: [] }),
  { name: 'owner deletes', expectation: 'ALLOW', request: { auth: auth(A), path: DB + '/cellars/c1', method: 'delete' }, resource: { data: owned } },
  { name: 'editor deletes', expectation: 'DENY', request: { auth: auth(B), path: DB + '/cellars/c1', method: 'delete' }, resource: { data: owned } },
  { name: 'create with owner', expectation: 'ALLOW', request: { auth: auth(A), path: DB + '/cellars/c2', method: 'create', resource: { data: { name: 'N', owner: A, members: [A], viewers: [] } } } },
  { name: 'create without owner', expectation: 'DENY', request: { auth: auth(A), path: DB + '/cellars/c2', method: 'create', resource: { data: { name: 'N', members: [A], viewers: [] } } } },
  { name: 'create owned by someone else', expectation: 'DENY', request: { auth: auth(A), path: DB + '/cellars/c2', method: 'create', resource: { data: { name: 'N', owner: B, members: [A, B] } } } },
  { name: 'editor adds a bottle', expectation: 'ALLOW', request: { auth: auth(B), path: DB + '/cellars/c1/bottles/b1', method: 'create', resource: { data: {} } }, functionMocks: [getMock('/cellars/c1', owned)] },
  { name: 'viewer adds a bottle', expectation: 'DENY', request: { auth: auth(V), path: DB + '/cellars/c1/bottles/b1', method: 'create', resource: { data: {} } }, functionMocks: [getMock('/cellars/c1', owned)] },
]
const journal = { entries: [] }
const jread = (name, exp, who, data, readers) => ({
  name, expectation: exp,
  request: { auth: auth(who), path: DB + '/journals/' + A, method: 'get' },
  resource: { data },
  functionMocks: [getMock('/journals/' + A, data), existsMock('/access/' + A, readers !== null), ...(readers ? [getMock('/access/' + A, { readers })] : [])],
})
cases.push(
  jread('friend reads journal via access list', 'ALLOW', F, journal, [F]),
  jread('stranger reads journal', 'DENY', G, journal, [F]),
  jread('friend in old friends list still reads', 'ALLOW', F, { ...journal, friends: [F] }, null),
  jread('owner reads own journal', 'ALLOW', A, journal, null),
  { name: 'friend reads a photo', expectation: 'ALLOW', request: { auth: auth(F), path: DB + `/journals/${A}/photos/p1`, method: 'get' }, resource: { data: {} },
    functionMocks: [getMock('/journals/' + A, journal), existsMock('/access/' + A, true), getMock('/access/' + A, { readers: [F] })] },
  { name: 'stranger reads a photo', expectation: 'DENY', request: { auth: auth(G), path: DB + `/journals/${A}/photos/p1`, method: 'get' }, resource: { data: {} },
    functionMocks: [getMock('/journals/' + A, journal), existsMock('/access/' + A, true), getMock('/access/' + A, { readers: [F] })] },
  { name: 'friend reads the access list', expectation: 'DENY', request: { auth: auth(F), path: DB + '/access/' + A, method: 'get' }, resource: { data: { readers: [F] } } },
  { name: 'owner writes the access list', expectation: 'ALLOW', request: { auth: auth(A), path: DB + '/access/' + A, method: 'update', resource: { data: { readers: [] } } }, resource: { data: { readers: [F] } } },
  { name: 'friend writes the journal', expectation: 'DENY', request: { auth: auth(F), path: DB + '/journals/' + A, method: 'update', resource: { data: journal } }, resource: { data: journal } },
)
;(async () => {
  const { configstore } = require(D + '/lib/configstore')
  await requireAuth({ user: configstore.get('user'), tokens: configstore.get('tokens') })
  const c = new Client({ urlPrefix: 'https://firebaserules.googleapis.com', apiVersion: 'v1' })
  const content = fs.readFileSync(process.argv[3], 'utf8')
  const res = await c.post('/projects/ai-cellar:test', { source: { files: [{ name: 'firestore.rules', content }] }, testSuite: { testCases: cases.map(({ name, ...c }) => c) } })
  const r = res.body.testResults || []
  let bad = 0
  r.forEach((t, i) => { const ok = t.state === 'SUCCESS'; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', cases[i].name, ok ? '' : JSON.stringify(t.debugMessages || t.errorPosition || t).slice(0, 300)) })
  if (res.body.issues) console.log(JSON.stringify(res.body.issues).slice(0, 500))
  console.log(`${r.length - bad} of ${r.length} pass`)
})().catch((e) => { console.error('ERR', e.message, JSON.stringify(e.context?.body ?? '').slice(0, 800)); process.exit(1) })
