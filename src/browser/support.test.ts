import { describe, expect, it } from 'vitest';
import { isIOS, speechSupport } from './support';

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iphoneFirefox:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/132.0 Mobile/15E148 Safari/605.1.15',
  iphoneEdge:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.0.2903.68 Mobile/15E148 Safari/605.1.15',
  iphoneInApp:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  ipadSafariDesktop:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  macFirefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.7; rv:132.0) Gecko/20100101 Firefox/132.0',
};

const env = (userAgent: string, hasRecognition = true, maxTouchPoints = 0) => ({ userAgent, hasRecognition, maxTouchPoints });

describe('speechSupport', () => {
  it('na iPhonie tylko Safari dostaje rozpoznawanie mowy', () => {
    // Chrome i reszta mają na iOS konstruktor webkitSpeechRecognition, ale iOS odmawia im usługi.
    expect(speechSupport(env(UA.iphoneChrome, true, 5))).toBe('ios-not-safari');
    expect(speechSupport(env(UA.iphoneFirefox, true, 5))).toBe('ios-not-safari');
    expect(speechSupport(env(UA.iphoneEdge, true, 5))).toBe('ios-not-safari');
    expect(speechSupport(env(UA.iphoneInApp, true, 5))).toBe('ios-not-safari');
    expect(speechSupport(env(UA.iphoneSafari, true, 5))).toBe('ok');
  });

  it('iPad w trybie komputerowym rozpoznaje się po ekranie dotykowym', () => {
    expect(speechSupport(env(UA.ipadSafariDesktop, true, 5))).toBe('ok');
  });

  it('na komputerze i Androidzie decyduje obecność rozpoznawania mowy', () => {
    expect(speechSupport(env(UA.macChrome))).toBe('ok');
    expect(speechSupport(env(UA.androidChrome, true, 5))).toBe('ok');
    expect(speechSupport(env(UA.macFirefox, false))).toBe('none');
  });
});

describe('isIOS', () => {
  it('rozpoznaje iPhone’a i iPada, ale nie Maca ani Androida', () => {
    expect(isIOS(env(UA.iphoneSafari, true, 5))).toBe(true);
    expect(isIOS(env(UA.ipadSafariDesktop, true, 5))).toBe(true);
    expect(isIOS(env(UA.macChrome))).toBe(false);
    expect(isIOS(env(UA.androidChrome, true, 5))).toBe(false);
  });
});
