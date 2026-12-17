# B13: MediaPipe Tasks 1.2.2 for iOS is published only as a Swift package (`MediaPipeTasks`, binary targets; the
# CocoaPods MediaPipeTasks* pods are stuck at 1.0.0 without the audio tasks). This pod links the SAME seven xcframeworks
# that Package.swift at tag v1.2.2 points to, downloaded and SHA-256-checked by scripts/fetch-ios-frameworks.sh (run from
# this podspec when missing), and reproduces the package's linker settings.
#
# Package.swift links with `-Xlinker -all_load`: MediaPipe registers calculators (REGISTER_CALCULATOR) and LiteRT Omni
# models (e.g. `kKokoroRegistered` in MediaPipeTasksCommon, ASR calculators in MediaPipeTasksAudio) from static
# initializers in plain C++ objects that nothing references, so the linker drops them unless the whole archive is
# loaded. -all_load would apply to every static library of the app, so the app target force-loads exactly the seven
# MediaPipe archives instead. They are deliberately NOT `vendored_frameworks`:
#   - MediaPipeTaskGraphs_library.a has no `lib` prefix, so CocoaPods' `-l"MediaPipeTaskGraphs_library"` fails;
#   - with vendored frameworks, CocoaPods' `-framework` link plus `-force_load` loaded every member twice (1004 duplicate
#     symbols); without -force_load (only the task graphs) audio failed at runtime with "Unsupported or unknown ASR
#     model: whisper-tiny" / "Unknown Omni model: kokoro" (registrars dead-stripped).
# The pod target only gets framework search paths for `import MediaPipeTasksVision` / `import MediaPipeTasksAudio` /
# `import MediaPipeTasksText`.
fw = File.join(__dir__, 'Frameworks')
# CocoaPods runs `prepare_command` only for downloaded pods, not for `:path` pods like this one (autolinking), so the
# podspec itself fetches the xcframeworks when they are missing (it is evaluated on every `pod install`).
unless File.exist?(File.join(fw, '.version'))
  system('bash', File.join(__dir__, '..', 'scripts', 'fetch-ios-frameworks.sh')) or raise 'mediapipe-bridge: fetch-ios-frameworks.sh failed'
end
slice = '${MP_SLICE}'
archives = {
  'MediaPipeTaskGraphs_library' => "MediaPipeTaskGraphs_library.xcframework/#{slice}/MediaPipeTaskGraphs_library.a",
}
%w[MediaPipeTasksCommon MediaPipeTasksVision MediaPipeTasksAudio MediaPipeTasksText MediaPipeTasksRetrieval MediaPipeTasksDecision].each do |n|
  archives[n] = "#{n}.xcframework/#{slice}/#{n}.framework/#{n}"
end
force_load = archives.values.map { |p| "-force_load \"#{fw}/#{p}\"" }.join(' ')
mp_slice = { 'MP_SLICE' => 'ios-arm64', 'MP_SLICE[sdk=iphonesimulator*]' => 'ios-arm64-simulator' }

Pod::Spec.new do |s|
  s.name           = 'MediapipeBridge'
  s.version        = '0.1.0'
  s.summary        = 'Benchmark bridge to MediaPipe Tasks 1.2.2 (vision + audio + text) with native timing'
  s.description    = s.summary
  s.author         = 'bench'
  s.homepage       = 'https://github.com/google-ai-edge/mediapipe'
  s.license        = 'MIT'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '*.{h,m,swift}'
  # Package.swift linkerSettings (+ Metal for the GPU delegate).
  s.libraries = 'c++', 'sqlite3'
  s.frameworks = 'Accelerate', 'AVFoundation', 'CoreMedia', 'AudioToolbox', 'CoreGraphics', 'CoreImage', 'CoreVideo', 'QuartzCore', 'Metal'
  s.pod_target_xcconfig = mp_slice.merge(
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule',
    'FRAMEWORK_SEARCH_PATHS' => "$(inherited) \"#{fw}/MediaPipeTasksVision.xcframework/#{slice}\" \"#{fw}/MediaPipeTasksAudio.xcframework/#{slice}\" \"#{fw}/MediaPipeTasksText.xcframework/#{slice}\"",
  )
  s.user_target_xcconfig = mp_slice.merge('OTHER_LDFLAGS' => "$(inherited) #{force_load}")
end
