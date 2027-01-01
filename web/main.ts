import { createTripScreen } from '../src/screen/trip-screen';
import { HttpTripApi } from './http-trip-api';

declare global {
  interface Window {
    readonly Telegram?: { readonly WebApp: { readonly initData: string; ready(): void; expand(): void } };
  }
}

const REFRESH_INTERVAL = 15_000;

const root = document.getElementById('app');
if (!root) throw new Error('The page has no #app');

const telegram = window.Telegram?.WebApp;
if (telegram?.initData) {
  telegram.ready();
  telegram.expand();
  const screen = createTripScreen(root, new HttpTripApi(telegram.initData));
  setInterval(() => {
    if (!document.hidden) void screen.refresh();
  }, REFRESH_INTERVAL);
} else {
  root.textContent = 'Open this page from Telegram.';
}
