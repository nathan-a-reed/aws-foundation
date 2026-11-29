import {
  DkimIdentity,
  EasyDkimSigningKeyLength,
  EmailIdentity,
  Identity,
  MailFromBehaviorOnMxFailure,
} from 'aws-cdk-lib/aws-ses';
import type { IPublicHostedZone } from 'aws-cdk-lib/aws-route53';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';

/** SSM parameter that applications read the identity ARN from. */
export const sesIdentityArnParameterName = '/foundation/ses/identity-arn';

export interface EmailSendingIdentityProps {
  /** The zone whose domain becomes the identity; its DKIM and MAIL FROM records go here. */
  readonly zone: IPublicHostedZone;
  /** Subdomain used as the custom MAIL FROM domain, for example `mail`. */
  readonly mailFromSubdomain: string;
}

/**
 * An SES domain identity with Easy DKIM and a custom MAIL FROM domain, shared by
 * every application in the account. The MAIL FROM subdomain carries its own MX
 * and SPF records, so the mailbox provider's records on the apex stay unchanged.
 */
export class EmailSendingIdentity extends Construct {
  public readonly identity: EmailIdentity;

  constructor(scope: Construct, id: string, props: EmailSendingIdentityProps) {
    super(scope, id);

    this.identity = new EmailIdentity(this, 'Identity', {
      identity: Identity.publicHostedZone(props.zone),
      dkimIdentity: DkimIdentity.easyDkim(EasyDkimSigningKeyLength.RSA_2048_BIT),
      mailFromDomain: `${props.mailFromSubdomain}.${props.zone.zoneName}`,
      // If the MAIL FROM MX record cannot be found, SES falls back to its own
      // domain; DKIM still aligns with the identity, so mail keeps passing DMARC.
      mailFromBehaviorOnMxFailure: MailFromBehaviorOnMxFailure.USE_DEFAULT_VALUE,
    });

    new StringParameter(this, 'IdentityArnParameter', {
      parameterName: sesIdentityArnParameterName,
      description: 'ARN of the account SES sending identity',
      stringValue: this.identity.emailIdentityArn,
    });
  }
}
