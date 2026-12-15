const bases = new Map([['mountain-village', 'MV'], ['canyons-village', 'CV']]);
const types = new Map([
  ['Ski', 'SK'], ['Snowboard', 'SB'], ['Ski Boot', 'BSK'],
  ['Snowboard Boot', 'BSB'], ['Helmet', 'H'], ['Pole', 'P'],
]);

export function inventoryBarcode(shop, type, size, serial) {
  const base = bases.get(shop);
  const code = types.get(type);
  const token = String(size ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!base || !code || !/^[A-Z0-9]+(?:\.[A-Z0-9]+)*$/.test(token) || !/^[0-9]{1,3}$/.test(serial ?? '')) return '';
  return [base, code, token, String(serial).padStart(3, '0')].join('-');
}
