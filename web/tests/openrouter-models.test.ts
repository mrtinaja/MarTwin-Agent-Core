import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FREE_MODEL, isOpenRouterModel, openRouterModels } from '../lib/openrouter-models.ts';

test('el gratuito es el primero y solo se aceptan modelos de la lista', () => {
  assert.equal(openRouterModels[0].id, FREE_MODEL);
  assert.equal(openRouterModels[0].paid, false);
  assert.equal(isOpenRouterModel('anthropic/claude-sonnet-5.5'), true);
  assert.equal(isOpenRouterModel('openai/gpt-5.6-cyber'), false);
  assert.equal(isOpenRouterModel(undefined), false);
});
