// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { calculateSubnet, convertMac, formatIp, parseIp, PORTS, searchPorts } from './engine';

const net = (s: string, split: number | null = null) => {
  const r = calculateSubnet(s, split);
  if (!r.ok) throw new Error(r.message);
  return r.data;
};

describe('F2-16 local networking', () => {
  it('calculates IPv4 including /0, /31 and /32', () => {
    expect(net('192.168.10.77/24')).toMatchObject({ network: '192.168.10.0', mask: '255.255.255.0', broadcast: '192.168.10.255', first: '192.168.10.1', last: '192.168.10.254', usable: 254n });
    expect(net('10.0.0.1/31')).toMatchObject({ first: '10.0.0.0', last: '10.0.0.1', broadcast: null, usable: 2n });
    expect(net('10.0.0.1')).toMatchObject({ prefix: 32, usable: 1n });
    expect(net('1.2.3.4/0')).toMatchObject({ network: '0.0.0.0', mask: '0.0.0.0', total: 4294967296n });
    expect(net('172.16.5.4 255.255.240.0')).toMatchObject({ prefix: 20, network: '172.16.0.0' });
  });
  it('calculates IPv6 with BigInt precision and canonical text', () => {
    expect(net('2001:DB8:0:0:1::1/48')).toMatchObject({ network: '2001:db8::', last: '2001:db8:0:ffff:ffff:ffff:ffff:ffff', total: 2n ** 80n });
    for (const [a, b] of [['::', '::'], ['0:0:1:0:0:0:0:1', '0:0:1::1'], ['1:0:2:3:4:5:6:7', '1:0:2:3:4:5:6:7'], ['::ffff:192.0.2.1', '::ffff:c000:201']]) {
      expect(formatIp(parseIp(a!)!)).toBe(b);
    }
  });
  it('splits networks and caps long lists', () => {
    expect(net('10.0.0.0/24', 26).children).toEqual(['10.0.0.0/26', '10.0.0.64/26', '10.0.0.128/26', '10.0.0.192/26']);
    expect(net('2001:db8::/32', 64).children).toHaveLength(1024);
  });
  it('rejects malformed addresses, masks and prefixes', () => {
    for (const bad of ['', '256.1.1.1/8', '01.2.3.4', '1.2.3/8', '1.1.1.1/33', '1.1.1.1/255.0.255.0', '1::2::3', '12345::', '1:2:3:4:5:6:7:8::', '::1/129']) {
      expect(calculateSubnet(bad, null).ok, bad).toBe(false);
    }
    expect(calculateSubnet('10.0.0.0/24', 20).ok).toBe(false);
  });
  it('converts MAC formats', () => {
    expect(convertMac('0200.5E00.5301')).toMatchObject({ data: [['02:00:5e:00:53:01', '02-00-5E-00-53-01', '0200.5e00.5301', '02005e005301', 'unicast', 'Local']] });
    expect(convertMac('ff:ff:ff:ff:ff:ff')).toMatchObject({ data: [[expect.anything(), expect.anything(), expect.anything(), expect.anything(), 'broadcast', expect.anything()]] });
    for (const bad of ['', '00:11:22:33:44', '00:11-22:33:44:55', 'zz:11:22:33:44:55']) expect(convertMac(bad).ok).toBe(false);
  });
  it('has a sorted, unique port catalog that is searchable', () => {
    const nums = PORTS.map(([p]) => p);
    expect(nums).toEqual([...new Set(nums)].sort((a, b) => a - b));
    expect(searchPorts('443')).toHaveLength(1);
    expect(searchPorts('resolucion')[0]?.[0]).toBe(53);
  });
});
