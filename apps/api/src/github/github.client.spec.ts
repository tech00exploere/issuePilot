import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { isLikelyBinaryFile, parseRepositoryReference } from './github.client';

describe('GitHub helpers', () => {
  describe('parseRepositoryReference', () => {
    it('parses owner/repo shorthand', () => {
      expect(parseRepositoryReference('immich-app/immich')).toEqual({
        owner: 'immich-app',
        repo: 'immich',
      });
    });

    it('parses full GitHub URLs with optional .git or subpath', () => {
      expect(parseRepositoryReference('https://github.com/TwiN/gatus')).toEqual({
        owner: 'TwiN',
        repo: 'gatus',
      });
      expect(parseRepositoryReference('https://github.com/microsoft/vscode.git/')).toEqual({
        owner: 'microsoft',
        repo: 'vscode',
      });
      expect(
        parseRepositoryReference('https://github.com/expressjs/express/tree/master/lib'),
      ).toEqual({
        owner: 'expressjs',
        repo: 'express',
      });
    });

    it('rejects non-GitHub URLs and malformed inputs', () => {
      expect(() => parseRepositoryReference('')).toThrow(BadRequestException);
      expect(() => parseRepositoryReference('only-owner')).toThrow(BadRequestException);
      expect(() => parseRepositoryReference('https://gitlab.com/org/repo')).toThrow(
        BadRequestException,
      );
    });
  });

  describe('isLikelyBinaryFile', () => {
    it('detects binary extensions and null bytes', () => {
      expect(isLikelyBinaryFile('assets/logo.png', Buffer.from('abc'))).toBe(true);
      expect(isLikelyBinaryFile('src/main.ts', Buffer.from('console.log("hi");'))).toBe(false);
      expect(isLikelyBinaryFile('data/blob', Buffer.from([0x41, 0x00, 0x42]))).toBe(true);
    });
  });
});
