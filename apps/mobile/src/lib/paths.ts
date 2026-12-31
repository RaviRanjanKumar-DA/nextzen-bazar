/** Pages of the website that the app has too, under the same address. The rest opens in the browser. */
const PAGES =
  /^\/(orders|bookings|vendor|provider|shop|services|cart|alerts|city|account)(\/[^?#]*)?$/;
export const inApp = (path: string) => PAGES.test(path);
