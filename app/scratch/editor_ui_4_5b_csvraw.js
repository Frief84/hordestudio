const fs = require('fs');
const csv = fs.readFileSync('docs/architecture/app-modularization/FUNCTION_INVENTORY.csv', 'utf8').split('\n');
function dump(label, a, b) {
  console.log('=== ' + label + ' ===');
  for (let i = a; i < b && i < csv.length; i++) {
    console.log((i + 1) + ' [' + csv[i].split(',').length + ' cols]: ' + csv[i]);
  }
}
dump('header', 0, 1);
dump('convention rows 205-215', 204, 215);
dump('studio block 705-712', 704, 712);
dump('odd rows 746,753', 745, 746);
dump('odd rows 753', 752, 754);
dump('preset block 1513-1530', 1512, 1530);
