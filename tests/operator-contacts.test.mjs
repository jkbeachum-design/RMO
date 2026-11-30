import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// operatorContacts.ts uses extensionless imports (Next.js style); copy it to a
// temp dir with `.ts` specifiers so node --experimental-strip-types can load it.
const lib = join(dirname(fileURLToPath(import.meta.url)), '../frontend/src/lib');
const dir = mkdtempSync(join(tmpdir(), 'oc-'));
copyFileSync(join(lib, 'alertRecipients.ts'), join(dir, 'alertRecipients.ts'));
writeFileSync(
  join(dir, 'operatorContacts.ts'),
  readFileSync(join(lib, 'operatorContacts.ts'), 'utf8').replace(
    "from './alertRecipients'",
    "from './alertRecipients.ts'"
  )
);
const { collapseOperatorMembers } = await import(pathToFileURL(join(dir, 'operatorContacts.ts')).href);

const J = { id: 'j', user_name: 'Jonathan Beachum', user_email: 'jbeachum@buildmyoffice.com' };
const G = { id: 'g', user_name: 'Eric', user_email: 'ERICJ379@gmail.com' };
const W = { id: 'w', user_name: 'Eric', user_email: 'eric@vanguardsvc.com' };

describe('collapseOperatorMembers (Vanguard: Eric gmail + work logins)', () => {
  for (const order of [
    [W, G],
    [G, W]
  ]) {
    it(`one Eric operator at work email (${order.map((u) => u.id).join(',')})`, () => {
      const members = [
        { user_id: 'j', role: 'RMO', users: J },
        { user_id: 'j', role: 'OPERATOR', users: J },
        ...order.map((u) => ({ user_id: u.id, role: 'OPERATOR', users: u }))
      ];
      const { operators, aliasIdsByOperator } = collapseOperatorMembers(members);
      assert.deepEqual(operators, [{ id: 'w', name: 'Eric', email: 'eric@vanguardsvc.com' }]);
      assert.deepEqual([...aliasIdsByOperator.get('w')].sort(), ['g', 'w']);
    });
  }

  it('gmail-only row still resolves to work email', () => {
    const { operators } = collapseOperatorMembers([{ user_id: 'g', role: 'OPERATOR', users: G }]);
    assert.deepEqual(operators, [{ id: 'g', name: 'Eric', email: 'eric@vanguardsvc.com' }]);
  });
});
