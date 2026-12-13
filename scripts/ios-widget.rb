# Run after cap add ios and cap sync ios. CocoaPods supplies xcodeproj.
require 'xcodeproj'
require 'fileutils'
require 'json'

root = 'ios/App'
project = Xcodeproj::Project.open("#{root}/App.xcodeproj")
app = project.targets.find { |t| t.name == 'App' }
abort 'App target missing' unless app
abort 'Widget already installed; regenerate iOS project first' if project.targets.any? { |t| t.name == 'ScheduleWidget' }
bundle = JSON.parse(File.read('capacitor.config.json')).fetch('appId')
abort 'Unexpected bundle identifier' unless bundle == 'pl.marixmyrthan.harmonogramgrania'
group_id = "group.#{bundle}"
FileUtils.mkdir_p("#{root}/ScheduleWidget")
FileUtils.cp('native/ios-widget/ScheduleWidget.swift', "#{root}/ScheduleWidget/ScheduleWidget.swift")
FileUtils.cp('native/ios-widget/ScheduleWidgetPlugin.swift', "#{root}/App/ScheduleWidgetPlugin.swift")

story = "#{root}/App/Base.lproj/Main.storyboard"
original = File.read(story)
needle = 'customClass="CAPBridgeViewController" customModule="Capacitor"'
abort 'Unexpected storyboard template' unless original.scan(needle).length == 1
File.write(story, original.sub(needle, 'customClass="ScheduleBridgeViewController" customModule="App" customModuleProvider="target"'))

app_group = project.main_group.groups.find { |g| g.path == 'App' || g.name == 'App' }
abort 'App source group missing' unless app_group
app.add_file_references([app_group.new_file('ScheduleWidgetPlugin.swift')])
widget_group = project.main_group.new_group('ScheduleWidget', 'ScheduleWidget')
widget = project.new_target(:app_extension, 'ScheduleWidget', :ios, '15.0')
widget.add_file_references([widget_group.new_file('ScheduleWidget.swift')])
Xcodeproj::Plist.write_to_path({
  'CFBundleDisplayName' => 'Wybrany termin',
  'CFBundleIdentifier' => '$(PRODUCT_BUNDLE_IDENTIFIER)',
  'CFBundleExecutable' => '$(EXECUTABLE_NAME)',
  'CFBundleName' => '$(PRODUCT_NAME)',
  'CFBundlePackageType' => 'XPC!',
  'CFBundleShortVersionString' => '$(MARKETING_VERSION)',
  'CFBundleVersion' => '$(CURRENT_PROJECT_VERSION)',
  'NSExtension' => { 'NSExtensionPointIdentifier' => 'com.apple.widgetkit-extension' }
}, "#{root}/ScheduleWidget/Info.plist")
entitlements = { 'com.apple.security.application-groups' => [group_id] }
# App is generated cleanly; don't overwrite a future existing entitlement file.
app_entitlements = "#{root}/App/ScheduleWidget.entitlements"
abort 'Unexpected existing entitlement file' if File.exist?(app_entitlements)
Xcodeproj::Plist.write_to_path(entitlements, app_entitlements)
Xcodeproj::Plist.write_to_path(entitlements, "#{root}/ScheduleWidget/ScheduleWidget.entitlements")
app.build_configurations.each do |config|
  settings = config.build_settings
  abort 'Existing app entitlements must be merged explicitly' if settings['CODE_SIGN_ENTITLEMENTS'] && !settings['CODE_SIGN_ENTITLEMENTS'].empty?
  settings['CODE_SIGN_ENTITLEMENTS'] = 'App/ScheduleWidget.entitlements'
end
widget.build_configurations.each do |config|
  config.build_settings.merge!({
    'PRODUCT_BUNDLE_IDENTIFIER' => "#{bundle}.widget",
    'PRODUCT_NAME' => 'ScheduleWidget',
    'INFOPLIST_FILE' => 'ScheduleWidget/Info.plist',
    'GENERATE_INFOPLIST_FILE' => 'NO',
    'CODE_SIGN_ENTITLEMENTS' => 'ScheduleWidget/ScheduleWidget.entitlements',
    'IPHONEOS_DEPLOYMENT_TARGET' => '15.0',
    'SWIFT_VERSION' => '5.0',
    'APPLICATION_EXTENSION_API_ONLY' => 'YES',
    'SKIP_INSTALL' => 'YES',
    'TARGETED_DEVICE_FAMILY' => '1,2',
    'MARKETING_VERSION' => '0.1.0',
    'CURRENT_PROJECT_VERSION' => '1',
    'LD_RUNPATH_SEARCH_PATHS' => ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
  })
end
app.add_dependency(widget)
embed = app.new_copy_files_build_phase('Embed Schedule Widget')
embed.dst_subfolder_spec = '13'
build_file = embed.add_file_reference(widget.product_reference, true)
build_file.settings = { 'ATTRIBUTES' => ['CodeSignOnCopy', 'RemoveHeadersOnCopy'] }
project.save
puts "WidgetKit extension and App Group configured (signing not performed)"
