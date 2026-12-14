const { injectWidgetLayoutInputs } = require('../../app.plugin.js') as {
  injectWidgetLayoutInputs: (contents: string, language: string) => string;
};

test('injects Gradle input tracking for Groovy and Kotlin DSL', () => {
  const groovy = injectWidgetLayoutInputs('plugins {}\n', 'groovy');
  expect(groovy).toContain('// expo-widget-ui: Android layout inputs');
  expect(groovy).toContain('subprojects { project ->');
  expect(groovy).toContain('groovy.json.JsonSlurper');
  expect(groovy).toContain('task.inputs.file');

  const kotlin = injectWidgetLayoutInputs('plugins {}\n', 'kt');
  expect(kotlin).toContain('// expo-widget-ui: Android layout inputs');
  expect(kotlin).toContain('subprojects {');
  expect(kotlin).toContain('groovy.json.JsonSlurper');
  expect(kotlin).toContain('project.rootDir.parentFile');
  expect(kotlin).toContain('inputs.file');
});

test('plugin injection is idempotent and ignores other languages', () => {
  const once = injectWidgetLayoutInputs('', 'groovy');
  expect(injectWidgetLayoutInputs(once, 'groovy')).toBe(once);
  expect(injectWidgetLayoutInputs('plugins {}\n', 'toml')).toBe('plugins {}\n');
});
