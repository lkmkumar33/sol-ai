/**
 * Decides when the user must say yes first. This is checked in code on the
 * control actually being tapped, so the model cannot talk its way past it,
 * and neither can text planted on a web page or in a message.
 */
import type {Screen, ScreenItem} from './types';

const RISKY_ENGLISH =
  /\b(send|pay|paid|buy|purchase|order|checkout|transfer|delete|remove|erase|clear|reset|format|post|publish|share|submit|confirm|call|dial|install|uninstall|allow|accept|agree|unsubscribe|block|logout|log out|sign out|donate|recharge|withdraw|proceed|book|subscribe|ok|yes)\b/i;

// Latin word boundaries do not work for Devanagari, so these match anywhere.
const RISKY_HINDI =
  /(भेज|भुगतान|खरीद|हटा|मिटा|डिलीट|कॉल|पुष्टि|अनुमति|स्वीकार|साझा|bhej|hatao|mitao|kharid)/iu;

// Every tap in these apps is confirmed: they change the phone or grant access.
const SENSITIVE_PACKAGES =
  /(settings|packageinstaller|permissioncontroller|bank|upi|wallet|paytm|phonepe|paisa|bhim)/i;

const words = (id: string) =>
  id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');

export const needsConfirmation = (
  screen: Screen,
  item: ScreenItem,
): boolean => {
  const text = `${item.label} ${words(item.viewId)}`;
  return (
    SENSITIVE_PACKAGES.test(screen.packageName) ||
    // An unnamed icon could be a send or delete button.
    !item.label.trim() ||
    RISKY_ENGLISH.test(text) ||
    RISKY_HINDI.test(text)
  );
};
