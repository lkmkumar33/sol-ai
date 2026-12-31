/** Reads what WhatsApp or Gmail shows. Nothing is sent to a model or stored. */
import type {Outcome} from './phone';
import type {PhoneBridge, Screen} from './types';

const APPS = {
  whatsapp: {name: 'WhatsApp', packages: ['com.whatsapp', 'com.whatsapp.w4b']},
  gmail: {name: 'Gmail', packages: ['com.google.android.gm']},
};

/** List rows are tappable and carry a name plus a preview. */
export const rows = (screen: Screen) =>
  screen.items.filter(
    i => i.clickable && !i.editable && !i.password && i.label.length >= 12,
  );

const waitFor = async (
  bridge: PhoneBridge,
  packages: string[],
): Promise<Screen | undefined> => {
  for (let attempt = 0; attempt < 6; attempt++) {
    await bridge.settle(1000);
    if (await bridge.isStopped()) {
      return undefined;
    }
    const screen = await bridge.readScreen();
    if (packages.includes(screen.packageName) && screen.items.length) {
      return screen;
    }
  }
  return undefined;
};

export const readApp = async (
  bridge: PhoneBridge,
  app: 'whatsapp' | 'gmail',
  from?: string,
): Promise<Outcome> => {
  const {name, packages} = APPS[app];
  const fail = (note: string): Outcome => ({ok: false, halt: true, note});
  const installed = (await bridge.listApps()).find(a =>
    packages.includes(a.packageName),
  );
  if (!installed || !(await bridge.openApp(installed.packageName))) {
    return fail(`I could not open ${name}.`);
  }
  let screen = await waitFor(bridge, packages);
  if (!screen) {
    return fail(`${name} did not come up.`);
  }
  let shown = rows(screen);
  if (from) {
    const row = shown.find(i =>
      i.label.toLowerCase().includes(from.toLowerCase()),
    );
    if (!row || !(await bridge.tap(screen.id, row.index))) {
      return fail(`I do not see a chat from ${from} on the first screen.`);
    }
    screen = await waitFor(bridge, packages);
    if (!screen) {
      return fail('The chat did not open.');
    }
    shown = screen.items.filter(i => !i.editable && !i.password && i.label);
  }
  const lines = (from ? shown.slice(-15) : shown.slice(0, 10)).map(
    i => `• ${i.label}`,
  );
  return lines.length
    ? {ok: true, halt: true, note: `On screen in ${name}:\n${lines.join('\n')}`}
    : fail(`I could not read any messages in ${name}.`);
};
