const { withProjectBuildGradle } = require('expo/config-plugins');

// SDK 58 tracks the registry config, but misses changes to the generated
// initialLayout files when only the contents of those files change.
const marker = '// expo-widget-ui: Android layout inputs';

const GROOVY_SNIPPET = `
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

const KOTLIN_SNIPPET = `
${marker}
subprojects {
  if (name == "expo-widgets") {
    tasks.matching { it.name == "generateExpoWidgetsLayoutRegistry" }.configureEach {
      val registry = project.rootProject.file("app/src/main/expo-widgets-layout-registry.config.json")
      if (registry.isFile) {
        @Suppress("UNCHECKED_CAST")
        val widgets = (groovy.json.JsonSlurper().parse(registry) as? Map<String, Any?>)
          ?.get("widgets") as? List<Map<String, Any?>>
        widgets?.forEach { widget ->
          (widget["initialLayout"] as? String)?.let { layout ->
            inputs.file(project.rootDir.parentFile.resolve(layout))
          }
        }
      }
    }
  }
}
`;

function injectWidgetLayoutInputs(contents, language) {
  if (typeof contents !== 'string' || contents.includes(marker)) return contents;
  if (language !== 'groovy' && language !== 'kt' && language !== 'kotlin') return contents;
  return contents + (language === 'groovy' ? GROOVY_SNIPPET : KOTLIN_SNIPPET);
}

module.exports = function withWidgetLayoutInputs(config) {
  return withProjectBuildGradle(config, (mod) => {
    mod.modResults.contents = injectWidgetLayoutInputs(
      mod.modResults.contents,
      mod.modResults.language,
    );
    return mod;
  });
};
module.exports.injectWidgetLayoutInputs = injectWidgetLayoutInputs;
