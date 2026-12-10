// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Martin

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseXml, child, children, path, textOf, faultOf, escapeXml } from '../lib/xml.js';

test('解析带命名空间与属性的 EWS 片段', () => {
  const document = parseXml(`<?xml version="1.0" encoding="utf-8"?>
    <soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
      <soap:Body>
        <m:FindItemResponse xmlns:m="http://schemas.microsoft.com/exchange/services/2006/messages">
          <m:ResponseMessages>
            <m:FindItemResponseMessage ResponseClass="Success">
              <m:ResponseCode>NoError</m:ResponseCode>
              <m:RootFolder TotalItemsInView="1">
                <t:Items xmlns:t="http://schemas.microsoft.com/exchange/services/2006/types">
                  <t:Message>
                    <t:ItemId Id="AAMkAGI=" ChangeKey="CQAAABY"/>
                    <t:Subject>上线通知 &amp; 复盘</t:Subject>
                    <t:Preview>正文摘要</t:Preview>
                    <t:DateTimeReceived>2026-12-09T07:01:25Z</t:DateTimeReceived>
                    <t:IsRead>false</t:IsRead>
                    <t:HasAttachments>true</t:HasAttachments>
                    <t:From><t:Mailbox><t:Name>张伟</t:Name><t:EmailAddress>zhang.wei@example.com</t:EmailAddress></t:Mailbox></t:From>
                  </t:Message>
                </t:Items>
              </m:RootFolder>
            </m:FindItemResponseMessage>
          </m:ResponseMessages>
        </m:FindItemResponse>
      </soap:Body>
    </soap:Envelope>`);

  const message = path(document, 'Envelope', 'Body', 'FindItemResponse', 'ResponseMessages', 'FindItemResponseMessage');
  assert.ok(message);
  assert.equal(message.attrs.ResponseClass, 'Success');
  assert.equal(path(message, 'RootFolder').attrs.TotalItemsInView, '1');
  const item = child(path(message, 'RootFolder', 'Items'), 'Message');
  assert.equal(child(item, 'ItemId').attrs.Id, 'AAMkAGI=');
  assert.equal(textOf(child(item, 'Subject')), '上线通知 & 复盘');
  assert.equal(textOf(path(item, 'From', 'Mailbox', 'EmailAddress')), 'zhang.wei@example.com');
  assert.equal(children(path(message, 'RootFolder', 'Items'), 'Message').length, 1);
});

test('CDATA 正文原样保留且不二次解码', () => {
  const document = parseXml('<a><Body><![CDATA[<p>时间 & 地点</p>]]></Body></a>');
  assert.equal(textOf(path(document, 'a', 'Body')), '<p>时间 & 地点</p>');
});

test('SOAP Fault 抽取可读原因', () => {
  const document = parseXml(`<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
    <soap:Body><soap:Fault><faultcode>soap:Client</faultcode>
      <faultstring>The mailbox does not exist.</faultstring>
      <detail/></soap:Fault>
    </soap:Body></soap:Envelope>`);
  assert.equal(faultOf(document), 'The mailbox does not exist.');
  assert.equal(faultOf(parseXml('<ok/>')), '');
});

test('转义用户输入，避免注入 XML', () => {
  assert.equal(escapeXml('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
});
