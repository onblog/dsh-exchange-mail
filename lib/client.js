// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

/**
 * Host sidebar entry for the Exchange mailbox. The panel itself is a plain
 * same-origin page; this module only mounts the iframe, forwards the Host theme
 * and language, and re-registers the sidebar label when the language changes.
 */
window.__ModuleLoader__.load({
  id: 'dsh-exchange-mail',
  factory(require) {
    let React = require('react');
    if (!React.useEffect && React.default) React = React.default;
    const h = React.createElement;

    const NS = 'dsh-exchange-mail';
    const FRAME_ID = 'dsh-exchange-mail-frame';
    const PANEL_PATH = '/dsh-exchange-mail/panel/';
    const MESSAGES = {
      zh: { 'sidebar.label': '邮件' },
      en: { 'sidebar.label': 'Mail' },
    };

    let activeLang = 'en';
    let translate = (key) => MESSAGES.en[key] ?? key;

    function currentTheme() {
      return document.body.hasAttribute('data-ds-dark-theme') ||
        document.documentElement.dataset.theme === 'dark'
        ? 'dark'
        : 'light';
    }

    function panelUrl() {
      const url = new URL(PANEL_PATH, location.origin);
      url.searchParams.set('theme', currentTheme());
      url.searchParams.set('lang', activeLang);
      return url.href;
    }

    function syncFrame() {
      const frame = document.getElementById(FRAME_ID);
      if (!frame) return;
      frame.title = translate('sidebar.label');
      frame.contentWindow?.postMessage(
        { source: 'dsh-exchange-mail-host', theme: currentTheme(), lang: activeLang },
        location.origin,
      );
    }

    function MailPanel() {
      const frame = React.useRef(null);
      const [src] = React.useState(panelUrl);

      React.useEffect(() => {
        const sync = () => syncFrame();
        const observer = new MutationObserver(sync);
        observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'class'] });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
        const node = frame.current;
        node?.addEventListener('load', sync);
        sync();
        return () => {
          observer.disconnect();
          node?.removeEventListener('load', sync);
        };
      }, []);

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            minWidth: 0,
            minHeight: 0,
            flex: 1,
          },
        },
        h('iframe', {
          ref: frame,
          id: FRAME_ID,
          src,
          title: translate('sidebar.label'),
          referrerPolicy: 'no-referrer',
          style: {
            border: 0,
            display: 'block',
            width: '100%',
            height: '100%',
            flex: 1,
            minHeight: 0,
            colorScheme: currentTheme(),
          },
        }),
      );
    }

    function Icon({ size = 16 }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          'aria-hidden': true,
        },
        h('rect', { x: 3, y: 5, width: 18, height: 14, rx: 3 }),
        h('path', { d: 'm4 7.5 8 5.5 8-5.5' }),
      );
    }

    function registerLocale(ctx) {
      const locale = ctx.locale;
      activeLang = locale.getSnapshot().active;
      translate = locale.bind(NS);

      ctx.effect(() => {
        try {
          return locale.register(NS, MESSAGES);
        } catch (error) {
          console.warn('[dsh-exchange-mail] locale dictionary already registered', error);
          return () => {};
        }
      }, 'dsh-exchange-mail: locale dictionary');

      ctx.effect(() => {
        let sidebar;
        const mount = () => {
          sidebar?.();
          sidebar = ctx.slots.inject('sidebar.panellist', () =>
            ctx.slots.register(
              {
                name: 'sidebar.panellist',
                id: 'dsh-exchange-mail',
                order: 46,
                label: locale.bind(NS)('sidebar.label'),
              },
              Icon,
            ),
          );
        };
        mount();
        const unsubscribe = locale.subscribe(() => {
          activeLang = locale.getSnapshot().active;
          translate = locale.bind(NS);
          mount();
          syncFrame();
        });
        return () => {
          unsubscribe();
          sidebar?.();
        };
      }, 'dsh-exchange-mail: sidebar entry');
    }

    function apply(ctx) {
      registerLocale(ctx);
      ctx.effect(
        () =>
          ctx.slots.inject('main', () =>
            ctx.slots.register({ name: 'main', key: 'dsh-exchange-mail' }, MailPanel),
          ),
        'dsh-exchange-mail: panel',
      );
    }

    return { apply, inject: ['slots', 'locale'], MailPanel };
  },
});
