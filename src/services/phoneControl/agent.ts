/** Runs one task the user asked for: read the screen, pick a step, do it. */
import {parseLocalCommand} from './intents';
import {Outcome, performPhone, showDistance} from './phone';
import {readApp} from './read';
import {buildUserMessage, parseAction, SYSTEM_PROMPT} from './prompt';
import {needsConfirmation} from './safety';
import type {
  Action,
  InstalledApp,
  PhoneBridge,
  Screen,
  ScreenItem,
} from './types';

export const MAX_STEPS = 15;
const SETTLE_MS = 1200;

export type Complete = (system: string, user: string) => Promise<string>;

export interface TaskDeps {
  bridge: PhoneBridge;
  /** Absent when no model is loaded; simple commands still work. */
  complete?: Complete;
  log: (line: string) => void;
  /** Send messages to an exact contact name without asking again. */
  trusted?: boolean;
}

const norm = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

export const findApp = (
  apps: InstalledApp[],
  name: string,
): InstalledApp | undefined => {
  const wanted = norm(name);
  const exact = apps.find(a => norm(a.name) === wanted);
  if (exact) {
    return exact;
  }
  // A partial name counts only when it points to one app.
  const partial = apps.filter(a => norm(a.name).includes(wanted));
  return partial.length === 1 ? partial[0] : undefined;
};

export const findItem = (
  screen: Screen,
  label: string,
): ScreenItem | undefined => {
  const wanted = norm(label);
  const pick = (match: (l: string) => boolean) => {
    const found = screen.items.filter(i => match(norm(i.label)));
    const buttons = found.filter(i => i.clickable);
    const best = buttons.length ? buttons : found;
    return best.length === 1 ? best[0] : undefined;
  };
  return pick(l => l === wanted) ?? pick(l => l.includes(wanted));
};

const perform = async (
  bridge: PhoneBridge,
  screen: Screen,
  action: Exclude<Action, {action: 'done'}>,
  fromUser = false,
  trusted = false,
): Promise<Outcome> => {
  const result = (ok: boolean, note: string): Outcome => ({
    ok,
    note: ok ? note : `failed: ${note}`,
  });
  switch (action.action) {
    case 'directions':
      return showDistance(bridge, action.place);
    case 'ask':
      return {ok: false, halt: true, note: action.question};
    case 'read':
      return readApp(bridge, action.app, action.from);
    case 'alarm': {
      const time = `${action.hour}:${String(action.minute).padStart(2, '0')}`;
      return result(
        await bridge.setAlarm(action.hour, action.minute, action.label),
        `reminder set for ${time}: ${action.label}`,
      );
    }
    case 'timer':
      return result(
        await bridge.setTimer(action.seconds, action.label),
        `timer set: ${action.label}`,
      );
    case 'call':
    case 'end_call':
    case 'answer_call':
    case 'message':
      return performPhone(bridge, action, fromUser, trusted);
    case 'open_app': {
      const app = findApp(await bridge.listApps(), action.name);
      return result(
        !!app && (await bridge.openApp(app.packageName)),
        `open ${app?.name ?? action.name}`,
      );
    }
    case 'scroll':
      return result(
        await bridge.scroll(action.direction),
        `scroll ${action.direction}`,
      );
    case 'back':
      return result(await bridge.pressBack(), 'back');
    case 'home':
      return result(await bridge.goHome(), 'home');
    case 'tap':
    case 'type': {
      if (screen.ownApp) {
        return result(false, 'open another app first');
      }
      let item: ScreenItem | undefined;
      if (action.index !== undefined) {
        item = screen.items[action.index];
      } else if (action.action === 'tap' && action.label) {
        item = findItem(screen, action.label);
      }
      if (!item) {
        return result(false, `${action.action}: no single matching control`);
      }
      const name = item.label || item.viewId || item.role;
      if (action.action === 'type' && (item.password || !item.editable)) {
        return result(false, `type into "${name}" is not allowed`);
      }
      // Typing in a sensitive app is confirmed too.
      if (needsConfirmation(screen, item)) {
        const what =
          action.action === 'tap'
            ? `tap "${name}"`
            : `type "${action.text}" into "${name}"`;
        if (
          !(await bridge.confirm(
            `Sol wants to ${what} in ${screen.packageName}. Allow?`,
          ))
        ) {
          return {ok: false, halt: true, note: `you did not allow: ${what}`};
        }
      }
      if (await bridge.isStopped()) {
        return {ok: false, halt: true, note: 'stopped'};
      }
      return action.action === 'tap'
        ? result(await bridge.tap(screen.id, item.index), `tap "${name}"`)
        : result(
            await bridge.typeText(screen.id, item.index, action.text),
            `type into "${name}"`,
          );
    }
  }
};

const runSteps = async (goal: string, deps: TaskDeps): Promise<string> => {
  const {bridge, complete, log} = deps;
  const local = parseLocalCommand(goal);
  if (local && local.action !== 'done') {
    // "tap X" acts on whatever app comes after Sol, so give the user time.
    if (['tap', 'scroll', 'back', 'home'].includes(local.action)) {
      await bridge.settle(SETTLE_MS * 3);
    }
    if (await bridge.isStopped()) {
      return 'Stopped';
    }
    const outcome = await perform(
      bridge,
      await bridge.readScreen(),
      local,
      true,
      deps.trusted,
    );
    log(outcome.note);
    if (!outcome.ok) {
      return outcome.note;
    }
    return [
      'call',
      'answer_call',
      'end_call',
      'message',
      'directions',
      'read',
      'alarm',
      'timer',
    ].includes(local.action)
      ? outcome.note
      : 'Done';
  }
  if (!complete) {
    return 'Load a model first. Without one I can only do simple commands like "open YouTube".';
  }

  const history: string[] = [];
  let failures = 0;
  for (let step = 0; step < MAX_STEPS; step++) {
    if (await bridge.isStopped()) {
      return 'Stopped';
    }
    const screen = await bridge.readScreen();
    const reply = await complete(
      SYSTEM_PROMPT,
      buildUserMessage(goal, history, screen),
    );
    if (await bridge.isStopped()) {
      return 'Stopped';
    }
    const action = parseAction(reply);
    if (action?.action === 'done') {
      return action.message;
    }
    const outcome: Outcome = action
      ? await perform(bridge, screen, action)
      : {ok: false, note: 'failed: the reply was not one valid action'};
    history.push(outcome.note);
    log(outcome.note);
    if (outcome.halt) {
      return outcome.note;
    }
    failures = outcome.ok ? 0 : failures + 1;
    if (failures >= 3) {
      return 'I could not do this. Three steps in a row failed.';
    }
    await bridge.settle(SETTLE_MS);
  }
  return `I stopped after ${MAX_STEPS} steps.`;
};

export const runTask = async (
  goal: string,
  deps: TaskDeps,
): Promise<string> => {
  await deps.bridge.startSession();
  let message = 'Stopped because of an error';
  try {
    message = await runSteps(goal, deps);
    return message;
  } catch (error) {
    if (await deps.bridge.isStopped()) {
      message = 'Stopped';
      return message;
    }
    message = error instanceof Error ? error.message : String(error);
    return message;
  } finally {
    await deps.bridge.endSession(message);
  }
};
