import { Stack } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../lib/config.ts';
import { AccountDnsZone } from '../lib/constructs/account-dns-zone.ts';
import { addFoundation } from '../lib/foundation-app.ts';
import { createTestApp, exampleVariables } from './fixtures.ts';

function baselineTemplate(environment: 'test' | 'prod'): Template {
  const foundation = addFoundation(createTestApp(), loadConfig(exampleVariables));
  const stage = foundation[environment];
  if (!stage) {
    throw new Error(`No ${environment} stage`);
  }
  return Template.fromStack(stage.baseline);
}

function zoneLogicalId(template: Template): string {
  const ids = Object.keys(template.findResources('AWS::Route53::HostedZone'));
  expect(ids).toHaveLength(1);
  const [id] = ids;
  if (!id) {
    throw new Error('No hosted zone');
  }
  return id;
}

describe('prod hosted zone', () => {
  const template = baselineTemplate('prod');

  it('is the public nathanreed.dev zone', () => {
    template.resourceCountIs('AWS::Route53::HostedZone', 1);
    template.hasResourceProperties('AWS::Route53::HostedZone', {
      Name: 'nathanreed.dev.',
      VpcConfigurations: Match.absent(),
    });
  });

  it('is kept if the stack is deleted', () => {
    template.hasResource('AWS::Route53::HostedZone', {
      DeletionPolicy: 'Retain',
      UpdateReplacePolicy: 'Retain',
    });
  });

  it('publishes the zone name and ID for applications', () => {
    template.hasResourceProperties('AWS::SSM::Parameter', {
      Name: '/foundation/dns/zone-name',
      Type: 'String',
      Value: 'nathanreed.dev',
    });
    template.hasResourceProperties('AWS::SSM::Parameter', {
      Name: '/foundation/dns/zone-id',
      Type: 'String',
      Value: { Ref: zoneLogicalId(template) },
    });
  });

  it('holds the records of the former zone and the test delegation, besides the SES records', () => {
    const zone = { Ref: zoneLogicalId(template) };
    // The SES sending identity's records are covered in email-sending.test.ts.
    const records = Object.entries(template.findResources('AWS::Route53::RecordSet'))
      .filter(([logicalId]) => !logicalId.startsWith('EmailSending'))
      .map(([, resource]) => (resource as { Properties: unknown }).Properties);

    // Values as Route 53 lists them for the current zone.
    expect(records).toHaveLength(5);
    expect(records).toEqual(
      expect.arrayContaining([
        {
          HostedZoneId: zone,
          Name: 'nathanreed.dev.',
          Type: 'MX',
          TTL: '300',
          ResourceRecords: ['1 smtp.google.com.'],
        },
        {
          HostedZoneId: zone,
          Name: 'nathanreed.dev.',
          Type: 'TXT',
          TTL: '300',
          ResourceRecords: [
            '"google-site-verification=wd_7_jGZ1Iykqj-mcaxFGumrE5l42kGhFCctRXZFzMc"',
          ],
        },
        {
          HostedZoneId: zone,
          Name: '_55498b75d58d5e0f1b76d605099fc1cc.nathanreed.dev.',
          Type: 'CNAME',
          TTL: '500',
          ResourceRecords: ['_251e74c9a7be8ac0a2f9bf9e33dd6855.xlfgrmvvlj.acm-validations.aws.'],
        },
        {
          HostedZoneId: zone,
          Name: 'server.nathanreed.dev.',
          Type: 'A',
          TTL: '300',
          ResourceRecords: [exampleVariables.SERVER_IP_ADDRESS],
        },
        {
          // Name servers of the test.nathanreed.dev zone.
          HostedZoneId: zone,
          Name: 'test.nathanreed.dev.',
          Type: 'NS',
          TTL: '3600',
          ResourceRecords: [
            'ns-2031.awsdns-61.co.uk.',
            'ns-1289.awsdns-33.org.',
            'ns-200.awsdns-25.com.',
            'ns-587.awsdns-09.net.',
          ],
        },
      ]),
    );
  });

  it('outputs the name servers for the delegation', () => {
    template.hasOutput('*', {
      Value: { 'Fn::Join': [',', { 'Fn::GetAtt': [zoneLogicalId(template), 'NameServers'] }] },
    });
  });
});

describe('test hosted zone', () => {
  const template = baselineTemplate('test');

  it('is the public test.nathanreed.dev zone with no records of its own', () => {
    template.resourceCountIs('AWS::Route53::HostedZone', 1);
    template.hasResourceProperties('AWS::Route53::HostedZone', {
      Name: 'test.nathanreed.dev.',
      VpcConfigurations: Match.absent(),
    });
    template.resourceCountIs('AWS::Route53::RecordSet', 0);
  });

  it('is kept if the stack is deleted, so the delegation stays valid', () => {
    template.hasResource('AWS::Route53::HostedZone', {
      DeletionPolicy: 'Retain',
      UpdateReplacePolicy: 'Retain',
    });
  });

  it('publishes the zone name and ID for applications', () => {
    template.hasResourceProperties('AWS::SSM::Parameter', {
      Name: '/foundation/dns/zone-name',
      Type: 'String',
      Value: 'test.nathanreed.dev',
    });
    template.hasResourceProperties('AWS::SSM::Parameter', {
      Name: '/foundation/dns/zone-id',
      Type: 'String',
      Value: { Ref: zoneLogicalId(template) },
    });
  });

  it('outputs the name servers for the delegation', () => {
    template.hasOutput('*', {
      Description: 'Name servers of the test.nathanreed.dev hosted zone',
      Value: { 'Fn::Join': [',', { 'Fn::GetAtt': [zoneLogicalId(template), 'NameServers'] }] },
    });
  });
});

describe('AccountDnsZone', () => {
  it('rejects an NS record at the zone apex', () => {
    const stack = new Stack(createTestApp(), 'Stack');

    expect(
      () =>
        new AccountDnsZone(stack, 'DnsZone', {
          zoneName: 'example.com',
          retain: false,
          records: [{ type: 'NS', name: '', ttlSeconds: 3600, values: ['ns1.example.net.'] }],
        }),
    ).toThrow('An NS record in example.com needs a subdomain name.');
  });
});
