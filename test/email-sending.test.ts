import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../lib/config.ts';
import { addFoundation } from '../lib/foundation-app.ts';
import { createTestApp, exampleVariables } from './fixtures.ts';

function baselineTemplate(environment: 'test' | 'prod'): Template {
  const stage = addFoundation(createTestApp(), loadConfig(exampleVariables))[environment];
  if (!stage) {
    throw new Error(`No ${environment} stage`);
  }
  return Template.fromStack(stage.baseline);
}

function identityLogicalId(template: Template): string {
  const [id, ...others] = Object.keys(template.findResources('AWS::SES::EmailIdentity'));
  if (!id || others.length > 0) {
    throw new Error('Expected exactly one SES identity');
  }
  return id;
}

describe('prod SES sending identity', () => {
  const template = baselineTemplate('prod');

  it('verifies nathanreed.dev with 2048-bit Easy DKIM and a mail subdomain as MAIL FROM', () => {
    template.hasResourceProperties('AWS::SES::EmailIdentity', {
      EmailIdentity: 'nathanreed.dev',
      DkimSigningAttributes: { NextSigningKeyLength: 'RSA_2048_BIT' },
      MailFromAttributes: { MailFromDomain: 'mail.nathanreed.dev' },
    });
  });

  it('publishes its DKIM keys in the prod zone', () => {
    const identity = identityLogicalId(template);
    for (const token of [1, 2, 3]) {
      template.hasResourceProperties('AWS::Route53::RecordSet', {
        Type: 'CNAME',
        Name: { 'Fn::GetAtt': [identity, `DkimDNSTokenName${String(token)}`] },
      });
    }
  });

  it('gives the MAIL FROM domain its own MX and SPF records', () => {
    template.hasResourceProperties('AWS::Route53::RecordSet', {
      Type: 'MX',
      Name: 'mail.nathanreed.dev.',
      ResourceRecords: ['10 feedback-smtp.us-east-1.amazonses.com'],
    });
    template.hasResourceProperties('AWS::Route53::RecordSet', {
      Type: 'TXT',
      Name: 'mail.nathanreed.dev.',
      ResourceRecords: ['"v=spf1 include:amazonses.com ~all"'],
    });
  });

  it('adds only its three DKIM records and the two MAIL FROM records to the zone', () => {
    const records = Object.keys(template.findResources('AWS::Route53::RecordSet')).filter(
      (logicalId) => logicalId.startsWith('EmailSending'),
    );
    expect(records).toHaveLength(5);
  });

  it('leaves the mailbox MX record on the apex unchanged', () => {
    const apexMx = template.findResources('AWS::Route53::RecordSet', {
      Properties: { Type: 'MX', Name: 'nathanreed.dev.' },
    }) as Record<string, { Properties: { ResourceRecords: string[] } }>;
    expect(Object.values(apexMx).map((record) => record.Properties.ResourceRecords)).toEqual([
      ['1 smtp.google.com.'],
    ]);
  });

  it('publishes its ARN for applications at /foundation/ses/identity-arn', () => {
    template.hasResourceProperties('AWS::SSM::Parameter', {
      Name: '/foundation/ses/identity-arn',
      Value: Match.objectLike({
        'Fn::Join': ['', Match.arrayWith([{ Ref: identityLogicalId(template) }])],
      }),
    });
  });
});

describe('test account', () => {
  it('has no SES identity', () => {
    baselineTemplate('test').resourceCountIs('AWS::SES::EmailIdentity', 0);
  });
});
