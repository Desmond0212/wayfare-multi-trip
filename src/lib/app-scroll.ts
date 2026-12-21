/**
 * The app scrolls inside its own full-screen area instead of the page.
 * iOS Safari pushes `position: fixed; bottom: 0` bars up while it shrinks its toolbar
 * during page scrolling; when the page itself never scrolls, the toolbar never shrinks.
 */
export const APP_SCROLL_ID = "app-scroll";
