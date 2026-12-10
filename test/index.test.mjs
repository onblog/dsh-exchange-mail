// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { apply } from '../lib/index.js';

const home = await mkdtemp(join(tmpdir(), 'dsh-exchange-mail-index-'));
process.env.EXCHANGE_MAIL_HOME = home;

after(async () => {
  delete process.env.EXCHANGE_MAIL_HOME;
  await rm(home, { recursive: true, force: true });
});

function fakeResponse() {
  const chunks = [];
  return {
    statusCode: 0,
    headers: {},
    body: '',
    writeHead(statusCode, headers) {
      this.statusCode = statusCode;
      this.headers = headers;
    },
    end(chunk) {
      if (chunk) chunks.push(Buffer.from(chunk));
      this.body = Buffer.concat(chunks).toString('utf8');
    },
  };
}

function setupPlugin() {
  const routes = [];
  const rejections = [];
  let envContributor;
  const ctx = {
    effect(callback) {
      return callback();
    },
    inject(names, callback) {
      if (!names.includes('shellEnv')) return;
      callback({
        effect(register) {
          return register();
        },
        shellEnv: {
          register(contributor) {
            envContributor = contributor;
            return () => {};
          },
        },
      });
    },
    webServer: {
      register(options) {
        routes.push(options);
        return () => {};
      },
    },
    connection: {
      requestRejection(request) {
        rejections.push(request.url);
        return request.authorized ? undefined : 401;
      },
    },
  };
  apply(ctx);
  assert.equal(routes.length, 1);
  return { route: routes[0], rejections, envContributor };
}

async function invoke(route, method, url, authorized = false) {
  const request = Readable.from([]);
  request.method = method;
  request.url = url;
  request.authorized = authorized;
  const response = fakeResponse();
  await route.handler(request, response);
  return response;
}

test('the panel loads without a Host session', async () => {
  const { route, rejections } = setupPlugin();
  const response = await invoke(route, 'GET', '/dsh-exchange-mail/panel/', false);
  assert.equal(response.statusCode, 200);
  assert.equal(rejections.length, 0);
});

test('every API route is rejected before the handler without a Host session', async () => {
  const { route, rejections } = setupPlugin();
  const response = await invoke(route, 'GET', '/dsh-exchange-mail/api/setup', false);
  assert.equal(response.statusCode, 401);
  assert.deepEqual(rejections, ['/dsh-exchange-mail/api/setup']);
  assert.equal(response.body, '');
});

test('an authorized API request reaches the handler', async () => {
  const { route } = setupPlugin();
  const response = await invoke(route, 'GET', '/dsh-exchange-mail/api/setup', true);
  assert.equal(response.statusCode, 200);
  assert.equal(JSON.parse(response.body).account.configured, false);
});


test('the Host shell environment declares only DSH-prefixed keys', () => {
  const { envContributor } = setupPlugin();
  assert.ok(envContributor);
  assert.deepEqual(Object.keys(envContributor.variables).sort(), ['DSH_EXCHANGE_MAIL_CLI', 'DSH_EXCHANGE_MAIL_CONFIG']);
  const values = envContributor.resolve({});
  assert.equal(typeof values.DSH_EXCHANGE_MAIL_CLI, 'string');
  assert.equal(typeof values.DSH_EXCHANGE_MAIL_CONFIG, 'string');
});
