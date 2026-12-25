import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  detectCodeLanguage,
  hasElementOverflow,
  resolveAvatarSlots,
  resolvePrimaryLanguageLabel,
  resolveSnippetMetadata,
  sanitizeAvatarUrl,
} from '../src/utils/slideHelpers.ts';

describe('resolveSnippetMetadata', () => {
  it('detects python snippets and labels them main.py', () => {
    const meta = resolveSnippetMetadata('from fastapi import FastAPI\napp = FastAPI()');
    assert.deepEqual(meta, { language: 'python', label: 'main.py' });
    assert.deepEqual(resolveSnippetMetadata('from fastapi.responses import JSONResponse'), {
      language: 'python',
      label: 'main.py',
    });
    assert.deepEqual(resolveSnippetMetadata('async def health():\n    return {"ok": True}'), {
      language: 'python',
      label: 'main.py',
    });
    assert.deepEqual(
      resolveSnippetMetadata('# Setup client\nfrom openai import OpenAI\nclient = OpenAI()'),
      { language: 'python', label: 'main.py' }
    );
  });

  it('detects bash snippets and labels them setup.sh', () => {
    const meta = resolveSnippetMetadata('pip install requests');
    assert.deepEqual(meta, { language: 'bash', label: 'setup.sh' });
    assert.equal(detectCodeLanguage('npm install react'), 'bash');
    assert.equal(detectCodeLanguage('go get github.com/spf13/cobra'), 'bash');
    assert.equal(detectCodeLanguage('# Setup instructions\necho hi'), 'bash');
  });

  it('defaults go snippets to go and main.go', () => {
    const meta = resolveSnippetMetadata('package main\nfunc main() {}');
    assert.deepEqual(meta, { language: 'go', label: 'main.go' });
    assert.deepEqual(resolveSnippetMetadata(''), { language: 'go', label: 'main.go' });
  });
});

describe('resolvePrimaryLanguageLabel', () => {
  it('derives known primary language labels from highlightedText', () => {
    assert.equal(resolvePrimaryLanguageLabel('Python'), 'Python');
    assert.equal(resolvePrimaryLanguageLabel('Go (golang)'), 'Go');
    assert.equal(resolvePrimaryLanguageLabel('Rust CLI tooling'), 'Rust');
    assert.equal(resolvePrimaryLanguageLabel('TypeScript runtime'), 'TypeScript');
    assert.equal(resolvePrimaryLanguageLabel('JavaScript library'), 'JavaScript');
    assert.equal(resolvePrimaryLanguageLabel('Java 21 framework'), 'Java');
    assert.equal(resolvePrimaryLanguageLabel('Modern C++ engine'), 'C++');
    assert.equal(resolvePrimaryLanguageLabel('High-speed C++20 engine'), 'C++');
  });

  it('falls back to Primary when no known language matches or text is missing', () => {
    assert.equal(resolvePrimaryLanguageLabel('Modern CLI Framework'), 'Primary');
    assert.equal(resolvePrimaryLanguageLabel('Google Cloud SDK'), 'Primary');
    assert.equal(resolvePrimaryLanguageLabel('Mongo driver'), 'Primary');
    assert.equal(resolvePrimaryLanguageLabel(''), 'Primary');
    assert.equal(resolvePrimaryLanguageLabel('   '), 'Primary');
    assert.equal(resolvePrimaryLanguageLabel(undefined), 'Primary');
    assert.equal(resolvePrimaryLanguageLabel(42), 'Primary');
  });

  it('prefers JavaScript over Java and TypeScript when present', () => {
    assert.equal(resolvePrimaryLanguageLabel('JavaScript SDK'), 'JavaScript');
    assert.equal(resolvePrimaryLanguageLabel('TypeScript SDK'), 'TypeScript');
  });
});

describe('sanitizeAvatarUrl and resolveAvatarSlots', () => {
  it('allows valid http and https URLs', () => {
    assert.equal(sanitizeAvatarUrl('https://avatars.example/1.png'), 'https://avatars.example/1.png');
    assert.equal(
      sanitizeAvatarUrl('  http://avatars.example/2.png?s=80  '),
      'http://avatars.example/2.png?s=80'
    );
  });

  it('rejects unsafe, relative, malformed, and non-string avatar URLs', () => {
    const rejected = [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:image/png;base64,abc123',
      'file:///etc/passwd',
      'ftp://avatars.example/1.png',
      '//avatars.example/1.png',
      '/local/avatar.png',
      'avatars.example/1.png',
      '',
      '   ',
      'https://',
      null,
      undefined,
      123,
    ];

    for (const value of rejected) {
      assert.equal(sanitizeAvatarUrl(value), null, `expected null for ${String(value)}`);
    }
  });

  it('preserves slot positions and falls back to null for invalid or missing entries', () => {
    assert.deepEqual(
      resolveAvatarSlots(['https://avatars.example/1.png', 'javascript:alert(1)'], 4),
      ['https://avatars.example/1.png', null, null, null]
    );
    assert.deepEqual(
      resolveAvatarSlots(
        [
          'https://avatars.example/1.png',
          'https://avatars.example/2.png',
          'https://avatars.example/3.png',
          'https://avatars.example/4.png',
          'https://avatars.example/5.png',
        ],
        4
      ),
      [
        'https://avatars.example/1.png',
        'https://avatars.example/2.png',
        'https://avatars.example/3.png',
        'https://avatars.example/4.png',
      ]
    );
    assert.deepEqual(resolveAvatarSlots(undefined, 2), [null, null]);
    assert.deepEqual(resolveAvatarSlots(['https://avatars.example/1.png'], 0), []);
  });
});

describe('hasElementOverflow', () => {
  it('returns false within the 2px tolerance', () => {
    assert.equal(
      hasElementOverflow({ scrollHeight: 800, clientHeight: 800, scrollWidth: 952, clientWidth: 952 }),
      false
    );
    assert.equal(
      hasElementOverflow({ scrollHeight: 802, clientHeight: 800, scrollWidth: 954, clientWidth: 952 }),
      false
    );
  });

  it('returns true when scrollHeight or scrollWidth exceeds client dimensions by more than 2px', () => {
    assert.equal(
      hasElementOverflow({ scrollHeight: 803, clientHeight: 800, scrollWidth: 952, clientWidth: 952 }),
      true
    );
    assert.equal(
      hasElementOverflow({ scrollHeight: 800, clientHeight: 800, scrollWidth: 955, clientWidth: 952 }),
      true
    );
  });
});
