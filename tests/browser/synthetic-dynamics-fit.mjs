import { fitCrc } from './synthetic-recovery-fit.mjs';

const little = (value, size) => Array.from({ length: size }, (_, i) => (value >>> (8 * i)) & 255);

export function syntheticDynamicsFit({ pco = true, position = true, dayOffset = 0 } = {}) {
  const stamp = 1150000000 + dayOffset * 86400;
  const body = [];
  function definition(local, global, fields) {
    body.push(0x40 | local, 0, 0, ...little(global, 2), fields.length, ...fields.flat());
  }
  function event(offset, kind, type, value) {
    if (kind === 44 && !position) return;
    body.push(2, ...little(stamp + offset, 4), kind, type, ...little(value, 4));
  }
  function record(offset, left, right, cadence = 90) {
    body.push(1, ...little(stamp + offset, 4), cadence, pco ? left & 255 : 127, pco ? right & 255 : 127);
  }
  definition(0, 0, [[0, 1, 0], [4, 4, 0x86]]);
  body.push(0, 4, ...little(stamp, 4));
  definition(1, 20, [[253, 4, 0x86], [4, 1, 2], [67, 1, 1], [68, 1, 1]]);
  definition(2, 21, [[253, 4, 0x86], [0, 1, 0], [1, 1, 0], [3, 4, 0x86]]);
  event(0, 0, 0, 0);
  record(0, 0, -8);
  event(1, 44, 3, 2);
  record(1, 127, 0);
  event(2, 44, 3, 3);
  record(2, 127, 127);
  event(3, 44, 3, 1);
  record(3, 127, 127);
  event(4, 44, 3, 9);
  record(4, 127, 127, 0);
  event(5, 0, 4, 0);
  record(5, 127, 127);
  const header = [14, 0x20, ...little(2100, 2), ...little(body.length, 4), 46, 70, 73, 84];
  header.push(...little(fitCrc(header), 2));
  const file = [...header, ...body];
  file.push(...little(fitCrc(file), 2));
  return Uint8Array.from(file).buffer;
}
