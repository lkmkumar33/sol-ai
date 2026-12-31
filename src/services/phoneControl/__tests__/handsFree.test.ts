import {clearPending, CONFIRM_MS, handleSpokenCommand} from '../handsFree';
import type {PhoneBridge} from '../types';

const bridge = () =>
  ({
    listApps: jest.fn(async () => [{name: 'YouTube', packageName: 'yt'}]),
    listContacts: jest.fn(async () => [{name: 'Ravi', number: '9812345678'}]),
    openApp: jest.fn(async () => true),
    call: jest.fn(async () => true),
    confirm: jest.fn(async () => false),
    readScreen: jest.fn(async () => ({
      id: 1,
      packageName: 'com.solai',
      ownApp: true,
      items: [],
    })),
    startSession: jest.fn(async () => true),
    endSession: jest.fn(async () => true),
    isStopped: jest.fn(async () => false),
    settle: jest.fn(async () => true),
  }) as unknown as PhoneBridge;

beforeEach(clearPending);

it('opens an app at once and leaves talk to the chat', async () => {
  const phone = bridge();
  expect(await handleSpokenCommand('Sol, open YouTube.', phone)).toBe('Done');
  expect(await handleSpokenCommand('open my heart', phone)).toBeNull();
  expect(await handleSpokenCommand('how are you', phone)).toBeNull();
});

it('calls only after a spoken yes', async () => {
  const phone = bridge();
  expect(await handleSpokenCommand('call Ravi', phone)).toBe(
    'Should I call Ravi?',
  );
  expect(phone.call).not.toHaveBeenCalled();
  expect(await handleSpokenCommand('Yes.', phone)).toBe('calling Ravi');
  expect(phone.call).toHaveBeenCalledWith('+919812345678');
});

it('does nothing on no, other words or a late yes', async () => {
  const phone = bridge();
  await handleSpokenCommand('call Ravi', phone);
  expect(await handleSpokenCommand('nahi', phone)).toBe('Okay, cancelled.');
  await handleSpokenCommand('call Ravi', phone, 0);
  expect(await handleSpokenCommand('yes', phone, CONFIRM_MS + 1)).toBeNull();
  await handleSpokenCommand('call Ravi', phone);
  await handleSpokenCommand('what time is it', phone);
  expect(await handleSpokenCommand('yes', phone)).toBeNull();
  expect(phone.call).not.toHaveBeenCalled();
});
