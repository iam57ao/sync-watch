import { localSourceStrategy } from './localSourceStrategy.js';
import { openlistSourceStrategy } from './openlistSourceStrategy.js';
import { webSourceStrategy } from './webSourceStrategy.js';
import { SourceValidationError, type MediaSourceStrategy } from './types.js';

const strategies = new Map<'local' | 'openlist' | 'web', MediaSourceStrategy>([
  ['local', localSourceStrategy],
  ['openlist', openlistSourceStrategy],
  ['web', webSourceStrategy],
]);

export function getMediaSourceStrategy(sourceType: string): MediaSourceStrategy {
  const strategy = strategies.get(sourceType as 'local' | 'openlist' | 'web');
  if (!strategy) {
    throw new SourceValidationError(400, `Unsupported sourceType: ${sourceType}`);
  }
  return strategy;
}
