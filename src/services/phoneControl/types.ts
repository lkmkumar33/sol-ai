export interface ScreenItem {
  index: number;
  label: string;
  viewId: string;
  role: string;
  clickable: boolean;
  editable: boolean;
  password: boolean;
}

export interface Screen {
  id: number;
  packageName: string;
  /** True when Sol itself is on screen. The assistant never taps its own app. */
  ownApp: boolean;
  items: ScreenItem[];
}

export interface InstalledApp {
  name: string;
  packageName: string;
}

export interface Contact {
  name: string;
  number: string;
}

export type MessageApp = 'whatsapp' | 'sms';

export type Action =
  | {action: 'call'; name: string}
  | {action: 'end_call'}
  | {action: 'read'; app: 'whatsapp' | 'gmail'; from?: string}
  | {action: 'alarm'; hour: number; minute: number; label: string}
  | {action: 'timer'; seconds: number; label: string}
  | {action: 'ask'; question: string}
  | {action: 'directions'; place: string}
  | {action: 'answer_call'}
  | {action: 'message'; app: MessageApp; name: string; text: string}
  | {action: 'open_app'; name: string}
  | {action: 'tap'; index?: number; label?: string}
  | {action: 'type'; index?: number; text: string}
  | {action: 'scroll'; direction: 'up' | 'down'}
  | {action: 'back'}
  | {action: 'home'}
  | {action: 'done'; message: string};

export interface PhoneBridge {
  isEnabled(): Promise<boolean>;
  openSettings(): void;
  listApps(): Promise<InstalledApp[]>;
  openApp(packageName: string): Promise<boolean>;
  readScreen(): Promise<Screen>;
  listContacts(): Promise<Contact[]>;
  call(number: string): Promise<boolean>;
  endCall(): Promise<boolean>;
  setAlarm(hour: number, minute: number, label: string): Promise<boolean>;
  setTimer(seconds: number, label: string): Promise<boolean>;
  openDirections(place: string): Promise<boolean>;
  answerCall(): Promise<boolean>;
  callControlsShown(): Promise<boolean>;
  showCallControls(show: boolean): Promise<boolean>;
  openMessage(app: MessageApp, number: string, text: string): Promise<string>;
  tap(snapshotId: number, index: number): Promise<boolean>;
  typeText(snapshotId: number, index: number, text: string): Promise<boolean>;
  scroll(direction: 'up' | 'down'): Promise<boolean>;
  pressBack(): Promise<boolean>;
  goHome(): Promise<boolean>;
  confirm(message: string): Promise<boolean>;
  startSession(): Promise<boolean>;
  endSession(message: string): Promise<boolean>;
  isStopped(): Promise<boolean>;
  settle(millis: number): Promise<boolean>;
}
