// Creates the two git-ignored files an Android build needs. Existing files are kept.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const files = [
  ['fork/env.fork', '.env'],
  ['fork/google-services.placeholder.json', 'android/app/google-services.json'],
];

for (const [from, to] of files) {
  const target = path.join(root, to);
  if (fs.existsSync(target)) {
    console.log(`kept     ${to}`);
    continue;
  }
  fs.copyFileSync(path.join(root, from), target);
  console.log(`created  ${to}`);
}
