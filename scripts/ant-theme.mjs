import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { blue, cyan } from '@ant-design/colors';

const require = createRequire(import.meta.url);
const colors = { primary: cyan[8], selected: cyan[0], focus: blue[6] };
await writeFile('mobile/src/ant-colors.json', JSON.stringify(colors, null, 2) + '\n');
await writeFile('site/vendor/ant-colors.css', ':root {\n' + Object.entries(colors)
  .map(([name, color]) => `  --ant-${name}: ${color};`).join('\n') + '\n}\n');

const icons = { search: 'SearchOutlined', clear: 'CloseCircleOutlined', save: 'SaveOutlined', edit: 'EditOutlined', delete: 'DeleteOutlined', refresh: 'ReloadOutlined', printer: 'PrinterOutlined', sheet: 'FileAddOutlined', menu: 'MenuOutlined', new: 'PlusOutlined', return: 'RollbackOutlined',
  shop: 'ShopOutlined', lock: 'LockOutlined', about: 'InfoCircleOutlined' };
const symbols = Object.entries(icons).map(([id, name]) => {
  const { icon } = require('@ant-design/icons-svg/lib/asn/' + name).default;
  const paths = icon.children.map(({ attrs }) => `<path d="${attrs.d}"/>`).join('');
  return `<symbol id="${id}" viewBox="${icon.attrs.viewBox}">${paths}</symbol>`;
});
await writeFile('site/vendor/ant-icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">\n' + symbols.join('\n') + '\n</svg>\n');
