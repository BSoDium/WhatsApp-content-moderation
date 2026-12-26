import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import type { ReviewedMessage } from './feedback-examples.ts';

process.env.DB_PATH = 'data/test-classifier.test.sqlite';

const { classifyMessage } = await import('./classifier.ts');

after(() => {
  for (const ext of ['', '-wal', '-shm']) rmSync(`${process.env.DB_PATH}${ext}`, { force: true });
});

// A fixed policy string is injected in every test below so this suite never
// depends on a real policy having been set via the control app.
const POLICY = 'Flag anything that looks like harassment.';

function fakeClient(response) {
  return { chat: async () => response };
}

test('a well-formed response returns ok:true with the parsed fields', async () => {
  const client = fakeClient({
    message: { content: JSON.stringify({ category: 'harassment', reason: 'contains a threat', flagged: true }) },
  });

  const result = await classifyMessage({ message: 'you should be scared' }, { client, policy: POLICY });

  assert.deepEqual(result, { ok: true, flagged: true, category: 'harassment', reason: 'contains a threat' });
});

test('fails open when the client throws (e.g. Ollama unreachable)', async () => {
  const client = { chat: async () => { throw new Error('connect ECONNREFUSED'); } };

  const result = await classifyMessage({ message: 'hey' }, { client, policy: POLICY });

  assert.equal(result.ok, false);
  assert.match(result.error, /ECONNREFUSED/);
});

test('fails open when the response is not valid JSON', async () => {
  const client = fakeClient({ message: { content: 'not json at all' } });

  const result = await classifyMessage({ message: 'hey' }, { client, policy: POLICY });

  assert.equal(result.ok, false);
});

test('fails open when the response is missing required fields', async () => {
  const client = fakeClient({ message: { content: JSON.stringify({ category: 'none' }) } });

  const result = await classifyMessage({ message: 'hey' }, { client, policy: POLICY });

  assert.equal(result.ok, false);
  assert.match(result.error, /malformed classifier response/);
});

test('defaults reason to an empty string when the model omits it', async () => {
  const client = fakeClient({
    message: { content: JSON.stringify({ category: 'none', flagged: false }) },
  });

  const result = await classifyMessage({ message: 'hey' }, { client, policy: POLICY });

  assert.equal(result.ok, true);
  assert.equal(result.reason, '');
});

test('contactContext, when given, is folded into the system prompt and asked about before the verdict', async () => {
  let systemPrompt;
  let fields: string[] = [];
  const client = {
    chat: async ({ messages, format }) => {
      systemPrompt = messages.find((m) => m.role === 'system').content;
      fields = Object.keys(format.properties);
      return { message: { content: JSON.stringify({ category: 'none', reason: '', flagged: false }) } };
    },
  };

  await classifyMessage(
    { message: 'hey', contactContext: 'This is my landlord — be lenient about payment disputes.' },
    { client, policy: POLICY },
  );

  assert.match(systemPrompt, /# Rules for this contact/);
  assert.match(systemPrompt, /landlord/);
  assert.match(systemPrompt, /The rules for this contact come first/);
  assert.deepEqual(fields.slice(0, 2), ['newest_message_says', 'contact_rule_says']);

  await classifyMessage({ message: 'hey' }, { client, policy: POLICY });
  assert.doesNotMatch(systemPrompt, /contact_rule_says/);
  assert.ok(!fields.includes('contact_rule_says'));
});

function scriptedClient(replies: object[]) {
  const systems: string[] = [];
  return {
    systems,
    client: { chat: async ({ messages }) => (systems.push(messages[0].content), { message: { content: JSON.stringify(replies[systems.length - 1]) } }) } as never,
  };
}

const RULE_FLAG = { newest_message_says: 'x', contact_rule_says: 'flag', target: 'someone_else', category: 'topic', reason: 'the contact named it', flagged: true };

test("a flag from the contact's rules stands once the short check agrees", async () => {
  const { client, systems } = scriptedClient([RULE_FLAG, { decision: 'flag' }, { decision: 'flag' }]);

  const result = await classifyMessage({ message: 'the lawyer called', contactContext: 'Flag the lawyer.' }, { client, policy: POLICY });

  assert.deepEqual(result, { ok: true, flagged: true, category: 'topic', reason: 'the contact named it' });
  assert.equal(systems.length, 3);
  assert.match(systems[1], /Flag the lawyer\./);
});

test('the check must agree without the conversation too', async () => {
  const contents: string[] = [];
  const replies = [RULE_FLAG, { decision: 'flag' }, { decision: 'nothing' }, { category: 'none', reason: '', flagged: false }];
  const client = { chat: async ({ messages }) => (contents.push(messages[1].content), { message: { content: JSON.stringify(replies[contents.length - 1]) } }) } as never;

  const result = await classifyMessage({ message: 'did my parcel arrive?', history: [{ from: 'them', text: 'the lawyer called' }], contactContext: 'Flag the lawyer.' }, { client, policy: POLICY });

  assert.equal(result.ok && result.flagged, false);
  assert.match(contents[1], /the lawyer called/);
  assert.equal(contents[2], 'Message: did my parcel arrive?');
});

test("an API model's flag needs no check, which would use up quota", async () => {
  let calls = 0;
  const source = { backend: 'api', model: 'big', answeredBy: null, host: 'api.example', router: null, fallbackError: null };
  const client = { chat: async () => ((calls += 1), { message: { content: JSON.stringify(RULE_FLAG) }, source }) } as never;

  const result = await classifyMessage({ message: 'the lawyer called', contactContext: 'Flag the lawyer.' }, { client, policy: POLICY });

  assert.equal(result.ok && result.flagged, true);
  assert.equal(calls, 1);
});

test('when the check disagrees, the policy decides without the rules coming first', async () => {
  const { client, systems } = scriptedClient([RULE_FLAG, { decision: 'nothing' }, { category: 'none', reason: 'the contact said hello', flagged: false }]);

  const result = await classifyMessage({ message: 'hello', contactContext: 'Flag the lawyer.' }, { client, policy: POLICY });

  assert.equal(result.ok && result.flagged, false);
  assert.doesNotMatch(systems[2], /contact_rule_says/);
  assert.match(systems[2], /Flag the lawyer\./);
});

test('an insult that both answers aim at the user stays flagged when only the rule is ruled out', async () => {
  const reply = { target: 'user', category: 'insult', reason: 'the contact insulted the user', flagged: false };
  const judge = async (first: object, second: object) => {
    const { client } = scriptedClient([{ ...RULE_FLAG, ...first }, { decision: 'nothing' }, second]);
    const result = await classifyMessage({ message: 'you are nothing', contactContext: 'Flag the lawyer.' }, { client, policy: POLICY });
    return result.ok && result.flagged;
  };

  assert.equal(await judge({ target: 'user' }, reply), true);
  assert.equal(await judge({ target: 'someone_else' }, reply), false);
  assert.equal(await judge({ target: 'user' }, { ...reply, category: 'none' }), false);
});

test('a failed check fails open, and a flag from the policy needs none', async () => {
  const failed = scriptedClient([RULE_FLAG, { decision: 'maybe' }]);
  assert.equal((await classifyMessage({ message: 'the lawyer called', contactContext: 'Flag the lawyer.' }, { client: failed.client, policy: POLICY })).ok, false);

  const byPolicy = scriptedClient([{ ...RULE_FLAG, contact_rule_says: 'nothing' }]);
  const result = await classifyMessage({ message: 'you idiot', contactContext: 'Flag the lawyer.' }, { client: byPolicy.client, policy: POLICY });
  assert.equal(result.ok && result.flagged, true);
  assert.equal(byPolicy.systems.length, 1);
});

test('who the contact is and how old the history is reach the prompt', async () => {
  let prompts: string[] = [];
  const client = {
    chat: async ({ messages }) => {
      prompts = messages.map((m) => m.content);
      return { message: { content: JSON.stringify({ category: 'none', reason: '', flagged: false }) } };
    },
  };
  const hour = 60 * 60 * 1000;
  const sentAt = 100 * hour;
  const line = (text: string, hoursAgo: number) => ({ from: 'them' as const, text, sentAt: sentAt - hoursAgo * hour });

  await classifyMessage(
    { message: 'hey', sentAt, contactAbout: 'My former landlord.', history: [line('one', 50), line('two', 49), line('three', 1), line('four', 0.2)] },
    { client, policy: POLICY },
  );

  assert.match(prompts[0], /# Who Contact is\n.*\nMy former landlord\./);
  assert.match(prompts[1], /\[2 days earlier\]\nContact: one\nContact: two\n\[1 hour earlier\]\nContact: three\n\[less than an hour earlier\]\nContact: four\n/);
});

test('history labels the user\'s own messages "User", the contact "Contact" and the bot\'s warnings as automated', async () => {
  let userPrompt;
  const client = {
    chat: async ({ messages }) => {
      userPrompt = messages.find((m) => m.role === 'user').content;
      return { message: { content: JSON.stringify({ category: 'none', reason: '', flagged: false }) } };
    },
  };

  await classifyMessage(
    {
      message: 'hey',
      history: [
        { from: 'me', text: 'you absolute clown' },
        { from: 'them', text: 'haha shut up' },
        { from: 'me', text: 'Please stop.', automated: true },
      ],
    },
    { client, policy: POLICY },
  );

  assert.match(userPrompt, /^User: you absolute clown$/m);
  assert.match(userPrompt, /^Contact: haha shut up$/m);
  assert.match(userPrompt, /^User \(automated warning, not written by the user\): Please stop\.$/m);
});

test('the request asks for "target" before "flagged" and the prompt says a message not aimed at the user is not flagged', async () => {
  let request;
  const client = {
    chat: async (req) => {
      request = req;
      return { message: { content: JSON.stringify({ target: 'no_one', category: 'none', reason: '', flagged: false }) } };
    },
  };

  await classifyMessage({ message: 'fuck this traffic' }, { client, policy: POLICY });

  const properties = Object.keys(request.format.properties);
  assert.ok(properties.indexOf('target') < properties.indexOf('flagged'));
  assert.match(request.messages.find((m) => m.role === 'system').content, /flagged must be false when target is not "user"/);
});

test('the protected person is "the user", never a capitalised "Me" that a model could read as a name', async () => {
  let request;
  const client = {
    chat: async (req) => {
      request = req;
      return { message: { content: JSON.stringify({ category: 'none', reason: '', flagged: false }) } };
    },
  };

  await classifyMessage({ message: 'hey', contactContext: 'Flag any request to contact my mother.' }, { client, policy: POLICY });

  const system = request.messages.find((m) => m.role === 'system').content;
  assert.doesNotMatch(system, /\bMe\b/);
  assert.doesNotMatch(JSON.stringify(request.format), /\bme\b|_me\b/);
});

test("the prompt names the user, and says nothing about a name it doesn't know", async () => {
  const prompts = [];
  const client = {
    chat: async ({ messages }) => {
      prompts.push(messages.map((m) => m.content).join('\n'));
      return { message: { content: JSON.stringify({ category: 'none', reason: '', flagged: false }) } };
    },
  };

  await classifyMessage({ message: 'please', userNames: ['Sam', 'Sammy'] }, { client, policy: POLICY });
  await classifyMessage({ message: 'please' }, { client, policy: POLICY });

  assert.match(prompts[0], /The user is called "Sam" or "Sammy":/);
  assert.match(prompts[0], /Contact: please\n\("Sam" or "Sammy" is the user's own name\.\)$/);
  assert.doesNotMatch(prompts[1], /Sam|undefined|The user is called|own name/);
});

test('omitting contactContext leaves the system prompt without that section', async () => {
  let systemPrompt;
  const client = {
    chat: async ({ messages }) => {
      systemPrompt = messages.find((m) => m.role === 'system').content;
      return { message: { content: JSON.stringify({ category: 'none', reason: '', flagged: false }) } };
    },
  };

  await classifyMessage({ message: 'hey' }, { client, policy: POLICY });

  assert.doesNotMatch(systemPrompt, /# Contact-specific context/);
});

test('labels removed contact messages and keeps speakers distinct in the prompt', async () => {
  let sent;
  const client = {
    chat: async (req) => {
      sent = req;
      return { message: { content: JSON.stringify({ category: 'none', reason: '', flagged: false }) } };
    },
  };

  await classifyMessage(
    {
      message: 'ma sensibilité.',
      history: [
        { from: 'me', text: 'stop' },
        { from: 'them', text: 'tu comprendrais mon amour', removedAs: 'unwanted_contact' },
      ],
    },
    { client, policy: POLICY },
  );

  const userContent = sent.messages[1].content;
  assert.match(userContent, /User: stop/);
  assert.match(userContent, /Contact \(removed by moderation: unwanted_contact\): tu comprendrais mon amour/);
});

test('the banter question is asked only when the user has written a line of their own', async () => {
  const requests = [];
  const client = {
    chat: async (req) => {
      requests.push(req);
      return { message: { content: JSON.stringify({ category: 'none', reason: '', flagged: false }) } };
    },
  };
  const systemOf = (req) => req.messages.find((m) => m.role === 'system').content;

  await classifyMessage({ message: 'hey' }, { client, policy: POLICY });
  await classifyMessage({ message: 'hey', history: [{ from: 'me', text: 'ok', automated: true }] }, { client, policy: POLICY });
  await classifyMessage({ message: 'hey', history: [{ from: 'me', text: 'lol you clown' }] }, { client, policy: POLICY });

  const [none, automatedOnly, spoke] = requests;
  for (const req of [none, automatedOnly]) {
    assert.equal('is_mutual_banter' in req.format.properties, false);
    assert.doesNotMatch(systemOf(req), /is_mutual_banter/);
  }
  const properties = Object.keys(spoke.format.properties);
  assert.ok(properties.indexOf('is_mutual_banter') < properties.indexOf('flagged'));
  assert.match(systemOf(spoke), /is_mutual_banter/);
});

test('onExchange hears about the verdict and the feedback comparisons, each labelled', async () => {
  const client = {
    chat: async ({ onExchange, format }) => {
      const content = 'flagged' in format.properties ? '{"category":"insult","reason":"r","flagged":true}' : JSON.stringify(Object.fromEntries(Object.keys(format.properties).map((key) => [key, false])));
      onExchange?.({ backend: 'ollama', request: {}, reply: content, reasoning: null, answeredBy: 'm', error: null, durationMs: 1 });
      return { message: { content } };
    },
  };
  const reviewed = [{ text: 'you absolute walnut', acceptable: true, mistake: true }];
  const heard = [];

  await classifyMessage({ message: 'you absolute potato', reviewed }, { client, policy: POLICY, onExchange: (exchange) => heard.push(exchange) });
  assert.deepEqual(heard.map(({ purpose }) => purpose), ['verdict', 'feedback']);
  assert.equal(heard[0].reply, '{"category":"insult","reason":"r","flagged":true}');
});

test('the verdict names the model that gave it, even once feedback overrules it', async () => {
  const source = { backend: 'ollama' as const, model: 'small', answeredBy: 'small', host: null, router: null, fallbackError: null };
  const client = { chat: async () => ({ message: { content: JSON.stringify({ category: 'harassment', reason: 'an insult', flagged: true }) }, source }), listModels: async () => [] };
  const reviewed = [{ text: 'you muppet', acceptable: true, mistake: true }] as ReviewedMessage[];

  const result = await classifyMessage({ message: 'you muppet', reviewed }, { client, policy: POLICY });

  assert.ok(result.ok);
  assert.equal(result.flagged, false);
  assert.deepEqual(result.judgedBy, source);
});
