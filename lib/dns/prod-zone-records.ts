import type { DnsRecord } from '../constructs/account-dns-zone.ts';

export interface ProdZoneValues {
  /** Address of `server.nathanreed.dev`, from `SERVER_IP_ADDRESS`. */
  readonly serverIpAddress: string;
}

/**
 * Records of the `nathanreed.dev` zone: those copied from the zone formerly in
 * the management account, without its NS and SOA records, and the delegation
 * of `test.nathanreed.dev`. Values that are personal data come from
 * deploy-time variables.
 */
export function prodZoneRecords(values: ProdZoneValues): DnsRecord[] {
  return [
    {
      type: 'MX',
      name: '',
      ttlSeconds: 300,
      values: [{ priority: 1, hostName: 'smtp.google.com.' }],
    },
    {
      type: 'TXT',
      name: '',
      ttlSeconds: 300,
      values: ['google-site-verification=wd_7_jGZ1Iykqj-mcaxFGumrE5l42kGhFCctRXZFzMc'],
    },
    {
      // ACM DNS validation, so the certificate that uses it keeps renewing.
      type: 'CNAME',
      name: '_55498b75d58d5e0f1b76d605099fc1cc',
      ttlSeconds: 500,
      value: '_251e74c9a7be8ac0a2f9bf9e33dd6855.xlfgrmvvlj.acm-validations.aws.',
    },
    {
      type: 'A',
      name: 'server',
      ttlSeconds: 300,
      values: [values.serverIpAddress],
    },
    {
      // Name servers of the test.nathanreed.dev zone, from the
      // Foundation-Test-Baseline stack output (ADR 0010).
      type: 'NS',
      name: 'test',
      ttlSeconds: 3600,
      values: [
        'ns-2031.awsdns-61.co.uk.',
        'ns-1289.awsdns-33.org.',
        'ns-200.awsdns-25.com.',
        'ns-587.awsdns-09.net.',
      ],
    },
  ];
}
