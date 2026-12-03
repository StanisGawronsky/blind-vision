// Czy ta przeglądarka rozpozna mowę — rozstrzygane przed Startem, a nie po założeniu opaski.

export type SpeechSupport = 'ok' | 'none' | 'ios-not-safari';

export interface BrowserEnv {
  userAgent: string;
  maxTouchPoints: number;
  hasRecognition: boolean;
}

// Na iOS każda przeglądarka to WebKit i ma konstruktor webkitSpeechRecognition, ale usługę
// rozpoznawania iOS daje tylko Safari; Chrome, Firefox, Edge i okienka w aplikacjach
// dostają „service-not-allowed” (WebKit bug 239816).
const IOS_OTHER_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|YaBrowser|FBAN|FBAV|Instagram|Line\//;

/** iPhone albo iPad; iPad w trybie komputerowym podaje się za Maca — zdradza go ekran dotykowy. */
export const isIOS = ({ userAgent: ua, maxTouchPoints }: Pick<BrowserEnv, 'userAgent' | 'maxTouchPoints'>): boolean =>
  /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);

export const speechSupport = (env: BrowserEnv): SpeechSupport => {
  const ua = env.userAgent;
  if (isIOS(env)) {
    const safari = /Version\/[\d.]+.*Safari\//.test(ua) && !IOS_OTHER_BROWSER.test(ua);
    if (!safari) return 'ios-not-safari';
  }
  return env.hasRecognition ? 'ok' : 'none';
};
