const { withProjectBuildGradle } = require('expo/config-plugins');

// SDK 58 tracks the registry config, but misses changes to the generated
// initialLayout files when only the contents of those files change.
const marker = '// expo-widget-ui: Android layout inputs';
module.exports = function withWidgetLayoutInputs(config) {
  return withProjectBuildGradle(config, (mod) => {
    const file = mod.modResults;
    if (file.language !== 'groovy' || file.contents.includes(marker)) return mod;
    file.contents += `
${marker}
subprojects { project ->
  if (project.name == 'expo-widgets') {
    project.tasks.matching { it.name == 'generateExpoWidgetsLayoutRegistry' }.configureEach { task ->
      def registry = rootProject.file('app/src/main/expo-widgets-layout-registry.config.json')
      if (registry.isFile()) {
        def widgets = new groovy.json.JsonSlurper().parse(registry).widgets
        widgets.findAll { it.initialLayout }.each { widget ->
          task.inputs.file(new File(rootDir.parentFile, widget.initialLayout))
        }
      }
    }
  }
}
`;
    return mod;
  });
};
