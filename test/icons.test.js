// Every category gets its own icon: node test/icons.test.js (no packages needed)
const fs = require('fs'), path = require('path'), vm = require('vm'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const w = {}; vm.runInNewContext(read('public/icons.js'), { window: w }); const K = w.KobanIcons;
let ok = 0, bad = 0; const T = (n, got, want) => { got === want ? ok++ : (bad++, console.log('FAIL', n, 'got', got, 'want', want)); };
// stored name, name people see, group, icon, income
[['Solo lunch', 'Solo lunch', 'food', 'utensils'], ['Treats', 'Treats', 'give', 'ice-cream-cone'], ['Commuting', 'Commuting', 'car', 'bus'], ['Tips given', 'Tips given', 'life', 'hand-coins'],
  ['Grocery run', 'Grocery run', 'food', 'shopping-cart'], ['Coffee beans', 'Coffee beans', 'life', 'coffee'], ['Phone plan', 'Phone plan', 'subs', 'smartphone'], ['Telecoms', 'Telecoms', 'subs', 'smartphone'],
  ['Movies', 'Movies', 'life', 'clapperboard'], ['Taxi rides', 'Taxi rides', 'car', 'car-taxi-front'], ['Trips', 'Trips', 'travel', 'plane'], ['Doctor', 'Doctor', 'other', 'heart-pulse'],
  ['Church', 'Church', 'give', 'church'], ['Car wash', 'Car wash', 'car', 'car-front'], ['Allowances', 'Allowances', 'other', 'wallet'], ['Bank fees', 'Bank fees', 'other', 'landmark'],
  ['School', 'School', 'other', 'graduation-cap'], ['To be reimbursed', 'To be reimbursed', 'other', 'receipt'], ['Gadgets', 'Gadgets', 'subs', 'laptop'], ['Music lessons', 'Music lessons', 'life', 'music'],
  ['Workshop', 'Workshop', 'other', 'briefcase'], ['Electric bill', 'Electric bill', 'home', 'lightbulb'], ['Clothing', 'Clothing', 'life', 'shirt'], ['Date night', 'Date night', 'life', 'heart'],
  ['Opening balance', 'Opening balance', 'other', 'coins'], ['Savings jar', 'Savings jar', 'save', 'piggy-bank'], ['Pet insurance', 'Pet insurance', 'save', 'shield-check'], ['Loans', 'Loans', 'other', 'handshake'],
  ['Yard sale', 'Yard sale', 'other', 'store'], ['Wedding gift', 'Wedding gift', 'big', 'gem'], ['House', 'House', 'home', 'house'], ['Investing', 'Investing', 'other', 'trending-up'],
  ['Toiletries', 'Toiletries', 'food', 'soap-dispenser-droplet'], ['Honeymoon', 'Honeymoon', 'big', 'tree-palm'], ['Meals with Maya', 'Meals with Maya', 'food', 'utensils-crossed'], ['Laundry shop', 'Laundry shop', 'home', 'washing-machine'],
  ['Send money', 'Send money', 'wife', 'send'], ['Gift ideas', 'Gift ideas', 'give', 'gift'], ['Emergency kit', 'Emergency kit', 'other', 'siren'], ['Maya needs', 'Maya needs', 'food', 'shopping-bag'],
  ['Guilt-free', 'Guilt-free', 'life', 'gem'], ['Salary', 'Salary', 'other', 'banknote', 1], ['Freelance jobs', 'Freelance jobs', 'other', 'pencil-ruler', 1], ['Gifts received', 'Gifts received', 'other', 'gift', 1],
  ['Maya', 'Maya', 'other', 'heart', 1], ['Cashback card', 'Cashback card', 'other', 'badge-percent', 1],
  // a name with no word of its own: its group, then coins for income and a tag for the rest
  ['Zzz', 'Zzz', 'travel', 'plane'], ['Zzz', 'Zzz', 'other', 'tag'], ['Zzz', 'Zzz', 'other', 'coins', 1], ['', '', '', 'tag'], ['Coffee', 'Zzz', 'other', 'coffee']
].forEach(([n, l, g, icon, inc]) => T(l || 'no name', K.pick(l, n, g, !!inc, ['maya']), icon));
T('nobody by that name', K.pick('Maya', 'Maya', 'other', true), 'coins'); T('part of a word is not a name', K.pick('Mayan', 'Mayan', 'other', false, ['maya']), 'tag');
// every icon a rule names has a shape, and the shapes are the Android app's
const src = read('public/icons.js'), java = read('android/src/com/hikari9/koban/Icons.java');
for (const m of src.slice(0, src.indexOf('SHAPES')).matchAll(/(?:', |: )'([a-z0-9-]+)'/g)) T('shape of ' + m[1], K.names.includes(m[1]), true);
K.names.forEach(n => T(n + ' as in Icons.java', java.includes('"' + n + '", "' + K.path(n) + '"'), true));
T('no such icon', K.path('nope'), K.path('tag'));
console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
