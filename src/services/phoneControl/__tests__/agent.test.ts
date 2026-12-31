import {runTask} from '../agent';
import {correctSpeech} from '../correct';
import {parseLocalCommand} from '../intents';
import {parseAction} from '../prompt';
import {needsConfirmation} from '../safety';
import type {PhoneBridge, Screen, ScreenItem} from '../types';

const item = (over: Partial<ScreenItem>): ScreenItem => ({
  index: 0,
  label: 'Search',
  viewId: '',
  role: 'Button',
  clickable: true,
  editable: false,
  password: false,
  ...over,
});

const screen = (
  items: ScreenItem[],
  packageName = 'com.example.chat',
): Screen => ({
  id: 1,
  packageName,
  ownApp: false,
  items: items.map((i, index) => ({...i, index})),
});

const bridge = (shown: Screen, over: Partial<PhoneBridge> = {}) => {
  const yes = () => jest.fn().mockResolvedValue(true);
  return {
    isEnabled: yes(),
    openSettings: jest.fn(),
    listApps: jest
      .fn()
      .mockResolvedValue([{name: 'YouTube', packageName: 'yt'}]),
    openApp: yes(),
    readScreen: jest.fn().mockResolvedValue(shown),
    tap: yes(),
    typeText: yes(),
    scroll: yes(),
    pressBack: yes(),
    goHome: yes(),
    confirm: yes(),
    listContacts: jest.fn().mockResolvedValue([
      {name: 'Ravi', number: '98765 43210'},
      {name: 'Amit Sharma', number: '+91 90000 00001'},
      {name: 'Amit Verma', number: '+91 90000 00002'},
    ]),
    call: yes(),
    endCall: yes(),
    answerCall: yes(),
    setAlarm: yes(),
    setTimer: yes(),
    openDirections: yes(),
    showCallControls: yes(),
    callControlsShown: yes(),
    openMessage: jest.fn().mockResolvedValue('com.whatsapp'),
    startSession: yes(),
    endSession: yes(),
    isStopped: jest.fn().mockResolvedValue(false),
    settle: yes(),
    ...over,
  };
};

const replies = (...actions: object[]) => {
  const complete = jest.fn();
  actions.forEach(a => complete.mockResolvedValueOnce(JSON.stringify(a)));
  return complete;
};

describe('parseLocalCommand', () => {
  it.each([
    ['open YouTube', {action: 'open_app', name: 'YouTube'}],
    ['YouTube kholo', {action: 'open_app', name: 'YouTube'}],
    ['कैमरा खोलो', {action: 'open_app', name: 'कैमरा'}],
    ['neeche scroll karo', {action: 'scroll', direction: 'down'}],
    ['पीछे जाओ', {action: 'back'}],
  ])('%s', (text, expected) => {
    expect(parseLocalCommand(text)).toEqual(expected);
  });

  it('leaves two-step requests to the model', () => {
    expect(parseLocalCommand('open WhatsApp and message Ravi')).toBeNull();
    expect(parseLocalCommand('WhatsApp khol kar Ravi ko hi bhejo')).toBeNull();
  });
});

describe('needsConfirmation', () => {
  it.each(['Send', 'Pay ₹200', 'Delete chat', 'भेजें', 'Call'])('%s', label => {
    const i = item({label});
    expect(needsConfirmation(screen([i]), i)).toBe(true);
  });

  it('covers unnamed icons, resource ids and banking apps', () => {
    const icon = item({label: ''});
    const byId = item({label: 'Ravi', viewId: 'sendButton'});
    const plain = item({});
    expect(needsConfirmation(screen([icon]), icon)).toBe(true);
    expect(needsConfirmation(screen([byId]), byId)).toBe(true);
    expect(needsConfirmation(screen([plain], 'com.some.bank'), plain)).toBe(
      true,
    );
    expect(needsConfirmation(screen([plain]), plain)).toBe(false);
  });
});

describe('parseAction', () => {
  it('reads JSON wrapped in other text', () => {
    expect(
      parseAction('<think>{x}</think>```json\n{"action":"back"}\n```'),
    ).toEqual({action: 'back'});
  });

  it.each([
    'no json',
    '{"action":"format_phone"}',
    '{"action":"tap","index":-1}',
  ])('rejects %s', reply => expect(parseAction(reply)).toBeNull());
});

describe('runTask', () => {
  const log = jest.fn();

  it('opens an app without a model', async () => {
    const b = bridge(screen([]));
    await expect(runTask('open youtube', {bridge: b, log})).resolves.toBe(
      'Done',
    );
    expect(b.openApp).toHaveBeenCalledWith('yt');
    expect(b.endSession).toHaveBeenCalled();
  });

  it('does not tap a risky button the user refuses', async () => {
    const b = bridge(screen([item({label: 'Send'})]), {
      confirm: jest.fn().mockResolvedValue(false),
    });
    const complete = replies({action: 'tap', index: 0});
    await runTask('message Ravi and send', {bridge: b, complete, log});
    expect(b.tap).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('never types into a password box', async () => {
    const b = bridge(screen([item({editable: true, password: true})]));
    const complete = replies(
      {action: 'type', index: 0, text: '1234'},
      {action: 'done', message: 'stopped there'},
    );
    await runTask('log in and continue', {bridge: b, complete, log});
    expect(b.typeText).not.toHaveBeenCalled();
  });

  it('does not tap Sol itself', async () => {
    const own = {...screen([item({})]), ownApp: true};
    const b = bridge(own);
    const complete = replies({action: 'tap', index: 0}, {action: 'done'});
    await runTask('find and tap search', {bridge: b, complete, log});
    expect(b.tap).not.toHaveBeenCalled();
  });

  it('acts on nothing once stopped during a model call', async () => {
    let stopped = false;
    const b = bridge(screen([item({})]), {
      isStopped: jest.fn(async () => stopped),
    });
    const complete = jest.fn(async () => {
      stopped = true;
      return '{"action":"tap","index":0}';
    });
    await expect(
      runTask('search and open it', {bridge: b, complete, log}),
    ).resolves.toBe('Stopped');
    expect(b.tap).not.toHaveBeenCalled();
  });

  it('gives up after three bad replies', async () => {
    const b = bridge(screen([]));
    const complete = jest.fn().mockResolvedValue('no idea');
    await runTask('do a thing and more', {bridge: b, complete, log});
    expect(complete).toHaveBeenCalledTimes(3);
  });
});

describe('calls and messages', () => {
  const log = jest.fn();
  const chat = (typed: string) =>
    screen(
      [
        item({label: typed, editable: true, clickable: true}),
        item({label: 'Send', viewId: 'send'}),
      ],
      'com.whatsapp',
    );

  it.each([
    ['call Ravi', {action: 'call', name: 'Ravi'}],
    ['Ravi ko call karo', {action: 'call', name: 'Ravi'}],
    ['रवि को कॉल करो', {action: 'call', name: 'रवि'}],
    ['call kaat do', {action: 'end_call'}],
    ['end the call', {action: 'end_call'}],
    ['reject call', {action: 'end_call'}],
    ['answer the call', {action: 'answer_call'}],
    ['phone utha lo', {action: 'answer_call'}],
    [
      'send whatsapp to Ravi saying come and see',
      {action: 'message', app: 'whatsapp', name: 'Ravi', text: 'come and see'},
    ],
    [
      'Ravi ko sms bhejo ki main aa raha hoon',
      {action: 'message', app: 'sms', name: 'Ravi', text: 'main aa raha hoon'},
    ],
  ])('understands %s', (text, expected) => {
    expect(parseLocalCommand(text)).toEqual(expected);
  });

  it('asks before a model answers a call', async () => {
    const b = bridge(screen([]), {confirm: jest.fn().mockResolvedValue(false)});
    const complete = replies({action: 'answer_call'});
    await runTask('see who is ringing and decide', {bridge: b, complete, log});
    expect(b.answerCall).not.toHaveBeenCalled();
  });

  it('calls an exact contact directly', async () => {
    const b = bridge(screen([]));
    await runTask('call ravi', {bridge: b, log});
    expect(b.call).toHaveBeenCalledWith('+919876543210');
    expect(b.confirm).not.toHaveBeenCalled();
  });

  it('asks which one when two names match', async () => {
    const b = bridge(screen([]));
    await expect(runTask('call Amit', {bridge: b, log})).resolves.toContain(
      'Amit Verma',
    );
    expect(b.call).not.toHaveBeenCalled();
  });

  it('confirms a misheard name before calling', async () => {
    const b = bridge(screen([]), {confirm: jest.fn().mockResolvedValue(false)});
    await runTask('call Ravy', {bridge: b, log});
    expect(b.confirm).toHaveBeenCalled();
    expect(b.call).not.toHaveBeenCalled();
  });

  it('shows a message before sending it', async () => {
    const b = bridge(chat('hello'));
    await expect(
      runTask('message Ravi saying hello', {bridge: b, log}),
    ).resolves.toBe('message sent');
    expect(b.confirm).toHaveBeenCalled();
    expect(b.tap).toHaveBeenCalledWith(1, 1);
  });

  it('does not press Send if other text is in the box', async () => {
    const b = bridge(chat('an old draft'));
    await runTask('message Ravi saying hello', {
      bridge: b,
      log,
      trusted: true,
    });
    expect(b.tap).not.toHaveBeenCalled();
  });

  it('always confirms a call the model decided on', async () => {
    const b = bridge(screen([]), {confirm: jest.fn().mockResolvedValue(false)});
    const complete = replies({action: 'call', name: 'Ravi'});
    await runTask('talk to my friend and ask him', {
      bridge: b,
      complete,
      log,
      trusted: true,
    });
    expect(b.call).not.toHaveBeenCalled();
  });
});

describe('correctSpeech', () => {
  it('keeps the original if numbers change or the model answers', async () => {
    const wrong = jest.fn().mockResolvedValue('send 500 to Ravi');
    await expect(correctSpeech('send 50 to Ravi', wrong)).resolves.toBe(
      'send 50 to Ravi',
    );
    const good = jest.fn().mockResolvedValue('open YouTube');
    await expect(correctSpeech('open you tube', good)).resolves.toBe(
      'open YouTube',
    );
  });
});

describe('map distance', () => {
  it.each([
    'open map and search Karnal bus stand and distance from current location',
    'distance to Karnal bus stand',
    'Karnal bus stand kitna door hai',
  ])('understands %s', text => {
    expect(parseLocalCommand(text)).toEqual({
      action: 'directions',
      place: 'Karnal bus stand',
    });
  });

  it('reports only what Maps shows', async () => {
    const shown = screen(
      [item({label: '12 min'}), item({label: '25 min (8.4 km)'})],
      'com.google.android.apps.maps',
    );
    const b = bridge(shown);
    await expect(
      runTask('distance to Panipat', {bridge: b, log: jest.fn()}),
    ).resolves.toBe('Maps shows for Panipat: 25 min (8.4 km)');
  });
});

describe('reading, replies and reminders', () => {
  it.each([
    ['check my email', {action: 'read', app: 'gmail'}],
    ['who messaged me', {action: 'read', app: 'whatsapp'}],
    [
      'read messages from Ravi',
      {action: 'read', app: 'whatsapp', from: 'Ravi'},
    ],
    [
      'reply to Ravi saying ok',
      {action: 'message', app: 'whatsapp', name: 'Ravi', text: 'ok'},
    ],
    [
      'remind me to call Ravi at 5 pm',
      {action: 'alarm', hour: 17, minute: 0, label: 'call Ravi'},
    ],
    [
      'shaam 6 baje yaad dilana ki dawai',
      {action: 'alarm', hour: 18, minute: 0, label: 'dawai'},
    ],
    [
      'remind me in 10 minutes to check mail',
      {action: 'timer', seconds: 600, label: 'check mail'},
    ],
  ])('understands %s', (text, expected) => {
    expect(parseLocalCommand(text)).toEqual(expected);
  });

  it('asks AM or PM instead of guessing', () => {
    expect(parseLocalCommand('remind me at 5 to leave')).toMatchObject({
      action: 'ask',
    });
  });

  it('lists chats without sending anything', async () => {
    const list = screen(
      [item({label: 'Ravi 10:30 are you coming today'})],
      'com.whatsapp',
    );
    const b = bridge(list, {
      listApps: jest
        .fn()
        .mockResolvedValue([{name: 'WhatsApp', packageName: 'com.whatsapp'}]),
    });
    await expect(
      runTask('who messaged me', {bridge: b, log: jest.fn()}),
    ).resolves.toContain('are you coming');
    expect(b.openMessage).not.toHaveBeenCalled();
  });
});
