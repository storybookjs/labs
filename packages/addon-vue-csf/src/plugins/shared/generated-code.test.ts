import { describe, expect, it } from 'vite-plus/test';

import { metaKey } from './generated-code.ts';

describe('metaKey', () => {
  it('depends on the path of the file in the project, not on where the project is', () => {
    expect(metaKey('/a/app/src/Button.stories.vue', '/a/app')).toBe(
      metaKey('/b/app/src/Button.stories.vue', '/b/app')
    );
    expect(metaKey('/a/app/src/Button.stories.vue', '/a/app')).not.toBe(
      metaKey('/a/app/src/Card.stories.vue', '/a/app')
    );
  });
});
